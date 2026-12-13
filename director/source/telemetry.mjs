import { clamp, isPit, strategic } from './events.mjs';
import { serviceTiming } from './service.mjs';

const AGE = 450; // Drop stale readings. Never extrapolate across a hole in car_data.
const valid = (x, lo, hi) => Number.isSafeInteger(x) && x >= lo && x <= hi;
const lerp = (x, y, f) => Math.round(x + (y - x) * clamp(f));
const stops = [0, 0.14, 0.39, 0.58, 0.77, 0.88, 1];
function parts(s) {
  if (isPit(s)) return 6;
  if (s.trace?.group === 'duel') return s.trace.proof.length;
  if (s.trace?.group === 'exchange') return s.trace.turns;
  return 1;
}
function focus(s, part) {
  if (isPit(s)) {
    const { first, second } = strategic(s);
    return part < 3 ? first : part < 5 ? second : 0;
  }
  if (s.kind === 'finish') return s.winner;
  return s.trace?.group === 'exchange' ? part % 2 : 0;
}
function scene(s, p) {
  const count = parts(s);
  const part = isPit(s)
    ? Math.min(
        5,
        stops.findLastIndex((x) => p >= x)
      )
    : Math.min(count - 1, Math.floor(p * count));
  const u = isPit(s)
    ? clamp((p - stops[part]) / (stops[part + 1] - stops[part]))
    : clamp(p * count - part);
  return { part, u, i: focus(s, part) };
}

// This metadata carries no URL or credentials. The editor only obtains data
// through a live archive selection. Loading a project never contacts a server.
export function anchorShot(s, { event, race, origin }) {
  if (!s.trace || !s.imported) return;
  s.archive = {
    session: event.session_key,
    year: event.year,
    origin,
    venue: race.title,
    numbers: s.names.map((name) => race.drivers.find((d) => d.code === name).number),
    codes: s.names.slice(),
  };
  if (s.trace.group === 'pit') {
    const lap = s.trace.post + 1;
    const rows = race.rows.filter((r) => r.lap === lap);
    const next = s.names.map((name) => rows.find((r) => r.car === name));
    if (
      !rows.some((r) => ['SC', 'VSC', 'RED', 'Y'].includes(r.flag)) &&
      next.every((r) => r && !r.pit && r.flag === 'G' && !r.localYellow)
    ) {
      s.archive.follow = [lap, next[0].elapsed, next[1].elapsed];
    }
  }
}
const match = (s) =>
  s.imported &&
  s.source === 'scan' &&
  s.trace &&
  s.archive &&
  s.names.every((name, i) => s.archive.codes[i] === name) &&
  s.trace.race === 'OF1-' + s.archive.year + '-' + s.archive.session;

export function swapTime(s, part, exchanges) {
  const t = s.trace;
  if (t.code === 'sector') return t.signals[part];
  const index = (t.turnLaps?.[part] ?? s.lap) - t.from;
  const a = t.proof[index - 1],
    b = t.proof[index];
  if (!a || !b) return null;
  // Only the signal in this driver's direction can anchor a shot. The final
  // supported signal is used when a transponder oscillates around the move.
  return (
    exchanges.findLast(
      (x) =>
        x.a === s.names[part % 2] &&
        x.b === s.names[1 - (part % 2)] &&
        x.at > Math.max(a[1], a[2]) &&
        x.at <= Math.max(b[1], b[2])
    )?.at ?? null
  );
}

export function telemetryRequests(shots, { event, race, origin }) {
  const requests = [];
  for (const s of shots) {
    if (!match(s) || event.session_key !== s.archive.session || s.archive.origin !== origin) continue;
    const t = s.trace;
    for (let part = 0; part < parts(s); part++) {
      if (isPit(s) && part === 4) continue; // use the second stop's launch samples
      const i = focus(s, part),
        number = s.archive.numbers[i];
      const crossing = (lap) => t.proof.find((row) => row[0] === lap)?.[i + 1];
      let at = null,
        radius = 2200,
        box = false;
      if (isPit(s)) {
        const lap = [t.from, s.lap, t.rawLap, t.lateLap, null, t.post][part];
        at = part === 0 && t.baseTime ? t.baseTime[i] : crossing(lap);
        box = part === 1 || part === 3;
        if (box) radius = Math.min(45000, (s.stops?.[i]?.lane || 30000) + 9500);
      } else if (s.kind === 'pass') {
        at = swapTime(s, part, race.exchanges);
        radius = 4100;
      } else at = t.proof[part]?.[i + 1];
      if (!Number.isSafeInteger(at)) continue;
      const from = Math.max(Date.parse(event.date_start), origin + at - radius);
      const to = Math.min(Date.parse(event.date_end), origin + at + radius);
      if (to > from) requests.push({ s, part, number, at, from, to, box });
    }
  }
  return requests;
}

