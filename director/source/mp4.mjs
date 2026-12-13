// The default MP4 has one AVC track. A QuickTime story or selected crossing
// can carry the exact 48 kHz PCM used for its WAV. Each track uses one chunk.
const replayRate = 48000;
const joinBytes = (...xs) => {
  const out = new Uint8Array(xs.reduce((size, x) => size + x.length, 0));
  let offset = 0;
  for (const x of xs) {
    out.set(x, offset);
    offset += x.length;
  }
  return out;
};
const u8 = (...x) => Uint8Array.from(x);
const u16 = (x) => u8(x >>> 8, x);
const u32 = (x) => u8(x >>> 24, x >>> 16, x >>> 8, x);
const ascii = (s) => new TextEncoder().encode(s);
const zeros = (n) => new Uint8Array(n);
const box = (type, ...content) =>
  joinBytes(u32(8 + content.reduce((s, b) => s + b.length, 0)), ascii(type), ...content);
const full = (name, flags, ...xs) => box(name, u32(flags), ...xs);
const identity = joinBytes(...[65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000].map(u32));
const movHandler = (type, name) =>
  full(
    'hdlr',
    0,
    ascii(type === 'url ' ? 'dhlr' : 'mhlr'),
    ascii(type),
    zeros(12),
    u8(name.length),
    ascii(name)
  );
const fileRef = box('dinf', full('dref', 0, u32(1), full('url ', 1)));
const dataHandler = movHandler('url ', 'DataHandler');

function pcmTrack(n, count, offset) {
  // One mono 16-bit little-endian sample per tick of the audio clock.
  // The track header is in movie ticks, while mdhd and stts use audio ticks.
  const header = full(
    'tkhd',
    7,
    zeros(8),
    u32(2),
    zeros(4),
    u32(n),
    zeros(12),
    u16(256),
    u16(0),
    identity,
    zeros(8)
  );
  const desc = box(
    'sowt',
    zeros(6),
    u16(1),
    zeros(8),
    u16(1),
    u16(16),
    zeros(4),
    u16(replayRate),
    u16(0),
    full('chan', 0, u32(0x00640001), zeros(8))
  );
  const table = box(
    'stbl',
    full('stsd', 0, u32(1), desc),
    full('stts', 0, u32(1), u32(count), u32(1)),
    full('stsc', 0, u32(1), u32(1), u32(count), u32(1)),
    full('stsz', 0, u32(2), u32(count)),
    full('stco', 0, u32(1), u32(offset))
  );
  const info = box('minf', full('smhd', 0, zeros(4)), dataHandler, fileRef, table);
  const clock = full('mdhd', 0, zeros(8), u32(replayRate), u32(count), u16(0x7fff), u16(0));
  return box('trak', header, box('mdia', clock, movHandler('soun', 'SoundHandler'), info));
}

// AAC-LC, 48 kHz, mono. The edit maps zero in movie time to the first
// non-priming PCM sample. A roll distance of -1 signals the AAC dependency.
function aacTrack(n, track, offset) {
  const { description, chunks, delay } = track;
  const count = chunks.length;
  const header = full(
    'tkhd',
    7,
    zeros(8),
    u32(2),
    zeros(4),
    u32(n),
    zeros(12),
    u16(256),
    u16(0),
    identity,
    zeros(8)
  );
  const edit = box('edts', full('elst', 0, u32(1), u32(n), u32(delay), u32(65536)));
  const clock = full('mdhd', 0, zeros(8), u32(replayRate), u32(count * 1024), u16(0x55c4), u16(0));
  // These fixed descriptors have lengths below 128 bytes.
  const descriptor = (tag, ...fields) => {
    const bytes = joinBytes(...fields);
    return joinBytes(u8(tag, bytes.length), bytes);
  };
  const decoder = descriptor(
    4,
    u8(0x40, 0x15, 0, 0x18, 0),
    u32(192000),
    u32(128000),
    descriptor(5, description)
  );
  const es = descriptor(3, u16(2), u8(0), decoder, descriptor(6, u8(2)));
  const sample = box(
    'mp4a',
    zeros(6),
    u16(1),
    zeros(8),
    u16(1),
    u16(16),
    zeros(4),
    u16(replayRate),
    u16(0),
    full('esds', 0, es)
  );
  const table = box(
    'stbl',
    full('stsd', 0, u32(1), sample),
    full('stts', 0, u32(1), u32(count), u32(1024)),
    full('stsc', 0, u32(1), u32(1), u32(count), u32(1)),
    full('stsz', 0, u32(0), u32(count), ...chunks.map((c) => u32(c.byteLength))),
    full('stco', 0, u32(1), u32(offset)),
    full('sgpd', 0x01000000, ascii('roll'), u32(2), u32(1), u16(0xffff)),
    full('sbgp', 0, ascii('roll'), u32(1), u32(count), u32(1))
  );
  const handler = full('hdlr', 0, zeros(4), ascii('soun'), zeros(12), ascii('SoundHandler\0'));
  const info = box('minf', full('smhd', 0, zeros(4)), fileRef, table);
  return box('trak', header, edit, box('mdia', clock, handler, info));
}

