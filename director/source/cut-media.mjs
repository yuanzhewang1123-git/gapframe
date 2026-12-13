// Only a Blob chosen in this tab can be decoded. No URL or path from a
// project, metadata or timing feed is a source of media.
import { Input, BlobSource, MP4, QTFF, MATROSKA, WEBM, CanvasSink, AudioBufferSink } from 'mediabunny';
import { fps, clamp } from './events.mjs';
import { score, hz } from './sound.mjs';
import { renderMovie, size } from './encode.mjs';
import { imagePlacement, lightsInFrame, lightsOut, placeAudio, recordingTimes } from './recording.mjs';
import { clockText, sourceLine } from './cuts.mjs';
import { subtitle } from './type.mjs';

const unsupported = () =>
  Error(
    '请使用可解码的 MP4、MOV 或 WebM。建议用桌面 Chrome 打开 H.264 MP4。 / Use a supported MP4, MOV or WebM. Try H.264 in desktop Chrome.'
  );
const imageError = () =>
  Error(
    '这个时段缺少可解码的画面。请微调剪辑点或更换录像。 / Missing video frames. Adjust the cut or relink the file.'
  );
const samplesPerFrame = hz / fps;

export async function openRecording(file) {
  if (!(file instanceof Blob) || !file.size) throw unsupported();
  const input = new Input({ formats: [MP4, QTFF, WEBM, MATROSKA], source: new BlobSource(file) });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw unsupported();
    const [width, height, first, end, tracks] = await Promise.all([
      track.getDisplayWidth(),
      track.getDisplayHeight(),
      track.getFirstTimestamp(),
      track.computeDuration(),
      input.getAudioTracks(),
    ]);
    // ISO BMFF edit lists are already on the presentation clock. A recording
    // with a non-zero stream epoch must not keep hours of leading darkness.
    const start = first > 1 ? Math.max(0, await input.getFirstTimestamp()) : 0;
    const duration = Math.floor((end - start) * 1000);
    if (
      !Number.isSafeInteger(duration) ||
      duration <= 0 ||
      duration > 86400000 ||
      !width ||
      !height ||
      width * height > 35000000 ||
      !Number.isFinite(first)
    )
      throw unsupported();
    const audio = [];
    for (const [index, a] of tracks.slice(0, 16).entries()) {
      try {
        if (!(await a.canDecode())) continue;
        const label = ((await a.getName()) || (await a.getLanguageCode()) || '').slice(0, 40);
        audio.push({ track: a, label: '#' + (index + 1) + '  ' + label });
      } catch {
        /* An unsupported commentary track does not block a silent cut. */
      }
    }
    let created = [];
    try {
      created = recordingTimes(await input.getMetadataTags());
    } catch {
      /* optional */
    }
    const url = URL.createObjectURL(file);
    return {
      name: file.name || 'Video',
      url,
      width,
      height,
      track,
      audio,
      created,
      first,
      start,
      duration,
      hasAudio: tracks.length > 0,
      dispose() {
        URL.revokeObjectURL(url);
        input.dispose();
      },
    };
  } catch {
    input.dispose();
    throw unsupported();
  }
}

export async function findLights(media, from, progress, signal, budget = 120000) {
  const W = 192,
    H = 108,
    begin = Math.max(0, Math.min(from, media.duration - 1)),
    sample = [];
  const sink = new CanvasSink(media.track, { width: W, height: H, fit: 'contain', poolSize: 2 });
  const count = Math.min(480, Math.ceil(budget / 250), Math.ceil((media.duration - begin) / 250));
  const stamps = Array.from({ length: count }, (_, i) => media.start + (begin + i * 250) / 1000);
  let k = 0;
  for await (const frame of sink.canvasesAtTimestamps(stamps)) {
    signal.throwIfAborted();
    const ms = begin + k * 250;
    const pixels = frame?.canvas.getContext('2d').getImageData(0, 0, W, H).data;
    sample.push([ms, pixels ? lightsInFrame(pixels, W, H) : 0]);
    k++;
    if (k % 8 === 0) {
      progress(k / count);
      await new Promise((r) => setTimeout(r, 0));
    }
    if (sample.length > 56) sample.shift();
    const result = lightsOut(sample);
    if (result != null) return result;
  }
  return null;
}

// Decode only selected ranges. The source clock advances one second for
// every second of recording regardless of the pace of the animation.
async function* pictures(media, plan, opt, signal) {
  const [w, h] = size(opt);
  const scale = Math.min(1, Math.max(w / media.width, h / media.height));
  const sink = new CanvasSink(media.track, {
    width: Math.min(3840, Math.max(2, Math.round(media.width * scale))),
    poolSize: 3,
  });
  for (const b of plan.blocks) {
    signal.throwIfAborted();
    if (b.type !== 'footage') {
      for (let i = 0; i < b.frames; i++) yield { b, i };
      continue;
    }
    const first = media.start + b.from / 1000;
    const times = Array.from({ length: b.frames }, (_, i) =>
      Math.max(first + (i + 0.5) / fps, media.first)
    );
    let i = 0;
    for await (const img of sink.canvasesAtTimestamps(times)) {
      signal.throwIfAborted();
      if (
        !img ||
        img.timestamp > times[i] + 0.1 ||
        img.timestamp + Math.max(0.75, img.duration || 0) < times[i]
      )
        throw imageError();
      yield { b, i: i++, canvas: img.canvas };
    }
    if (i !== b.frames) throw imageError();
  }
}

