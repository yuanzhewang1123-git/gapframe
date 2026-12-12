import {
  fps,
  framesAt,
  clamp,
  isPit,
  makeScript,
  nameOf,
  strategic,
  sec,
  stamp,
  finishPlan,
  subtitleWindow,
} from './events.mjs';

const minimum = (s) =>
  s.kind === 'finish' ? Math.max(fps, Math.ceil((s.gap / 1000 + 0.4) * fps)) : fps;
const natural = (s) => s.frames;
const short = (s) => Math.max(minimum(s), fps * (isPit(s) ? 6 : 4));

// Bounded proportional allocation. Each duration is an integer frame. Shots at
// their lower/upper bound drop out before the remaining time is redistributed.
export function retime(shots, target, min = minimum, max = () => 30 * fps) {
  if (!shots.length || !Number.isInteger(target) || target > 180 * fps)
    throw Error('请检查总时长。 / Check duration.');
  const sum = (fn) => shots.reduce((n, s) => n + fn(s), 0);
  if (target < sum(min) || target > sum(max))
    throw Error('声音时长超出镜头可调整范围，请增减镜头。 / Add or remove shots to fit this audio.');
  const assign = (scale) => shots.map((s) => clamp(s.frames * scale, min(s), max(s)));
  let lo = 0,
    hi = 31;
  for (let k = 0; k < 52; k++) {
    const mid = (lo + hi) / 2;
    if (assign(mid).reduce((a, b) => a + b, 0) <= target) lo = mid;
    else hi = mid;
  }
  const real = assign(lo),
    whole = real.map(Math.floor);
  let spare = target - whole.reduce((a, b) => a + b, 0);
  for (const i of shots
    .map((_, i) => i)
    .sort((a, b) => real[b] - whole[b] - (real[a] - whole[a]) || a - b)) {
    if (spare <= 0) break;
    if (whole[i] < max(shots[i])) {
      whole[i]++;
      spare--;
    }
  }
  if (spare !== 0) throw Error('Timing allocation failed');
  return shots.map((s, i) => ({ ...s, frames: whole[i] }));
}
function weight(s) {
  // Prefer a close finish, explicit passes, narrow swaps and distinct stories.
  if (s.kind === 'finish') return 155 + 20 * (1 - clamp(s.gap / 1000));
  if (s.kind === 'pass') return 112 + 22 * (1 - clamp(s.deficit / 2500));
  const after = strategic(s).after;
  return 95 + 24 * (1 - clamp(Math.abs(after) / 2500)) + (s.lossKnown ? 6 : 0);
}
export function shortlist(candidates, { seconds = 180, driver = '', onlyConfirmed = false } = {}) {
  const pool = candidates.filter(
    (s) =>
      s.kind !== 'review' && (!driver || s.names.includes(driver)) && (!onlyConfirmed || s.confirmed)
  );
  let remaining = seconds * fps;
  const used = new Set(),
    pairs = new Set(),
    kept = new Set();
  while (kept.size < 24) {
    let best = null,
      score = -Infinity;
    for (const s of pool) {
      if (kept.has(s) || short(s) > remaining) continue;
      const pair = [...s.names].sort().join('/');
      const n = weight(s) + (used.has(s.kind) ? 0 : 55) + (pairs.has(pair) ? 0 : 9);
      if (n > score) {
        score = n;
        best = s;
      }
    }
    if (!best) break;
    used.add(best.kind);
    pairs.add([...best.names].sort().join('/'));
    kept.add(best);
    remaining -= short(best);
  }
  return pool.filter((s) => kept.has(s)).sort((a, b) => a.lap - b.lap);
}
export function makeReel(shots, seconds = 180) {
  const chosen = shots.filter((s) => s.kind !== 'review').sort((a, b) => a.lap - b.lap);
  if (chosen.length === 0) return [];
  if (chosen.length > 24 || chosen.reduce((n, s) => n + short(s), 0) > fps * seconds)
    throw Error(
      '请少选几个片段，或调高时长上限。 / Reduce your selection or increase the duration limit.'
    );
  return retime(chosen, Math.min(framesAt(chosen), fps * seconds), short, natural);
}
export function cues(s, lang = 'zh') {
  const cn = lang === 'zh',
    a = nameOf(s, 0, lang),
    b = nameOf(s, 1, lang);
  const full = () => [{ ...subtitleWindow(s), text: s.caption || makeScript(s, lang) }];
  if (s.captionWindow || s.caption || (s.frames < fps * 4 && s.kind !== 'finish')) return full();
  let parts;
  if (isPit(s)) {
    const r = strategic(s),
      first = r.first ? b : a,
      second = r.first ? a : b,
      n = s.stint;
    const result = cn
      ? r.after
        ? a + (r.after > 0 ? '领先' : '仍落后') + sec(r.after) + ' 秒。'
        : '两车打平。'
      : r.after
        ? a + (r.after > 0 ? ' leads by ' : ' trails by ') + sec(r.after) + 's.'
        : 'They are level.';
    const cnGain = r.total >= 0 ? '追回了' : '又损失了';
    const enGain = r.total >= 0 ? ' gained ' : ' lost another ';
    parts = cn
      ? [
          [0, a + '原本落后' + b + ' ' + sec(s.deficit) + ' 秒。'],
          [0.2, first + '先停，' + second + '多跑了 ' + n + ' 圈。'],
          [0.45, '算上进站损失，' + a + cnGain + sec(r.total) + ' 秒。'],
          [0.77, '双方停完，' + result],
        ]
      : [
          [0, a + ' trailed ' + b + ' by ' + sec(s.deficit) + 's.'],
          [
            0.2,
            first + ' pitted first. ' + second + ' stayed out for ' + n + (n === 1 ? ' lap.' : ' laps.'),
          ],
          [0.45, a + enGain + sec(r.total) + 's across both stops.'],
          [0.77, 'After both stops, ' + result],
        ];
  } else if (s.kind === 'pass') {
    if (s.move === 'attempt') return full();
    const held = s.move === 'held',
      level = s.move === 'level';
    const before =
      s.source === 'scan'
        ? cn
          ? '上一圈过线，' + a + ' 落后 ' + b + ' ' + sec(s.deficit) + ' 秒。'
          : a + ' trailed ' + b + ' by ' + sec(s.deficit) + 's on the previous lap.'
        : cn
          ? '第 ' + s.lap + ' 圈，' + a + '紧跟在' + b + '身后。'
          : 'On lap ' + s.lap + ', ' + a + ' follows ' + b + '.';
    const after = cn
      ? held
        ? b + '守住了位置。'
        : level
          ? '两车仍然并排。'
          : a + '超过了' + b + '。'
      : held
        ? b + ' defends the position.'
        : level
          ? 'The cars are still level.'
          : a + ' passes ' + b + '.';
    parts = [
      [0, before],
      [0.56, after],
    ];
  } else if (s.kind === 'finish') {
    // Never reveal an auto-generated margin before the second front wing.
    const frame = Math.ceil(Math.max(...finishPlan(s).t) * fps - 1e-8);
    const result = Math.min(s.frames - 1, Math.max(frame, Math.round(0.52 * s.frames)));
    return [
      { start: 0, end: result, text: cn ? '最后看两台车的车头。' : 'Watch both noses at the line.' },
      { start: result, end: s.frames, text: makeScript(s, lang) },
    ];
  } else return full();
  const points = parts.map((p) => Math.round(p[0] * s.frames));
  points.push(s.frames);
  if (parts.some((_, i) => points[i + 1] - points[i] < fps)) return full();
  return parts.map(([, text], i) => ({ start: points[i], end: points[i + 1], text }));
}
export function subtitleAt(s, p, lang = 'zh') {
  const frame = Math.round((s.frames - 1) * p),
    item = cues(s, lang).find((c) => frame >= c.start && frame < c.end);
  if (!item) return { text: '', p: 0 };
  return { text: item.text, p: (frame - item.start) / Math.max(1, item.end - 1 - item.start) };
}
export function formatCaptions(shots, lang = 'zh') {
  let pos = 0;
  const out = [];
  for (const s of shots) {
    for (const c of cues(s, lang))
      out.push([out.length + 1, stamp(pos + c.start) + ' --> ' + stamp(pos + c.end), c.text].join('\n'));
    pos += s.frames;
  }
  return out.join('\n\n') + '\n';
}
export function sourceNotes(shots, lang = 'zh') {
  const cn = lang === 'zh';
  let pos = 0;
  const notes = shots.map((s, i) => {
    const h = i + 1 + '    ' + stamp(pos) + ' – ' + stamp(pos + s.frames) + '    ' + s.names.join(' / ');
    pos += s.frames;
    const meta = [s.source, s.imported ? 'local CSV' : '', s.numberSource].filter(Boolean).join(' · ');
    let info = [h, meta, makeScript(s, lang)];
    if (s.source === 'scan') {
      if (isPit(s)) {
        info.push(
          'L' +
            (s.lap - 1) +
            ' → L' +
            (s.lap + s.stint) +
            '  ' +
            (cn
              ? '按停站先后及换位推测。请核实换位原因。'
              : 'Pit-window pattern inferred from crossings. Verify the cause.')
        );
        info.push(
          s.lossKnown === false
            ? cn
              ? '未提供完整停站损失，显示净变化。'
              : 'Net change only. Missing pit losses.'
            : 'Pace ' + (s.gain / 1000).toFixed(3) + ' s    Pit ' + (s.pitAdv / 1000).toFixed(3) + ' s'
        );
      } else if (s.kind === 'pass')
        info.push(
          cn
            ? '有超车记录，路线、方向与机位为示意。'
            : 'Pass marked in the input. Side, line and location are illustrative.'
        );
      else
        info.push(
          'L' +
            s.lap +
            '   ' +
            (cn
              ? '末圈前两车过线差，未计赛后处罚。'
              : 'Final crossing difference only, before any post-race decisions.')
        );
    }
    if (s.numberSource === 'illustrative' || s.unmatched)
      info.push(cn ? '含示例参数，发布前请核实。' : 'Includes example settings. Check before use.');
    if (s.captionDirty)
      info.push(
        cn ? '参数改动后保留了原稿，请复核字幕。' : 'Parameters changed. Check the original caption.'
      );
    return info.join('\n');
  });
  return (
    notes.join('\n\n') +
    '\n\n' +
    (cn
      ? '内置比赛为模拟数据。动画路线、涂装与车距为示意。'
      : 'Demo events are fictional. Paths, liveries and visible separation are illustrative.') +
    '\n'
  );
}
