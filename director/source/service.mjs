import { preset, strategic, clamp, sec } from './events.mjs';

// The stationary interval is INSIDE the lane interval. A race clock measures
// only the net swing. Subtract the lane difference once to isolate the rest,
// without claiming that tyres alone caused it.
export function pairedExample(success = true) {
  const t = success ? 2300 : 3300;
  return preset('under', {
    lap: 18,
    deficit: 1200,
    gain: 1800,
    pitAdv: 2300 - t,
    stint: 1,
    stops: [t, 2300].map((box) => ({
      box,
      lane: 22000 + box,
      before: 'MEDIUM',
      after: 'HARD',
      source: 'sample',
    })),
  });
}
export function stopsFor(s) {
  if (s.stops) return s.stops;
  if (s.source === 'sample' && s.pitAdv === 0) return pairedExample().stops;
  return [0, 1].map(() => ({ lane: null, box: null, before: '', after: '', source: '' }));
}
export function clockText(ms, type = 'lane', source = '') {
  if (ms == null) return '—';
  return (ms / 1000).toFixed(
    type === 'lane' || ms % 10 ? 3 : source === 'OpenF1' && ms % 100 === 0 ? 1 : 2
  );
}
export function clockSplit(s) {
  const stops = stopsFor(s);
  const subtract = (k) => (stops.some((v) => v[k] == null) ? null : stops[1][k] - stops[0][k]);
  const lane = subtract('lane'),
    box = subtract('box');
  return {
    lane,
    box,
    transit: lane == null || box == null ? null : lane - box,
    rest: lane == null ? null : strategic(s).total - lane,
  };
}
// Keep timing-package imports and saved projects on the same source alphabet.
export const validStopSource = (value) =>
  typeof value === 'string' && /^[\p{L}\p{N} ._\/-]{0,32}$/u.test(value);