function aacBytes(track, count) {
  const { description, chunks, delay } = track;
  if (
    !(description instanceof Uint8Array) ||
    description.length !== 2 ||
    description[0] !== 0x11 ||
    description[1] !== 0x88 ||
    !Number.isInteger(delay) ||
    delay < 0 ||
    delay > 4096 ||
    !Number.isSafeInteger(count) ||
    !Array.isArray(chunks) ||
    chunks.length !== Math.ceil((count + delay) / 1024) ||
    chunks.some((c) => !(c instanceof Uint8Array) || !c.byteLength)
  )
    throw Error('Unsupported AAC description, delay or packet count.');
  return joinBytes(...chunks);
}

export function packVideo(frames, avcc, width, height, fps, pcm = null, aac = null) {
  if (!frames.length || !avcc?.byteLength || !frames[0].key || frames.some((f, i) => f.index !== i))
    throw Error('Unsupported frame order or missing AVC metadata.');
  const n = frames.length;
  const mov = pcm !== null;
  if (aac && mov) throw Error('Choose PCM or AAC.');
  const sound = aac ? aacBytes(aac, (n * replayRate) / fps) : pcm;
  if (
    mov &&
    (!(pcm instanceof Uint8Array) ||
      pcm.byteLength * fps !== n * replayRate * 2 ||
      ![24, 48].includes(fps))
  )
    throw new Error('PCM sample count does not match the frame clock.');
  const pictureBytes = frames.reduce((sum, f) => sum + f.data.length, 0);
  const head = mov
    ? box('ftyp', ascii('qt  '), u32(512), ascii('qt  '))
    : box('ftyp', ascii('isom'), u32(512), ascii('isomiso2avc1mp41'));
  const clock = joinBytes(zeros(8), u32(fps), u32(n));
  const movieHeader = full(
    'mvhd',
    0,
    clock,
    u32(65536),
    u16(256),
    zeros(10),
    identity,
    zeros(24),
    u32(sound ? 3 : 2)
  );
  const trackHeader = full(
    'tkhd',
    7,
    zeros(8),
    u32(1),
    zeros(4),
    u32(n),
    zeros(16),
    identity,
    u32(width << 16),
    u32(height << 16)
  );
  const mediaHeader = full('mdhd', 0, clock, u16(mov ? 0x7fff : 0x55c4), u16(0));
  const handler = mov
    ? movHandler('vide', 'VideoHandler')
    : full('hdlr', 0, zeros(4), ascii('vide'), zeros(12), ascii('Gapframe\0'));
  const avc = box(
    'avc1',
    zeros(6),
    u16(1),
    zeros(16),
    u16(width),
    u16(height),
    u32(72 << 16),
    u32(72 << 16),
    zeros(4),
    u16(1),
    zeros(32),
    u16(24),
    u16(0xffff),
    box('avcC', new Uint8Array(avcc))
  );
  const keys = frames.filter((f) => f.key).map((f) => u32(f.index + 1));
  // A single fixed-width chunk offset keeps the size of moov invariant.
  // Put the index first so a player can start without fetching the file tail.
  function metadata(chunkOffset) {
    const table = box(
      'stbl',
      full('stsd', 0, u32(1), avc),
      full('stts', 0, u32(1), u32(n), u32(1)),
      full('stss', 0, u32(keys.length), ...keys),
      full('stsc', 0, u32(1), u32(1), u32(n), u32(1)),
      full('stsz', 0, u32(0), u32(n), ...frames.map((f) => u32(f.data.length))),
      full('stco', 0, u32(1), u32(chunkOffset))
    );
    const mediaInfo = box(
      'minf',
      full('vmhd', 1, zeros(8)),
      mov ? dataHandler : zeros(0),
      fileRef,
      table
    );
    return box(
      'moov',
      movieHeader,
      box('trak', trackHeader, box('mdia', mediaHeader, handler, mediaInfo)),
      mov
        ? pcmTrack(n, pcm.byteLength / 2, chunkOffset + pictureBytes)
        : aac
          ? aacTrack(n, aac, chunkOffset + pictureBytes)
          : zeros(0)
    );
  }
  const offset = head.length + metadata(0).length + 8;
  const dataSize = pictureBytes + (sound?.byteLength || 0);
  return new Blob(
    [
      head,
      metadata(offset),
      u32(dataSize + 8),
      ascii('mdat'),
      ...frames.map((f) => f.data),
      sound || zeros(0),
    ],
    { type: mov ? 'video/quicktime' : 'video/mp4' }
  );
}