function samplesFor(job, raw) {
  const { s, number, from, to } = job;
  const samples = new Map();
  for (const x of raw) {
    const t = Date.parse(x.date);
    if (x.driver_number !== number || x.session_key !== s.archive.session || !valid(t, from, to))
      continue;
    const speed = valid(x.speed, 0, 450) ? x.speed : null,
      gear = valid(x.n_gear, 0, 8) ? x.n_gear : null;
    if (speed != null || gear != null)
      samples.set(t - s.archive.origin, [t - s.archive.origin, speed, gear]);
  }
  return [...samples.values()].sort((a, b) => a[0] - b[0]);
}

// An isolated zero is not enough to place a service scene. A unique cluster
// of low-speed samples around the in-lap crossing anchors the animation only.
// The published stationary / lane durations always come from the pit feed.
function stationary(samples, at, lane) {
  const runs = [];
  let current = null;
  for (const [t, speed] of samples) {
    if (speed == null || speed > 2 || Math.abs(t - at) > (lane || 30000) + 1500) {
      current = null;
      continue;
    }
    if (!current || t - current.end > 750) {
      current = { start: t, end: t, zeros: 0 };
      runs.push(current);
    }
    current.end = t;
    if (speed === 0) current.zeros++;
  }
  const options = runs.filter(
    (r) => r.zeros >= 2 && r.end - r.start >= 500 && r.end - r.start <= 15000
  );
  return options.length === 1 ? options[0] : null;
}

function addPart(s, part, number, range, points) {
  const rows = points.filter(([ms]) => ms >= range[0] - AGE && ms <= range.at(-1) + AGE);
  if (!rows.length || rows.length > 160) return;
  s.telemetry ??= [];
  s.telemetry = s.telemetry.filter((x) => x.part !== part);
  s.telemetry.push({ part, number, range, samples: rows });
}
function useSamples(job, data) {
  const { s, number, part, at } = job,
    points = samplesFor(job, data);
  if (job.box) {
    const interval = stationary(points, at, s.stops?.[focus(s, part)]?.lane);
    if (!interval) return;
    const { start, end } = interval;
    addPart(s, part, number, [start - 2800, start, end, end + 2200], points);
    if (part === 3) addPart(s, 4, number, [end + 2200, end + 7800], points);
  } else {
    // p=.54 is the position change in the pass animation.
    const range = s.kind === 'pass' ? [at - 3240, at + 2760] : [at - 1500, at + 1500];
    addPart(s, part, number, range, points);
  }
}
export async function collectTelemetry(jobs, client, ctx, { signal, progress } = {}) {
  for (const [k, job] of jobs.entries()) {
    signal?.throwIfAborted();
    progress?.(job, k + 1, jobs.length);
    const data = await client.samples(ctx.event, job.number, job.from, job.to, { signal, progress });
    signal?.throwIfAborted();
    useSamples(job, data);
  }
}

function demo(s, p, part, u) {
  let v = 235 + 78 * Math.sin(Math.PI * 0.63 * u);
  if (isPit(s)) {
    const pose = serviceTiming(s, p).pose;
    v = [206 - 126 * u, 0, 196 + 74 * u, 0, 76 + 88 * u, 232 + 30 * u][part];
    if (part === 1 || part === 3) v = 78 * clamp(Math.max(1 - pose / 0.38, (pose - 0.68) / 0.32));
  } else if (s.kind === 'bend') v = 256 - 146 * Math.sin(Math.PI * u);
  else if (s.kind === 'chase') v = 210 + 43 * u;
  else if (s.kind === 'start') v = 202 * clamp((p - 0.46) / 0.54);
  else if (s.kind === 'finish') v = 302 + 3 * Math.min(p / 0.75, 1);
  const speed = Math.round(v);
  return {
    speed,
    gear: 1 + [61, 103, 137, 173, 210, 249, 292].filter((limit) => speed >= limit).length,
    mode: 'simulated',
  };
}

