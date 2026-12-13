// Original, deterministic sound design. All attack times share the picture clock.
import { fps, framesAt, isPit, finishPlan, clamp } from './events.mjs';
import { serviceWindow } from './service.mjs';
import { ease } from './motion.mjs';
export const hz = 48000;
export function score(s) {
  const n = (s.frames * hz) / fps,
    d = n / hz,
    buf = new Float32Array(n),
    tau = 2 * Math.PI;
  let seed = s.lap * 349 + 374,
    lo = 0,
    air = 0,
    cycle = 0,
    cycle2 = 0;
  const noise = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  const at = (t, len, func) => {
    let start = Math.round(t * hz),
      count = Math.round(len * hz);
    for (let i = 0; i < count && start + i < n; i++) {
      if (start + i >= 0) buf[start + i] += func(i / hz, i / count);
    }
  };
  const tone = (time, f, amp = 0.27, len = 0.3) =>
    at(
      time,
      len,
      (t, p) =>
        amp *
        Math.min(t * 1100, 1) *
        (Math.sin(f * tau * t) +
          0.34 * Math.sin(f * 2.007 * tau * t) +
          0.24 * Math.sin(f * 0.5 * tau * t)) *
        Math.exp(-6.1 * p)
    );
  const hit = (time, a = 0.24) =>
    at(
      time,
      0.37,
      (t, p) =>
        a *
        Math.min(t * 850, 1) *
        (Math.sin((64 * t + 1.1 * (1 - Math.exp(-60 * t))) * tau) + 0.5 * noise() * Math.exp(-110 * t)) *
        Math.exp(-4.2 * p)
    );
  const swish = (time, len = 0.39, a = 0.22) => {
    let lp = 0;
    at(time - len * 0.55, len, (t, p) => {
      lp = lp * 0.78 + noise() * 0.22;
      return a * (lp * 0.7 + Math.sin((144 * t - 85 * t * t) * tau) * 0.28) * Math.sin(p * Math.PI) ** 4;
    });
  };
  // Vary load, firing interval and reflections with each camera cut. A soft
  // limiter on the exhaust leaves room for narration and the finish cues.
  const corner = s.kind === 'bend',
    grid = s.kind === 'start',
    line = s.kind === 'finish',
    pit = isPit(s);
  const ratios = grid
    ? [0.43, 0.535, 0.623, 0.723, 0.835]
    : corner
      ? [0.14, 0.252, 0.764, 0.919]
      : line
        ? [0.12]
        : [0.19, 0.455, 0.825];
  const gear = ratios.map((x) => x * d);
  let wind = 0,
    body = 0,
    rough = 0,
    rev = 0,
    rev2 = 0;
  for (let i = 0; i < n; i++) {
    let t = i / hz,
      p = i / n,
      r = noise();
    lo = 0.943 * lo + 0.057 * r;
    air = air * 0.69 + r * 0.31;
    wind = wind * 0.857 + r * 0.143;
    body = body * 0.988 + 0.012 * r;
    rough = rough * 0.962 + 0.038 * noise();
    if (pit) {
      const hum = 0.74 + 0.16 * Math.cos(tau * (t * 0.68));
      const sweep =
        Math.exp(-Math.pow((p - 0.18) * 10, 2)) + 0.84 * Math.exp(-Math.pow((p - 0.831) * 10, 2));
      buf[i] =
        (0.039 * Math.sin(t * 53 * tau) +
          0.024 * Math.sin(t * 80 * tau) +
          lo * 0.092 +
          0.013 * Math.sin(t * 159 * tau)) *
        hum;
      cycle += (tau * (600 - 173 * ease(0.1, 0.31, p) + 240 * ease(0.73, 0.94, p))) / hz;
      buf[i] +=
        sweep *
        (wind * 0.13 +
          body * 0.44 +
          0.024 * Math.sin(cycle) +
          0.023 * Math.sin(cycle * 1.5) +
          0.021 * Math.sin(cycle * 0.34));
      continue;
    }
    const local = t - (gear.findLast((g) => g <= t) ?? -10),
      cut = local < 0.12 ? Math.pow(1 - local / 0.12, 4) : 0;
    const pace = corner
      ? 0.26 + 0.7 * Math.abs(Math.cos(Math.PI * (p + 0.02)))
      : grid
        ? clamp((p - 0.43) * 2.25)
        : 0.55 + 0.422 * p;
    const pass = ease(0.385, 0.634, p);
    const near = Math.pow(Math.sin(Math.PI * p), 4);
    let freq = corner ? 330 + pace * 204 : grid ? 245 + 205 * pace : 405 + 115 * pace;
    let intensity = corner ? 0.45 + 0.53 * pace : grid ? 0.28 + 0.7 * pace : 0.79 + 0.18 * near;
    let road = 0.5 + 0.42 * pace;
    if (grid && p < 0.43) {
      freq = 266 + 77 * ease(0.12, 0.335, p) + 22 * Math.sin(t * 6.42) + 5 * Math.sin(57 * t);
      road = 0.04;
    } else {
      const drop = corner && p < 0.39 ? -1 : 1;
      freq -= drop * 68 * Math.exp(-local * 3.6);
      intensity *= 1 - cut * 0.66;
    }
    if (line) {
      intensity =
        (1 - ease(0.14, 0.66, p)) * 0.66 + 0.6 * Math.pow(Math.sin(Math.PI * clamp(p / 0.6)), 6);
      freq *= 1 - 0.49 * ease(0.145, 0.4, p);
      road = 1 - ease(0.23, 0.52, p);
    } else if (!corner && !grid) {
      freq *= 1.04 - 0.1 * pass;
      intensity *= 1 - 0.36 * pass;
    }
    rev += 0.003 * (freq * (1 + 0.074 * rough) - rev);
    rev2 += 0.0017 * (freq * (0.88 + 0.052 * Math.sin(t * 3.4) + 0.072 * lo + 0.15 * (1 - pass)) - rev2);
    cycle += (rev * tau) / hz;
    cycle2 += (rev2 * tau) / hz;
    const wave = cycle + 0.09 * Math.sin(cycle * 0.33) + 0.4 * rough;
    const pop =
      0.38 * Math.sin(wave) +
      0.207 * Math.sin(2 * wave + 0.1) +
      0.188 * Math.sin(3 * wave + 1.5) +
      0.112 * Math.sin(5 * wave + 0.5) +
      0.1 * Math.sin(6 * wave + 1.6);
    const rumble =
      0.31 * Math.sin(cycle / 3) +
      0.19 * Math.sin((cycle * 2) / 3) +
      0.26 * Math.sin(cycle / 6 + 0.3) +
      body * 1.55;
    const other =
      0.56 * Math.sin(cycle2) +
      0.22 * Math.sin(2 * cycle2) +
      0.2 * Math.sin(cycle2 / 3) +
      0.22 * Math.sin(3 * cycle2 + 0.45);
    const motor = Math.tanh(
      (0.8 * pop + 0.79 * rumble + 0.49 * other) * (1.1 + 1.15 * rough) + 0.22 * air
    );
    const tire = lo * 0.1 + body * 0.46 + (air - wind) * 0.049 + wind * 0.064 + rough * 0.17;
    buf[i] = motor * 0.124 * intensity + tire * road;
    if (i > 4517) buf[i] += buf[i - 1511] * 0.18 + buf[i - 4517] * 0.092;
  }
  if (!pit && !line) {
    for (const t of gear) {
      hit(t, 0.136);
      swish(t + 0.025, 0.101, 0.096);
    }
  }

  if (s.kind === 'start') {
    for (let j = 0; j < 5; j++) tone((j * d * 0.43) / 6.25, 480, 0.18, 0.135);
    hit(d * 0.43, 0.38);
    swish(d * 0.55);
  } else if (s.kind === 'finish') {
    const plan = finishPlan(s);
    plan.t.forEach((t, i) => {
      tone(t, i ? 1110 : 692, 0.32);
      hit(t, 0.13);
    });
    swish(d * 0.344, 0.34, 0.12);
  } else if (isPit(s)) {
    for (const t of [0.14, 0.39, 0.58, 0.77]) {
      swish(t * d, 0.33, 0.19);
      hit(t * d, 0.28);
    }
    for (const second of [false, true]) {
      const { parked, release } = serviceWindow(s, second);
      for (const delta of [0.12, 0.17, 0.24, 0.69, 0.76, 0.83]) {
        at(
          (parked + delta * (release - parked)) * d,
          0.039,
          (x, p) => (0.057 * Math.sin(735 * x * tau) + noise() * 0.16) * Math.exp(-3.4 * p)
        );
      }
      tone(release * d, 884, 0.075, 0.12);
      swish(release * d, 0.25, 0.095);
    }
    tone(d * 0.88, 703, 0.14);
    tone(d * 0.88 + 0.13, s.gain + s.pitAdv > s.deficit ? 1056 : 494, 0.19);
  } else {
    const n = s.trace?.group === 'exchange' ? s.trace.turns : 1;
    for (let i = 0; i < n; i++) {
      swish(((i + 0.303) * d) / n);
      swish(((i + 0.714) * d) / n);
      hit(((i + 0.72) * d) / n, 0.13);
    }
  }
  for (let i = 0; i < n; i++) buf[i] *= clamp(Math.min(i / 1040, (n - i - 1) / 4000));
  return buf;
}
export function mixSound(list, sfx = true, voice = null) {
  if (!sfx && !voice) return null;
  const count = (framesAt(list) * hz) / fps;
  if (count > hz * 180) throw Error('最长 180 秒 / Up to 180 seconds');
  const out = new Int16Array(count);
  let offset = 0;
  for (const s of list) {
    const size = (s.frames * hz) / fps,
      b = sfx ? score(s) : null;
    for (let i = 0; i < size; i++) {
      let j = i + offset;
      let x = (voice?.[j] || 0) * 0.96 + (b?.[i] || 0) * (voice?.length > j ? 0.225 : 1);
      out[j] = Math.round(clamp(x, -0.995, 0.995) * 32767);
    }
    offset += size;
  }
  return new Uint8Array(out.buffer);
}
export function wave(pcm) {
  const arr = new ArrayBuffer(44 + pcm.byteLength),
    hd = new DataView(arr),
    raw = new Uint8Array(arr),
    str = (at, s) => raw.set(new TextEncoder().encode(s), at);
  str(0, 'RIFF');
  hd.setUint32(4, pcm.byteLength + 36, true);
  str(8, 'WAVEfmt ');
  hd.setUint32(16, 16, true);
  hd.setUint16(20, 1, true);
  hd.setUint16(22, 1, true);
  hd.setUint32(24, hz, true);
  hd.setUint32(28, hz * 2, true);
  hd.setUint16(32, 2, true);
  hd.setUint16(34, 16, true);
  str(36, 'data');
  hd.setUint32(40, pcm.byteLength, true);
  raw.set(pcm, 44);
  return new Blob([arr], { type: 'audio/wav' });
}
export async function decodeNarration(buffer) {
  let decoder = new OfflineAudioContext(1, hz, hz),
    raw = await decoder.decodeAudioData(buffer);
  if (raw.duration > 180) throw Error('音轨太长 / Audio over 180 s');
  let result = new Float32Array(raw.length);
  for (let i = 0; i < raw.numberOfChannels; i++) {
    let channel = raw.getChannelData(i);
    for (let j = 0; j < raw.length; j++) result[j] += channel[j] / raw.numberOfChannels;
  }
  return result;
}
