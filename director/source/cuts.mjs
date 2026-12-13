// Source clocks are integer milliseconds relative to the lights going out.
// The assembled programme has a separate, gapless, integer frame clock.
import { fps, clamp, stamp, isPit, strategic, sourceTag } from './events.mjs';
import { cues, paceShot } from './director.mjs';
import { swapTime } from './telemetry.mjs';
const valid = Number.isSafeInteger;
const maxTime = 86400000;
const frameMs = 1000 / fps;

export function readClock(text) {
  const m = /^([+-]?)(?:(?:(\d{1,2}):)?([0-5]?\d):)?(\d{1,5})(?:[.,](\d{1,3}))?$/.exec(
    String(text).trim()
  );
  if (!m || (m[3] != null && +m[4] >= 60)) return null;
  const n = ((+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + +m[4]) * 1000 + +(m[5] || '').padEnd(3, '0');
  return n <= maxTime ? (m[1] === '-' ? -n : n) : null;
}
export function clockText(ms, compact = false) {
  const n = Math.abs(Math.round(ms)),
    pad = (n, len = 2) => String(n).padStart(len, '0');
  const hours = Math.floor(n / 3600000);
  return (
    (ms < 0 ? '-' : '') +
    (compact && !hours ? '' : pad(hours) + ':') +
    pad(Math.floor(n / 60000) % 60) +
    ':' +
    pad(Math.floor(n / 1000) % 60) +
    (compact ? '' : '.' + pad(n % 1000, 3))
  );
}

// Each optional edit point starts a new continuous section. Never interpolate
// over a removed commercial or time-stretch any original audio.
export function videoAt(at, sync = {}) {
  let delta = sync.offset ?? 0,
    prev = -1;
  for (const anchor of sync.anchors || []) {
    if (!valid(anchor.race) || anchor.race <= prev || !valid(anchor.video) || anchor.video < 0)
      throw Error('Invalid sync markers');
    if (anchor.race <= at) delta = anchor.video - anchor.race;
    prev = anchor.race;
  }
  if (!valid(at) || !valid(delta)) throw Error('Invalid source time');
  return at + delta;
}

// Timing signals locate the race clock. They cannot tell which camera was on air.
export function cuePoints(s, field) {
  const t = s.trace;
  if (!t || s.kind === 'review') return [];
  const point = (kind, lap, i, at) => ({ kind, lap, driver: s.names[i], at });
  const line = (lap) => t.proof.find((row) => row[0] === lap);
  const verdict = (lap, kind) => {
    const row = line(lap);
    if (!row) return [];
    const i = Number(row[2] > row[1]);
    return [point(kind, lap, i, row[1 + i])];
  };
  if (isPit(s)) {
    const { first, second } = strategic(s);
    const pit = (lap, i, part) => {
      const row = field.rows.find((r) => r.lap === lap && r.car === s.names[i]);
      const box = s.telemetry?.find((seg) => seg.part === part && seg.range.length === 4);
      if (box) return point('box', lap, i, box.range[1]);
      if (row?.atIn) return point('entry', lap, i, row.atIn);
      return point('pitline', lap, i, line(lap)?.[1 + i]);
    };
    return [pit(s.lap, first, 1), pit(t.lateLap, second, 3), ...verdict(t.post, 'settled')].filter(
      (p) => valid(p.at)
    );
  }
  if (t.group === 'duel') {
    const best = t.proof.reduce((a, b) => (Math.abs(a[1] - a[2]) <= Math.abs(b[1] - b[2]) ? a : b));
    return [point('close', best[0], 0, best[1])];
  }
  if (t.group === 'finish') return verdict(s.lap, 'finish');
  if (s.kind !== 'pass') return [];
  const points = [];
  for (let k = 0; k < (t.group === 'exchange' ? t.turns : 1); k++) {
    const lap = t.turnLaps?.[k] ?? s.lap;
    const at = swapTime(s, k, field.exchanges);
    if (valid(at)) points.push(point('swap', lap, k % 2, at));
    else if (line(lap)) points.push(point('line', lap, k % 2, line(lap)[1 + (k % 2)]));
  }
  return points;
}
export function pointName(p, lang) {
  const labels = {
    swap: ['换位信号', 'Swap signal'],
    line: ['换位圈过线', 'Lap crossing'],
    close: ['最接近的过线', 'Closest crossing'],
    pitline: ['进站圈过线', 'Pit lap crossing'],
    entry: ['进入维修区', 'Pit entry'],
    box: ['停车附近', 'Stationary samples'],
    settled: ['两车停完', 'After both stops'],
    finish: ['冲线', 'Finish'],
  };
  return 'L' + p.lap + ' · ' + p.driver + ' · ' + labels[p.kind][lang === 'zh' ? 0 : 1];
}

export function windowsFor(points, sync, duration, opt = {}, trims = []) {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const slices = [];
  for (const [i, p] of points.entries()) {
    const trim = trims[i] || {};
    if (trim.off) continue;
    const marker = videoAt(p.at, sync) + (trim.delta ?? 0);
    // A clip ending before an action cannot stand in for it.
    if (!valid(marker) || marker < 0 || marker >= duration) continue;
    const before = trim.before ?? opt.before ?? 6,
      after = trim.after ?? opt.after ?? 5;
    if (![before, after].every((v) => Number.isFinite(v) && v >= 0 && v <= 60))
      throw Error('Invalid trim');
    const from = Math.max(0, marker - Math.round(1000 * before));
    const end = Math.min(duration, marker + Math.round(1000 * after));
    if (end - from < 500 || end <= marker) continue;
    slices.push({ marker, from, end, points: [{ ...p, index: i, marker }] });
  }
  // Merge adjacent replies on the same lap into one continuous source clip.
  const merged = [];
  for (const item of slices.sort((a, b) => a.from - b.from)) {
    const last = merged.at(-1);
    if (last && item.from <= last.end) {
      last.end = Math.max(last.end, item.end);
      last.points.push(...item.points);
    } else merged.push(item);
  }
  return merged.map(({ end, ...item }) => ({
    ...item,
    frames: Math.floor(((end - item.from) * fps) / 1000),
  }));
}

export function createCut(events, sync, duration, opt = {}) {
  const groups = events
    .map((event, i) => {
      const { shot, points, trims } = event;
      if (!shot?.trace || shot.kind === 'review') throw Error('待核实事件不可剪辑 / Review only');
      const slices = windowsFor(points, sync, duration, opt, trims);
      if (!slices.length) throw Error('所选事件超出录像范围 / Selected moment outside the recording');
      return { shot: paceShot(shot, opt.pace), slices, id: event.id ?? i };
    })
    .sort((a, b) => a.slices[0].marker - b.slices[0].marker);
  if (!groups.length || groups.length > 24) throw Error('请选择 1–24 段 / Choose 1–24 moments');
  const blocks = [];
  let frames = 0;
  for (const [index, { slices, shot, id }] of groups.entries()) {
    const push = (type, data) => {
      blocks.push({ ...data, type, shot, id, index, start: frames });
      frames += data.frames;
    };
    const animation = () => push('animation', { frames: shot.frames });
    const footage = (x) => push('footage', x);
    if (opt.placement === 'before') {
      animation();
      slices.forEach(footage);
    } else if (opt.placement === 'after') {
      slices.forEach(footage);
      animation();
    } else if (slices.length > 1) {
      slices.slice(0, -1).forEach(footage);
      animation();
      footage(slices.at(-1));
    } else {
      // Keep the entire move at native speed and leave a reaction shot after the explanation.
      const slice = slices[0];
      const split = Math.round((slice.points.at(-1).marker + 2000 - slice.from) / frameMs);
      if (split >= fps && slice.frames - split >= fps) {
        footage({ ...slice, frames: split });
        animation();
        footage({
          ...slice,
          from: slice.from + split * frameMs,
          frames: slice.frames - split,
          returning: true,
        });
      } else {
        footage(slice);
        animation();
      }
    }
  }
  if (frames > 180 * fps)
    throw Error(
      '成片超过 180 秒，请减少勾选或缩短原片 / Over 180 seconds. Trim the clips or select fewer.'
    );
  return { blocks, frames };
}

export function sourceLine(b, lang) {
  const s = b.shot,
    sample = !s.imported;
  const prefix = sample ? (lang === 'zh' ? '[模拟赛] ' : '[Simulated] ') : '';
  const pair = s.names.join(' / ');
  const who = b.returning
    ? lang === 'zh'
      ? '回到录像'
      : 'Back to footage'
    : b.points.map((p) => pointName(p, lang)).join('  ·  ');
  return prefix + pair + '   ' + who;
}
export function cutCaptions(plan, lang = 'zh') {
  const lines = [];
  const cue = (a, b, text) =>
    lines.push([lines.length + 1, stamp(a) + ' --> ' + stamp(b), text].join('\n'));
  for (const b of plan.blocks) {
    if (b.type === 'footage') cue(b.start, b.start + b.frames, sourceLine(b, lang));
    else
      for (const [i, c] of cues(b.shot, lang).entries()) {
        const tag =
          sourceTag(b.shot, lang) || (lang === 'zh' ? '[计时重建] ' : '[Timing reconstruction] ');
        cue(b.start + c.start, b.start + c.end, (i ? '' : tag) + c.text);
      }
  }
  return lines.join('\n\n') + '\n';
}
export function editList(plan) {
  return JSON.stringify(
    {
      format: 'gapframe-edit-list-1',
      fps,
      frames: plan.frames,
      blocks: plan.blocks.map((b) => ({
        type: b.type,
        outputFrame: b.start,
        frames: b.frames,
        sourceMs: b.from == null ? null : Math.round(b.from),
        endMs: b.from == null ? null : Math.round(b.from + b.frames * frameMs),
        kind: b.shot.trace.group,
        outcome: b.shot.trace.code,
        lap: b.shot.lap,
        drivers: b.shot.names,
        marks: b.points?.map((p) => ({ kind: p.kind, lap: p.lap, raceMs: p.at, videoMs: p.marker })),
      })),
    },
    null,
    2
  );
}