function avcSettings(w, h, fps) {
  return {
    codec: fps === 48 ? 'avc1.42002A' : 'avc1.420028',
    width: w,
    height: h,
    bitrate: fps === 48 ? 14500000 : 8900000,
    framerate: fps,
    latencyMode: 'realtime',
    avc: { format: 'avc' },
  };
}
export async function timingFrameRate(w, h) {
  // Some desktop encoders advertise AVC level 4.0 only.
  if (window.VideoEncoder && window.VideoFrame) {
    try {
      if ((await VideoEncoder.isConfigSupported(avcSettings(w, h, 48))).supported) return 48;
    } catch {
      /* Fall back to the standard 24 fps profile. */
    }
  }
  return 24;
}

export async function encodeClip(w, h, draw, progress, timeline = null) {
  const fps = timeline?.fps || 24;
  const count = timeline?.frames || 15 * fps;
  const config = avcSettings(w, h, fps);
  if (
    !window.VideoEncoder ||
    !window.VideoFrame ||
    !(await VideoEncoder.isConfigSupported(config)).supported
  )
    throw Error('当前浏览器无法编码 H.264。请用桌面版 Chrome。 / Open in desktop Chrome for H.264.');
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  let avcc, err;
  const frames = [];
  const enc = new VideoEncoder({
    error: (e) => {
      err = e;
    },
    output: (chunk, meta) => {
      if (meta?.decoderConfig?.description) avcc ??= meta.decoderConfig.description;
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      frames.push({
        index: Math.round((chunk.timestamp * fps) / 1e6),
        data,
        key: chunk.type === 'key',
      });
    },
  });
  try {
    enc.configure(config);
    for (let i = 0; i < count; i++) {
      if (err) throw err;
      if (timeline?.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      const drawn = draw(ctx, i / fps);
      if (drawn?.then) await drawn;
      timeline?.signal?.throwIfAborted();
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((i * 1e6) / fps),
        duration: Math.round(1e6 / fps),
      });
      try {
        enc.encode(frame, { keyFrame: i % (fps * 2.5) === 0 });
      } finally {
        frame.close();
      }
      if (i % 12 === 0 || enc.encodeQueueSize > 8) {
        progress(i / count);
        await new Promise((resolve) => setTimeout(resolve, 1));
      }
      if (enc.encodeQueueSize > 20) await enc.flush();
    }
    await enc.flush();
    if (err) throw err;
    if (frames.length !== count) throw Error('Incomplete video export');
    if (timeline?.aac) return packVideo(frames, avcc, w, h, fps, null, timeline.aac);
    const pcm = timeline?.pcm ?? null;
    return packVideo(frames, avcc, w, h, fps, pcm);
  } finally {
    if (enc.state !== 'closed') enc.close();
  }
}
