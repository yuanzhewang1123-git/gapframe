import { hz } from './sound.mjs';

export function imagePlacement(w, h, W, H, fit) {
  const k = fit === 'fill' ? Math.max(W / w, H / h) : Math.min(W / w, H / h);
  const width = Math.round((w * k) / 2) * 2,
    height = Math.round((h * k) / 2) * 2;
  return [(W - width) / 2, (H - height) / 2, width, height];
}

// Anchor each audio packet to presentation time. Accumulating the rounded
// length of thousands of 44.1 kHz packets causes audible drift at 48 kHz.
export function placeAudio(dest, base, count, start, { timestamp, buffer }) {
  const raw = (timestamp - start) * hz,
    offset = Math.abs(raw - Math.round(raw)) < 1e-6 ? Math.round(raw) : raw,
    rate = buffer.sampleRate / hz;
  const a = Math.max(0, Math.ceil(offset - 1e-6));
  const b = Math.min(count, Math.ceil(offset + buffer.length / rate - 1e-6));
  if (b <= a) return 0;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  for (let i = a; i < b; i++) {
    const t = Math.max(0, (i - offset) * rate),
      j = Math.min(Math.floor(t), buffer.length - 1),
      u = t - j;
    let sum = 0;
    for (const data of channels) sum += data[j] + ((data[j + 1] ?? data[j]) - data[j]) * u;
    dest[base + i] = sum / channels.length;
  }
  return b - a;
}

// Container creation time and a tagged recording date can disagree after an
// edit. Only a clock overlapping the requested race is useful for alignment.
export function recordingTimes(tags) {
  return [
    ...new Set(
      [tags?.date, tags?.creationTime]
        .filter((t) => t instanceof Date)
        .map((t) => t.getTime())
        .filter(Number.isFinite)
    ),
  ];
}
export function suggestOffset(origin, created, duration, raceEnd) {
  if (Array.isArray(created))
    return (
      created.map((c) => suggestOffset(origin, c, duration, raceEnd)).find((x) => x != null) ?? null
    );
  if (![origin, created, duration, raceEnd].every(Number.isFinite)) return null;
  const delta = origin - created;
  return delta >= duration || delta <= -raceEnd ? null : Math.round(delta);
}

// A conservative hint for a conventional row of red start lamps. Require
// compact, similarly sized islands, a common baseline and even spacing.
// A static logo alone cannot fire the temporal test below.
export function lightsInFrame(rgba, w, h) {
  const n = w * h,
    mask = new Uint8Array(n),
    stack = new Int32Array(n);
  const dots = [];
  for (let i = 0; i < n; i++) {
    const [r, g, b] = [rgba[4 * i], rgba[4 * i + 1], rgba[4 * i + 2]];
    if (r > 118 && r > g * 1.55 + 27 && r > b * 1.35 + 24) mask[i] = 1;
  }
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue;
    let left = w,
      top = h,
      right = 0,
      bottom = 0,
      total = 0,
      size = 1;
    stack[0] = i;
    mask[i] = 0;
    const add = (j) => {
      if (mask[j]) {
        mask[j] = 0;
        stack[size++] = j;
      }
    };
    while (size) {
      const j = stack[--size],
        x = j % w,
        y = Math.floor(j / w);
      total++;
      left = Math.min(x, left);
      right = Math.max(x, right);
      top = Math.min(y, top);
      bottom = Math.max(y, bottom);
      if (x > 0) add(j - 1);
      if (x + 1 < w) add(j + 1);
      add(j - w);
      add(j + w);
    }
    const dx = right - left + 1,
      dy = bottom - top + 1;
    if (
      total >= 5 &&
      dx <= w / 8 &&
      dx >= 2 &&
      dy >= 2 &&
      dx / dy >= 0.43 &&
      dx / dy < 1.9 &&
      total >= dx * dy * 0.38
    ) {
      dots.push({ x: (left + right) / 2, y: (top + bottom) / 2, d: dx });
    }
  }
  if (dots.length > 90) return 0;
  dots.sort((a, b) => a.x - b.x);
  let best = 0;
  for (const a of dots) {
    const peers = dots.filter(
      (b) =>
        b.x > a.x &&
        Math.abs(a.y - b.y) <= Math.max(2, a.d * 0.45) &&
        b.d >= a.d * 0.55 &&
        b.d <= a.d * 1.85
    );
    for (const b of peers) {
      const step = b.x - a.x;
      if (step < Math.max(a.d, 3) || step > Math.min(w * 0.22, 5 * a.d)) continue;
      let count = 2;
      while (
        count < 5 &&
        peers.some((d) => Math.abs(d.x - a.x - step * count) < Math.max(1.5, step * 0.19))
      )
        count++;
      best = Math.max(best, count);
    }
  }
  return best;
}
export function lightsOut(series) {
  for (let i = 1; i < series.length - 1; i++) {
    const [time, n] = series[i];
    if (n > 1 || series[i + 1][1] > 1 || series[i - 1][1] !== 5) continue;
    // Work backwards through stable groups. Individual missing detections
    // must not promote a single red scene to a lights-out suggestion.
    let pos = i - 1,
      first = time,
      valid = true;
    for (const target of [5, 4, 3, 2]) {
      let hits = 0;
      for (; pos >= 0 && time - series[pos][0] <= 12000; pos--) {
        const [at, value] = series[pos];
        if (value === target) {
          hits++;
          first = at;
        } else if (value === target - 1) break;
        else if (value >= target + 1) break;
      }
      if (hits < 2) {
        valid = false;
        break;
      }
    }
    if (valid && time - first >= 1800) return time;
  }
  return null;
}