export function restoreStops(raw) {
  const valid = (x) => x === null || (Number.isSafeInteger(x) && x > 0 && x <= 1800000);
  const check = (v) => {
    if (!v) throw Error('停车计时无效 / Invalid stop clocks');
  };
  check(Array.isArray(raw) && raw.length === 2);
  return raw.map((r) => {
    check(r && valid(r.lane) && valid(r.box));
    check(r.lane == null || r.box == null || r.box <= r.lane);
    check(validStopSource(r.source));
    for (const k of ['before', 'after'])
      check(typeof r[k] === 'string' && /^[A-Z0-9]{0,16}$/.test(r[k]));
    return { box: r.box, lane: r.lane, before: r.before, after: r.after, source: r.source };
  });
}
export function editStop(s, index, field, value) {
  if (
    ![0, 1].includes(index) ||
    !['lane', 'box'].includes(field) ||
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > 1800000
  )
    throw Error('Invalid stop');
  const next = stopsFor(s).map((r) => ({ ...r, source: 'manual' }));
  const old = next[index],
    prior = clockSplit(s);
  if (field === 'box' && old.lane != null && old.box != null) old.lane += value - old.box;
  old[field] = value;
  const checked = restoreStops(next);
  const delta = next.some((r) => r.lane == null) ? null : next[1].lane - next[0].lane;
  const preserveObserved = s.source === 'scan' && Number.isSafeInteger(s.observed);
  if (delta == null && preserveObserved) {
    // Pit loss is measured against the racing line. Keep the observed
    // swing as a single value until a pair of lane clocks is complete.
    const total = strategic(s).total;
    s.lossKnown = false;
    s.gain = total;
    s.pitAdv = 0;
  }
  if (delta != null) {
    // Completing a missing pair of clocks explains the recorded total.
    // Only later changes to that pair should shift the measured outcome.
    const rest =
      prior.rest ?? (preserveObserved || s.lossKnown === false ? strategic(s).total - delta : s.gain);
    if (Math.abs(delta) > 160000 || rest < -160000 || rest > 180000)
      throw Error('计时超出范围 / Check timing range');
    s.pitAdv = delta;
    s.gain = rest;
    s.lossKnown = true;
  }
  s.stops = checked;
  s.source = 'edit';
  s.numberSource = 'manual';
  s.confirmed = false;
  delete s.trace;
  delete s.telemetry;
  delete s.archive;
  delete s.observed;
  delete s.rawFirst;
}
// A common replay speed lets the two clocks tick together. Very short or
// extended work is compressed to keep the approach and launch in the shot.
// An absent measurement only drives the illustrative wheel motion.
export function serviceWindow(s, second) {
  const car = second ? strategic(s).second : strategic(s).first;
  const box = stopsFor(s)[car].box;
  const start = second ? 0.58 : 0.14,
    end = second ? 0.77 : 0.39;
  const parked = second ? 0.643 : 0.235;
  const duration = 0.066 * clamp((box ?? 2300) / 2300, 0.72, 1.5);
  return { car, box, start, end, parked, release: parked + duration };
}
export function serviceTiming(s, p) {
  const { car, box, start, end, parked, release } = serviceWindow(s, p >= 0.58);
  const t = clamp((p - parked) / (release - parked));
  const pose =
    p < parked
      ? 0.38 * clamp((p - start) / (parked - start))
      : p >= release
        ? 0.68 + 0.32 * clamp((p - release) / (end - release))
        : 0.38 + 0.3 * t;
  return { car, t, pose, boxNow: box == null ? null : Math.round(box * t) };
}
// Always use the first car as the reference, even when the other car was
// quicker in the lane. A quick stop can be offset by slower entry or exit.
export function clockComparison(s, lang = 'zh') {
  const { lane, box, transit } = clockSplit(s);
  if (box == null && lane == null) return '';
  const a = s.names[0];
  const cn = lang === 'zh';
  if (box === 0 && transit === 0)
    return cn ? '两车停车和通行用时均相同' : 'Both cars matched on service and transit time';
  const delta = (n, zh, en) => {
    if (n === 0) return cn ? zh + '用时相同' : 'matched ' + s.names[1] + ' ' + en;
    const time = sec(n) + ' s';
    return cn ? zh + (n > 0 ? '快 ' : '慢 ') + time : (n > 0 ? 'gained ' : 'lost ') + time + ' ' + en;
  };
  const service = box == null ? '' : delta(box, '停车', 'during service');
  const lead = (n) => (cn && n === 0 ? a + ' 和 ' + s.names[1] + ' ' : a + ' ');
  if (lane == null) return lead(box) + service;
  const total = lead(lane) + delta(lane, '过站', 'in the pit lane');
  if (transit == null) return total;
  const travel = delta(transit, '通行', 'in transit');
  return total + (cn ? '（' + service + '，' + travel + '）' : ' (' + service + ', ' + travel + ')');
}
export function clockNote(s, lang) {
  const cn = lang === 'zh',
    stops = stopsFor(s);
  if (stops.every((r) => r.box == null && r.lane == null))
    return cn ? '无独立停车或过站计时。' : 'Separate service and lane clocks unavailable.';
  const a = clockSplit(s);
  const lines = [
    cn ? '过站总时间已包含静止作业，不能再加一次。' : 'Pit-lane time includes stationary service.',
  ];
  for (const [i, r] of stops.entries()) {
    const label =
      r.source === 'sample'
        ? cn
          ? '模拟'
          : 'sample'
        : r.source === 'manual'
          ? cn
            ? '自填'
            : 'manual'
          : r.source;
    const value = (k) => (r[k] == null ? '—' : clockText(r[k], k, r.source) + ' s');
    lines.push(
      [
        s.names[i],
        r.before && r.after ? r.before + ' → ' + r.after : '',
        (cn ? '停车作业 ' : 'stationary ') + value('box'),
        (cn ? '过站总计 ' : 'pit lane ') + value('lane'),
        label,
      ]
        .filter(Boolean)
        .join(' · ')
    );
  }
  const comparison = clockComparison(s, lang);
  if (comparison) lines.push(comparison);
  if (a.lane != null)
    lines.push(
      (cn
        ? '以首车为参照，过站净差与其余时段变化分别为 '
        : 'For car A, lane advantage and remaining swing are ') +
        [a.lane, a.rest].map((d) => (d === 0 ? '' : d > 0 ? '+' : '−') + sec(d) + ' s').join(' / ')
    );
  return lines.join('\n');
}

// An explicit demo layer for the legacy fictional CSV, which only supplies
// pit loss. Never substitute these clocks when a user imports a file.
export function demoStopClocks(s) {
  if (
    s.imported !== false ||
    s.source !== 'scan' ||
    s.trace ||
    s.stops ||
    !['under', 'over'].includes(s.kind)
  )
    return s;
  if (s.pitAdv === 350 && s.names[0] === 'RAE' && s.names[1] === 'KAI') {
    const stops = pairedExample().stops;
    stops[0].lane = 24100;
    stops[1].box = 2650;
    stops[1].lane = 24450;
    return { ...s, stops };
  }
  if (s.pitAdv !== 0) return s;
  return { ...s, stops: pairedExample().stops };
}
