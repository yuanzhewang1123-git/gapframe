import { encodeClip } from './mp4.mjs';
import { encodeMix, canShareAudio } from './aac.mjs';
import { fps, framesAt } from './events.mjs';
import { mixSound } from './sound.mjs';
export function size(opt) {
  let W = opt.quick ? 1280 : 1920,
    H = opt.quick ? 720 : 1080;
  return opt.tall ? [H, W] : [W, H];
}
export async function movie(painter, clips, opt, progress = () => {}, signal = null) {
  const n = framesAt(clips);
  if (n > fps * 180) throw Error('最长 180 秒 / Up to 180 seconds');
  const audio = mixSound(clips, opt.sound, opt.voice);
  return renderMovie(opt, n, audio, (g, f) => painter.draw(g, clips, f, opt), progress, signal);
}

// Both animated shots and local footage edits use the same frame clock,
// muxer and AAC/PCM fallback. A recorded frame may require an async decode.
export async function renderMovie(opt, n, audio, draw, progress, signal) {
  if (!Number.isInteger(n) || n < 1 || n > fps * 180) throw Error('最长 180 秒 / Up to 180 seconds');
  const [W, H] = size(opt);
  signal?.throwIfAborted();
  const timeline = { fps, frames: n, signal };
  let fallback = '';
  if (audio) {
    if (await canShareAudio()) {
      try {
        timeline.aac = await encodeMix(audio);
      } catch (e) {
        fallback = e.message;
        timeline.pcm = audio;
      }
    } else {
      timeline.pcm = audio;
      fallback = 'AAC unavailable';
    }
  }
  const video = await encodeClip(W, H, (g, t) => draw(g, Math.round(t * fps)), progress, timeline);
  const ext = timeline.pcm ? 'mov' : 'mp4';
  return {
    blob: new Blob([video], { type: ext === 'mov' ? 'video/quicktime' : 'video/mp4' }),
    ext,
    delay: timeline.aac?.delay,
    fallback,
  };
}
export function still(painter, s, p, opt) {
  const c = document.createElement('canvas');
  [c.width, c.height] = size({ ...opt, quick: false });
  painter.paint(c.getContext('2d'), s, p, opt);
  return new Promise((ok, bad) =>
    c.toBlob((b) => (b ? ok(b) : bad(Error('PNG encoder'))), 'image/png')
  );
}
export function save(blob, name) {
  const a = document.createElement('a');
  a.download = name;
  const u = URL.createObjectURL(blob);
  a.href = u;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 45000);
}
