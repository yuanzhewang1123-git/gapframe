// Minimal single-track MP4 writer for fixed-rate AVC frames. No B frames, no audio.
// One chunk, one timescale tick per frame. Offsets point at the mdat payload.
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
export function packVideo(frames, avcc, width, height, fps) {
  if (!frames.length || !avcc?.byteLength || !frames[0].key || frames.some((f, i) => f.index !== i))
    throw Error('Unsupported frame order or missing AVC metadata.');
  const n = frames.length;
  const head = box('ftyp', ascii('isom'), u32(512), ascii('isomiso2avc1mp41'));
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
    u32(2)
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
  const mediaHeader = full('mdhd', 0, clock, u16(0x55c4), u16(0));
  const handler = full('hdlr', 0, zeros(4), ascii('vide'), zeros(12), ascii('Gapframe\0'));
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
      box('dinf', full('dref', 0, u32(1), full('url ', 1))),
      table
    );
    return box(
      'moov',
      movieHeader,
      box('trak', trackHeader, box('mdia', mediaHeader, handler, mediaInfo))
    );
  }
  const offset = head.length + metadata(0).length + 8;
  const dataSize = frames.reduce((sum, f) => sum + f.data.length, 0);
  return new Blob(
    [head, metadata(offset), u32(dataSize + 8), ascii('mdat'), ...frames.map((f) => f.data)],
    { type: 'video/mp4' }
  );
}

export async function encodeClip(w, h, draw, progress) {
  const fps = 24,
    duration = 15;
  const config = {
    codec: 'avc1.420028',
    width: w,
    height: h,
    bitrate: 6000000,
    framerate: fps,
    latencyMode: 'realtime',
    avc: { format: 'avc' },
  };
  if (
    !window.VideoEncoder ||
    !window.VideoFrame ||
    !(await VideoEncoder.isConfigSupported(config)).supported
  )
    throw Error('当前浏览器无法编码 H.264。请用桌面版 Chrome。 / Open in desktop Chrome for MP4.');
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
    for (let i = 0; i < fps * duration; i++) {
      if (err) throw err;
      draw(ctx, i / fps);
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
        progress(i / (fps * duration));
        await new Promise((resolve) => setTimeout(resolve, 1));
      }
      if (enc.encodeQueueSize > 20) await enc.flush();
    }
    await enc.flush();
    if (err) throw err;
    if (frames.length !== fps * duration) throw Error('Incomplete video export');
    return packVideo(frames, avcc, w, h, fps);
  } finally {
    if (enc.state !== 'closed') enc.close();
  }
}