export function hudReading(s, p) {
  const { part, u, i } = scene(s, p);
  const base = { i, code: s.names[i], speed: null, gear: null, mode: 'missing', at: null };
  if (!s.imported && ['sample', 'scan'].includes(s.source) && !s.archive)
    return { ...base, ...demo(s, p, part, u) };
  if (!match(s)) return base;
  const segment = s.telemetry?.find((x) => x.part === part && x.number === s.archive.numbers[i]);
  if (!segment) return base;
  const [a, b, c, d] = segment.range;
  let target = lerp(a, b, u);
  if (d != null) {
    const { pose } = serviceTiming(s, p);
    target =
      pose < 0.38
        ? lerp(a, b, pose / 0.38)
        : pose < 0.68
          ? lerp(b, c, (pose - 0.38) / 0.3)
          : lerp(c, d, (pose - 0.68) / 0.32);
  }
  let pick = null,
    age = AGE + 1;
  for (const row of segment.samples) {
    const diff = Math.abs(row[0] - target);
    if (diff < age) {
      age = diff;
      pick = row;
    }
    if (row[0] >= target) break;
  }
  return pick
    ? { ...base, mode: 'measured', speed: pick[1], gear: pick[2], at: s.archive.origin + pick[0] }
    : base;
}

export function restoreTelemetry(s, row) {
  if (row.archive === undefined && row.telemetry === undefined) return;
  const check = (ok) => {
    if (!ok) throw Error('车载数据无效 / Invalid telemetry');
  };
  const a = row.archive;
  check(
    a &&
      valid(a.session, 1, 99999999) &&
      valid(a.year, 2023, 2500) &&
      Number.isSafeInteger(a.origin) &&
      new Date(a.origin).getUTCFullYear() === a.year &&
      [a.numbers, a.codes].every((x) => Array.isArray(x) && x.length === 2 && x[0] !== x[1]) &&
      a.numbers.every((n) => valid(n, 1, 999))
  );
  s.archive = {
    session: a.session,
    year: a.year,
    origin: a.origin,
    numbers: a.numbers.slice(),
    codes: a.codes.slice(),
  };
  check(match(s));
  if (a.venue !== undefined) {
    check(typeof a.venue === 'string' && a.venue.length <= 80 && !/[<>\u0000-\u001f]/.test(a.venue));
    s.archive.venue = a.venue;
  }
  if (a.follow !== undefined) {
    const t = s.trace;
    check(
      t.group === 'pit' &&
        Array.isArray(a.follow) &&
        a.follow.length === 3 &&
        a.follow[0] === t.post + 1 &&
        [1, 2].every((i) => valid(a.follow[i], t.proof.at(-1)[i] + 1, 86400000))
    );
    s.archive.follow = a.follow.slice();
  }
  if (row.telemetry === undefined) return;
  check(Array.isArray(row.telemetry) && row.telemetry.length <= parts(s));
  const seen = new Set();
  s.telemetry = row.telemetry.map((seg) => {
    check(seg && valid(seg.part, 0, parts(s) - 1) && !seen.has(seg.part));
    const { part, range, samples, number } = seg;
    seen.add(part);
    const i = focus(s, part),
      pit = isPit(s),
      box = pit && (part === 1 || part === 3);
    check(
      number === a.numbers[i] &&
        Array.isArray(range) &&
        range.length === (box ? 4 : 2) &&
        range.every((t, k) => valid(t, 0, 86400000) && (!k || t > range[k - 1])) &&
        range.at(-1) - range[0] <= 20000
    );
    const t = s.trace;
    if (s.kind === 'pass') {
      const lap = t.turnLaps?.[part] ?? s.lap;
      const j = lap - t.from;
      const center = range[0] + 3240;
      check(
        range[1] === center + 2760 &&
          center > Math.max(...t.proof[j - 1].slice(1, 3)) &&
          center <= Math.max(...t.proof[j].slice(1, 3))
      );
      if (t.code === 'sector') check(center === t.signals[part]);
    } else if (pit) {
      const lap = [t.from, s.lap, t.rawLap, t.lateLap, t.lateLap, t.post][part];
      const center =
        part === 0 && t.baseTime ? t.baseTime[i] : t.proof.find((row) => row[0] === lap)?.[i + 1];
      if (box || part === 4) check(range.every((ms) => Math.abs(ms - center) < 60000));
      else check(range[0] === center - 1500 && range[1] === center + 1500);
    } else check(range[0] === t.proof[part][i + 1] - 1500 && range[1] === t.proof[part][i + 1] + 1500);
    check(Array.isArray(samples) && samples.length && samples.length <= 160);
    const copy = samples.map((x, k) => {
      check(
        Array.isArray(x) &&
          x.length === 3 &&
          valid(x[0], range[0] - AGE, range.at(-1) + AGE) &&
          (!k || x[0] > samples[k - 1][0]) &&
          (x[1] === null || valid(x[1], 0, 450)) &&
          (x[2] === null || valid(x[2], 0, 8)) &&
          (x[1] != null || x[2] != null)
      );
      return x.slice();
    });
    return { part, number, range: range.slice(), samples: copy };
  });
}
