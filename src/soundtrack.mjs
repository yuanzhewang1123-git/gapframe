// The two five-second caption boundaries stay fixed. Only the *silent* tail
// of the last overhead shot can grow, leaving at least a second for the cover.
import { crossingPlan, crossingPCM, replayRate } from './replay.mjs';
const mixSize = 15 * replayRate;
const samplesAt = (s) => Math.round(s * replayRate);
export function storyClock(beats) {
  const shots = [beats[0], beats[2]].map(({ point }, i) => {
    if (!Number.isSafeInteger(point?.gap)) throw new RangeError('Whole milliseconds required');
    // For a wider gap, keep the illustrative shot and leave out the tones.
    const plan = Math.abs(point.gap) <= 2500 ? crossingPlan(point.gap, 24) : null;
    const offset = i === 0 ? 0.75 : 9.75;
    const hits = plan ? plan.hits.map((x) => x + samplesAt(offset)) : [];
    return { point, plan, offset, hits };
  });
  const last = Math.max(0, ...shots[1].hits);
  const cover = Math.max(12.5, Math.ceil(last / 2000 + 12) / 24);
  return { shots, cover, frames: 360, fps: 24 };
}

// An original 96 BPM underscore. Everything is synthesized locally, including
// the engine sweeps and air. No recording or platform audio encoder is needed.
let backing;
function music() {
  if (backing) return backing;
  const out = new Float32Array(mixSize);
  const tau = 2 * Math.PI,
    size = 16384;
  const cycle = Float32Array.from({ length: size }, (_, i) => Math.sin((tau * i) / size));
  const sin = (phase) => cycle[(phase * size) & (size - 1)];
  let seed = 738391;
  const noise = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  const fade = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const put = (start, duration, tone) => {
    const begin = samplesAt(start),
      end = Math.min(mixSize, begin + samplesAt(duration));
    for (let n = begin; n < end; n++) out[n] += tone((n - begin) / replayRate);
  };
  const low = (at, hz, amount) => {
    const length = 1.244;
    put(at, length, (t) => {
      const env = fade(t / 0.027) * fade((length - t) / 0.27);
      const phase = hz * t;
      return amount * env * (sin(phase) + 0.42 * sin(phase * 2 + 0.017) + 0.17 * sin(phase * 3.003));
    });
  };
  const kick = (at, amount) => {
    put(at, 0.566, (t) => {
      const phase = 52 * t + 3.68 * (1 - Math.exp(-t * 32));
      const a = fade(t / 0.002) * fade((0.566 - t) / 0.077);
      return (
        a *
        amount *
        ((sin(phase) + 0.3 * sin(phase * 2 + 0.04)) * Math.exp(-9.5 * t) +
          0.11 * noise() * Math.exp(-t * 149))
      );
    });
  };
  const pluck = (at, hz, gain) => {
    put(at, 1.328, (t) => {
      const a = fade(t / 0.008) * fade((1.328 - t) / 0.14);
      const p = hz * t;
      return (
        gain *
        a *
        ((sin(p) + 0.33 * sin(p * 1.004)) * Math.exp(-t * 3.35) +
          0.57 * sin(2.003 * p + 0.045) * Math.exp(-t * 9.88) +
          0.12 * noise() * Math.exp(-t * 42))
      );
    });
  };
  // G minor. The sparse opening and the break at ten seconds leave room for
  // the two crossing pairs. Small staggered repeats act as short room echoes.
  const roots = [49, 49, 49, 58.2705, 65.4064, 73.416, 49, 58.2705, 49, 49, 49, 49];
  for (let bar = 0; bar < roots.length; bar++)
    low(bar * 1.25, roots[bar], bar < 4 || bar === 8 ? 0.058 : 0.087);
  const keys = [
    196, 293.665, 392, 174.615, 0, 0, 0, 0, 0, 0, 0, 0, 146.832, 196, 293.665, 349.228, 196, 293.665,
    392, 466.164, 293.665, 261.626, 349.228, 392, 233.082, 293.665, 392, 587.33, 466.164, 392, 293.665,
    261.626, 0, 0, 0, 0, 0, 0, 0, 0, 195.998, 293.665, 392, 0, 587.33, 392,
  ];
  keys.forEach((freq, i) => {
    if (!freq) return;
    const t = i * 0.3125;
    pluck(t, freq, i % 4 ? 0.044 : 0.067);
    pluck(t + 0.46875, freq * 0.999, 0.014);
  });
  for (const beat of [0, 1, 2, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 21, 22])
    kick(beat * 0.625, beat % 4 === 0 ? 0.28 : 0.135);
  // A tonal motor pass with a falling Doppler tail and two upshifts.
  function motor(start, length, amp, base) {
    let phase = 0,
      air = 0,
      rumble = 0,
      wind = 0;
    put(start, length, (t) => {
      const k = t / length;
      const f =
        base +
        355 * k -
        62 * fade((k - 0.237) / 0.018) -
        81 * fade((k - 0.562) / 0.013) -
        211 * fade((k - 0.704) / 0.277);
      const gear =
        1 - 0.29 * fade(1 - Math.abs(k - 0.244) / 0.023) - 0.39 * fade(1 - Math.abs(k - 0.568) / 0.023);
      const env = fade(k / 0.138) * fade((1 - k) / 0.224) * (0.54 + 0.46 * fade(k / 0.47)) * gear;
      const r = noise();
      rumble += 0.019 * (r - rumble);
      air += 0.228 * (r - air);
      wind += 0.53 * (r - wind);
      phase += (f + 1.23 * sin(13.19 * t) + 5.6 * rumble) / replayRate;
      const x = phase + 0.017 * sin(phase / 12 + 0.283);
      const growl =
        0.335 * sin(x / 6 + 0.12) +
        0.38 * sin(x / 3 - 0.02) +
        0.419 * sin(x / 2 - 0.19) +
        0.254 * sin((x * 2) / 3 + 0.17);
      const wheel =
        growl +
        0.868 * sin(x) +
        0.284 * sin((x * 4) / 3 + 0.6) +
        0.156 * sin(x * 1.5) +
        0.48 * sin(x * 2 - 0.3) +
        0.23 * sin(x * 3 + 0.45) +
        0.178 * sin(x * 4 - 0.18) +
        0.166 * sin(x * 5) +
        0.057 * sin(x * 6);
      const grit = 0.79 * air + 3.57 * rumble + 0.3 * wind;
      return (
        amp *
        env *
        (Math.tanh(wheel + grit * (0.85 + 0.15 * sin(x))) +
          0.047 * sin(905 * t + 3.18 * phase) +
          0.57 * rumble)
      );
    });
  }
  motor(0, 1.699, 0.098, 218);
  motor(0.12, 1.18, 0.053, 299);
  motor(4.679, 5.673, 0.125, 226);
  motor(4.927, 4.61, 0.055, 301);
  motor(12.964, 1.989, 0.072, 237);
  function sweep(at, level) {
    let air = 0,
      rumble = 0;
    put(at - 0.535, 0.985, (t) => {
      const k = t - 0.535,
        x = k / (k < 0 ? 0.32 : 0.233);
      const amplitude = fade(1 - Math.abs(x));
      const r = noise();
      rumble += 0.029 * (r - rumble);
      air += (0.093 + 0.37 * amplitude) * (r - air);
      return level * amplitude * (0.84 * rumble + 0.83 * air + 0.338 * sin(146 * t - 73 * t * t));
    });
  }
  sweep(5, 0.124);
  sweep(10, 0.095);
  let pad = 0;
  for (let n = 0; n < mixSize; n++) {
    const t = n / replayRate;
    pad += 0.041 * (noise() - pad);
    const chord = sin(t * 98) + 0.6 * sin(t * 98.23) + 0.37 * sin(t * 146.832) + 0.19 * sin(t * 233.08);
    out[n] += pad * 0.061 + 0.021 * chord * (0.64 + 0.36 * sin(t * 0.8));
  }
  // Small, non-rhythmic reflections behind the lead instruments.
  for (const delay of [3187, 5362, 9958]) {
    for (let j = delay; j < out.length; j++) out[j] += out[j - delay] * 0.103;
  }
  backing = out;
  return out;
}

