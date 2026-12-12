// Two tones share one PCM buffer. Browser timers and animation callbacks never
// schedule the second hit. A positive reading means that car A crossed first.
export const replayRate = 48000;
export const replayLimit = 60000;
const samplesPerMs = replayRate / 1000;

export function crossingPlan(gap, fps = 48) {
  if (!Number.isSafeInteger(gap) || Math.abs(gap) > replayLimit || ![24, 48].includes(fps)) {
    throw new RangeError('Expected a gap within 60 seconds in whole milliseconds and 24 or 48 fps.');
  }
  const hits = [-gap, gap].map((delay) => replayRate + Math.max(delay, 0) * samplesPerMs);
  // Quantize only the end of the quiet tail to the slower frame grid.
  // A WAV requested before codec detection must fit both MOV profiles exactly.
  const frames = Math.ceil(((Math.abs(gap) + 2750) * 24) / 1000) * (fps / 24);
  return {
    gap,
    fps,
    hits,
    frames,
    samples: frames * (replayRate / fps),
    leader: gap === 0 ? -1 : gap > 0 ? 0 : 1,
  };
}

export function playhead(plan, seconds) {
  const time = Math.round(seconds * replayRate);
  const arrival = plan.hits.map((hit) => (time - hit) / replayRate);
  const last = Math.min(...arrival);
  const done = last >= -0.5 / plan.fps - 1e-9;
  const started = Math.max(...arrival) >= -0.5 / plan.fps - 1e-9;
  // The clock runs in real time. A bounded, expressly schematic distance keeps
  // the first car visible on long readings. Ease to a hold after BOTH arrive.
  const post = Math.max(0, last);
  const hold = Math.min(post, 0.12);
  const stopped = post - hold + (hold * hold) / 0.24;
  return {
    arrival,
    started,
    done,
    value: done ? Math.abs(plan.gap) : Math.max(0, Math.round((time - replayRate) / samplesPerMs)),
    nose: arrival.map((delta) => {
      const d = delta - stopped;
      return d < 0 ? 0.302 * Math.tanh(2.43 * d) : 0.37 * Math.tanh(2.15 * d);
    }),
  };
}

const pingCache = new Map();
function ping(index) {
  if (pingCache.has(index)) return pingCache.get(index);
  const f = index ? 1174.659 : 783.991;
  const phase = (p) => Math.sin(2 * Math.PI * p);
  let state = 4075 + index;
  const signal = Float32Array.from({ length: 13920 }, (_, n) => {
    const t = n / replayRate;
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const touch = 0.18 * (state / 2147483648 - 1) * Math.exp(-t / 0.0033);
    const note =
      phase(f * t) * Math.exp(-t / 0.065) +
      0.36 * phase(2.0037 * f * t + 0.07) * Math.exp(-t / 0.031) +
      0.13 * phase(2.81 * f * t + 0.2) * Math.exp(-t / 0.018) +
      0.39 * phase(0.5 * f * t - 0.08) * Math.exp(-t / 0.044) +
      0.382 * phase(145 * t + 0.386 * (1 - Math.exp(-133 * t))) * Math.exp(-t / 0.0136);
    const fade = Math.min(1, (0.29 - t) / 0.04);
    return 0.226 * (1 - Math.exp(-t / 0.00068)) * (note + touch) * fade * fade * (3 - 2 * fade);
  });
  pingCache.set(index, signal);
  return signal;
}

export function crossingPCM(plan) {
  const pcm = new Uint8Array(plan.samples * 2);
  const data = new DataView(pcm.buffer);
  for (const [car, start] of plan.hits.entries()) {
    const tone = ping(car);
    for (let i = 0; i < tone.length; i++) {
      const j = (start + i) * 2;
      const value = data.getInt16(j, true) + Math.round(32767 * tone[i]);
      data.setInt16(j, Math.max(-32768, Math.min(32767, value)), true);
    }
  }
  return pcm;
}

export function crossingWave(plan) {
  return pcmWave(crossingPCM(plan));
}

export function pcmWave(pcm) {
  const bytes = new Uint8Array(44 + pcm.byteLength);
  const wav = new DataView(bytes.buffer);
  const tag = (i, value) => bytes.set(new TextEncoder().encode(value), i);
  tag(0, 'RIFF');
  wav.setUint32(4, bytes.byteLength - 8, true);
  tag(8, 'WAVEfmt ');
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true);
  wav.setUint16(22, 1, true);
  wav.setUint32(24, replayRate, true);
  wav.setUint32(28, replayRate * 2, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  tag(36, 'data');
  wav.setUint32(40, pcm.byteLength, true);
  bytes.set(pcm, 44);
  return bytes;
}
