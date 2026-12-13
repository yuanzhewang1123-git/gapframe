import { practiceRace } from './practice.mjs';
import { parseField, detectField } from './field.mjs';
import { fps, preset, clamp } from './events.mjs';
import { clockText } from './cuts.mjs';
import { renderMovie } from './encode.mjs';
import { mixSound } from './sound.mjs';

export { practiceRace };

// An original practice broadcast. The shot list is intentionally different
// from the analytical camera and contains no editor markers or known cuts.
export function practiceFeed() {
  const field = parseField(practiceRace()),
    events = detectField(field);
  const pick = (group) => ({
    ...events.find((e) => e.trace.group === group),
    style: 'day',
    source: 'feed',
  });
  const duel = pick('duel'),
    swap = pick('exchange'),
    pit = pick('pit'),
    pass = pick('pass');
  const start = preset('start', { style: 'day', source: 'feed', frames: 15 * fps });
  const scenes = [
    [0, 15, start, 0, 1, 'front'],
    [15, 27, swap, 0, 0.5, 'side'],
    [27, 38, swap, 0.5, 1, 'follow'],
    [38, 44, pit, 0, 0.14, 'auto'],
    [44, 51, pit, 0.14, 0.38999, 'auto'],
    [51, 57, pit, 0.39, 0.58, 'auto'],
    [57, 62, pit, 0.58, 0.76999, 'auto'],
    [62, 69, duel, 0.05, 0.98, 'follow'],
    [69, 79, pit, 0.77, 1, 'auto'],
    [79, 90, pass, 0.02, 0.99, 'side'],
    [90, 96, { ...pass, kind: 'bend', trace: undefined }, 0, 1, 'front'],
  ];
  return {
    seconds: 96,
    audio: () => mixSound(scenes.map(([a, b, s]) => ({ ...s, frames: (b - a) * fps }))),
    frame(g, painter, frame) {
      const time = frame / fps,
        [from, to, s, a, b, cam] = scenes.find(([, end]) => time < end) || scenes.at(-1);
      let p = a + (b - a) * clamp((time - from) / (to - from));
      if (from === 0) p = time < 8 ? (0.43 * time) / 8 : 0.43 + (0.57 * (time - 8)) / 7;
      painter.paint(g, { ...s, cam }, p, { lang: 'en', labels: false, hud: false, stamp: false });
      g.save();
      g.setTransform(g.canvas.width / 1280, 0, 0, g.canvas.height / 720, 0, 0);
      const panel = (x, y, w, h) => {
        g.fillStyle = '#080c14ec';
        g.beginPath();
        g.roundRect(x, y, w, h, 5);
        g.fill();
      };
      // Use a separate timing tower and clock so source samples remain
      // recognizable before and after the explanatory camera is inserted.
      panel(36, 146, 154, 118);
      g.fillStyle = '#8ef7d6';
      g.fillRect(36, 146, 5, 33);
      g.font = '700 17px monospace';
      g.fillText('SPRINT  /  01', 51, 169);
      s.names.forEach((name, i) => {
        const y = 190 + i * 35;
        g.fillStyle = s.colors?.[i] || ['#f75149', '#6afbe2'][i];
        g.fillRect(50, y, 5, 25);
        g.font = '750 22px system-ui';
        g.fillStyle = '#fff';
        g.fillText(name, 64, y + 20);
        g.font = '600 15px monospace';
        g.fillStyle = '#a7b8c3';
        g.fillText('#' + field.drivers.find((d) => d.code === name)?.number, 146, y + 18);
      });
      panel(935, 38, 306, 42);
      g.fillStyle = '#9bf7d4';
      g.font = 'italic 800 20px system-ui';
      g.fillText('GF', 952, 66);
      g.font = '600 16px monospace';
      g.fillStyle = '#fff';
      g.fillText('SIMULATED   ' + clockText(Math.max(0, 1000 * (time - 8))).slice(3), 1000, 65);
      if (time < 9) {
        panel(462, 55, 356, 82);
        for (let j = 0; j < 5; j++) {
          g.fillStyle = time >= j + 2 && time < 8 ? '#ff282b' : '#343942';
          g.beginPath();
          g.arc(506 + j * 67, 96, 22, 0, Math.PI * 2);
          g.fill();
        }
      }
      g.restore();
    },
  };
}

export async function sampleRecording(painter, signal, progress) {
  const name = 'Gapframe-Sprint-simulated.mp4';
  // On Pages, use the compact pre-render of the same synthetic feed.
  // The downloaded single-file editor can recreate it entirely offline.
  if (location.protocol === 'https:' && location.hostname === 'yuanzhewang1123-git.github.io') {
    try {
      const r = await fetch('/gapframe/media/examples/' + name, {
        credentials: 'omit',
        redirect: 'error',
        signal,
      });
      if (r.ok && r.headers.get('content-type')?.startsWith('video/'))
        return new File([await r.blob()], name, { type: 'video/mp4' });
    } catch {
      signal.throwIfAborted();
    }
  }
  const feed = practiceFeed();
  const result = await renderMovie(
    { quick: true },
    feed.seconds * fps,
    feed.audio(),
    (g, f) => feed.frame(g, painter, f),
    progress,
    signal
  );
  return new File([result.blob], name.replace('.mp4', '.' + result.ext), { type: result.blob.type });
}