export function studioMix(clock) {
  const base = music(),
    shape = new Float32Array(mixSize).fill(1);
  const tones = new Uint8Array(mixSize * 2);
  for (const { plan, offset, hits } of clock.shots) {
    if (!plan) continue;
    // Only the end of a silent tail may exceed the film. The last actual
    // tone can end no later than 13.54 seconds.
    const start = samplesAt(offset) * 2;
    tones.set(crossingPCM(plan).subarray(0, tones.length - start), start);
    for (const center of hits) {
      for (let k = -12000; k < 16320; k++) {
        const t = k / replayRate,
          a = (t - 0.046) / 0.096;
        shape[center + k] = Math.min(shape[center + k], 1 - 0.72 * Math.exp(-0.5 * a * a));
      }
    }
  }
  const solo = new DataView(tones.buffer);
  const mix = new Uint8Array(tones.length),
    bed = new Uint8Array(tones.length);
  const total = new DataView(mix.buffer),
    musicTrack = new DataView(bed.buffer);
  for (let n = 0; n < mixSize; n++) {
    const edge = Math.min(1, n / 721, (mixSize - n - 1) / 17520);
    const a = edge * edge * (3 - 2 * edge);
    const raw = base[n] * 1.81 * a * shape[n];
    const b = Math.round((32767 * raw) / (1 + 0.63 * Math.abs(raw)));
    musicTrack.setInt16(n * 2, b, true);
    total.setInt16(n * 2, Math.max(-32768, Math.min(32767, b + solo.getInt16(n * 2, true))), true);
  }
  return { mix, tones, bed };
}