// Audio packets often straddle a cut. placeAudio crops both sides at exact
// sample boundaries before any fade. Silence is reserved for real gaps.
export async function editAudio(media, plan, opt, progress, signal) {
  const track = media.audio[opt.audio ?? 0]?.track;
  if (!track && !opt.sound && !opt.voice) return null;
  const data = new Float32Array(plan.frames * samplesPerFrame);
  const sink = track ? new AudioBufferSink(track) : null;
  for (const b of plan.blocks) {
    signal.throwIfAborted();
    const base = b.start * samplesPerFrame,
      count = b.frames * samplesPerFrame;
    if (b.type === 'animation') {
      if (opt.sound) data.set(score(b.shot), base);
    } else if (sink) {
      const begin = media.start + b.from / 1000;
      try {
        for await (const packet of sink.buffers(Math.max(0, begin - 0.12), begin + count / hz)) {
          signal.throwIfAborted();
          placeAudio(data, base, count, begin, packet);
        }
      } catch (error) {
        signal.throwIfAborted();
        throw Error(
          '原声音轨解码失败。关闭原声或选另一条音轨后重试。 / Could not decode original sound. Mute it or choose another track.'
        );
      }
      for (let j = 0; j < 480 && j < count / 2; j++) {
        data[base + j] *= j / 480;
        data[base + count - 1 - j] *= j / 480;
      }
    }
    progress((b.start + b.frames) / plan.frames);
  }
  const pcm = new Int16Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const y = opt.voice?.length > i ? data[i] * 0.23 + opt.voice[i] * 0.96 : data[i];
    pcm[i] = Math.round(clamp(y, -0.998, 0.998) * 32767);
  }
  return new Uint8Array(pcm.buffer);
}

function drawFootage(g, frame, b, i, opt) {
  const { width: w, height: h } = g.canvas;
  const tall = h > w,
    cn = opt.lang === 'zh';
  const [x, y, rw, rh] = imagePlacement(frame.width, frame.height, w, h, opt.fit);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#090e14';
  g.fillRect(0, 0, w, h);
  if (x > 1 || y > 1) {
    const k = Math.max(w / frame.width, h / frame.height) * 1.15;
    const dw = k * frame.width,
      dh = k * frame.height;
    g.save();
    g.globalAlpha = 0.24;
    g.filter = 'blur(' + Math.round(Math.min(w, h) / 40) + 'px)';
    g.drawImage(frame, (w - dw) / 2, (h - dh) / 2, dw, dh);
    g.restore();
  }
  g.drawImage(frame, x, y, rw, rh);
  const W = tall ? 900 : 1600,
    H = tall ? 1600 : 900;
  g.setTransform(w / W, 0, 0, h / H, 0, 0);
  const simulated = !b.shot.imported;
  if (opt.tag || simulated) {
    const left = 46,
      top = tall ? 78 : 41;
    const title = simulated
      ? cn
        ? '模拟赛  /  原片'
        : 'SIMULATED  /  SOURCE'
      : cn
        ? '原片'
        : 'SOURCE';
    const label = title + (opt.tag ? '     ' + b.shot.names.join(' / ') : '');
    const clock = clockText(b.from + (i * 1000) / fps, true);
    g.font = 'bold 23px system-ui, sans-serif';
    const len = Math.ceil(g.measureText(label).width) + 123;
    g.fillStyle = 'rgba(4,10,17,.86)';
    g.beginPath();
    g.roundRect(left, top, len, 48, 6);
    g.fill();
    g.fillStyle = simulated ? '#ffa86d' : '#74f1ce';
    g.fillRect(left, top + 6, 5, 36);
    g.fillStyle = '#f5f8ff';
    g.fillText(label, left + 17, top + 32);
    g.font = '600 19px monospace';
    g.fillStyle = '#c4d0de';
    g.textAlign = 'right';
    g.fillText(clock, left + len - 13, top + 31, 80);
    g.textAlign = 'left';
  }
  if (opt.caption) subtitle(g, sourceLine(b, opt.lang), W, H, i / Math.max(1, b.frames - 1), tall);
  g.restore();
}

export async function renderCut(media, painter, plan, opt, progress, signal) {
  const pcm = await editAudio(media, plan, opt, (x) => progress(0.12 * x, 'audio'), signal);
  signal.throwIfAborted();
  const frames = pictures(media, plan, opt, signal);
  let last = null;
  const draw = async (g, f) => {
    const { value: item, done } = await frames.next();
    if (done || item.b.start + item.i !== f) throw imageError();
    const { b, i, canvas } = item;
    if (canvas) drawFootage(g, canvas, b, i, opt);
    else painter.paint(g, b.shot, i / (b.frames - 1), { ...opt, labels: true, stamp: true });
    // A short dip marks a change of source, without stealing frames or blacking
    // out the last result. Cuts keep all original timestamps.
    const edge = Math.min(f > i ? i : 6, b.start + b.frames < plan.frames ? b.frames - i - 1 : 6);
    if (edge < 4) {
      g.save();
      g.fillStyle = 'rgba(5,9,15,' + 0.54 * (1 - edge / 4) ** 2 + ')';
      g.fillRect(0, 0, g.canvas.width, g.canvas.height);
      g.restore();
    }
    last = b;
  };
  try {
    return await renderMovie(
      opt,
      plan.frames,
      pcm,
      draw,
      (x) => progress(0.12 + 0.88 * x, last?.type || 'video'),
      signal
    );
  } finally {
    await frames.return();
  }
}
