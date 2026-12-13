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
  sourceTag,
} from './events.mjs';

import { clockNote, clockText, stopsFor } from './service.mjs';
import { findingLine, findingNotes } from './findings.mjs';

const minimum = (s) =>
  s.kind === 'finish' ? Math.max(fps, Math.ceil((s.gap / 1000 + 0.4) * fps)) : fps;
const natural = (s) => s.frames;
// Apply the pace exactly once when creating an animation. Recorded sound,
// race clocks, authored timelines and already-saved projects keep their time.
export function paceShot(s, pace = 'steady') {
  const stretch = pace === 'original' ? 1 : pace === 'explain' ? 1.5 : 1.25;
  return { ...s, frames: clamp(Math.round(s.frames * stretch), minimum(s), 30 * fps) };
}
const short = (s) =>
  Math.max(
    minimum(s),
    fps * (isPit(s) ? 6 : s.trace?.group === 'exchange' ? Math.max(6, 3 * s.trace.turns) : 4)
  );
const signature = (s) => {
  if (s.trace?.group === 'pit') return s.kind + ':' + Math.sign(strategic(s).after);
  return s.trace?.group || s.kind;
};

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
  // Historical packages separate opposite outcomes. The classic short
  // fixture keeps its original fixed cut for existing links.
  if (s.trace) {
    if (isPit(s))
      return (
        128 +
        (s.stint === 1 ? 12 : 0) +
        (s.trace.code === 'exit' ? 6 : 0) -
        (s.trace.spread > 1 ? 24 : 0) -
        (s.trace.slow ? 42 : 0) -
        (s.trace.yellow ? 17 : 0) +
        8 * (1 - clamp(Math.abs(strategic(s).after) / 5000))
      );
    if (s.trace.group === 'exchange') return 122;
    if (s.trace.group === 'duel') return 79 + Math.min(12, s.trace.to - s.trace.from);
    if (s.kind === 'finish') return 92;
    return (s.confirmed ? 122 : 108) + (s.trace.held || 0) * 3 - (s.trace.yellow ? 18 : 0);
  }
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
      const n = weight(s) + (used.has(signature(s)) ? 0 : 55) + (pairs.has(pair) ? 0 : 9);
      if (n > score) {
        score = n;
        best = s;
      }
    }
    if (!best) break;
    used.add(signature(best));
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
  if (s.captionWindow || s.caption) return full();
  if (s.trace?.group === 'exchange') {
    const n = s.trace.turns;
    return Array.from({ length: n }, (_, i) => {
      const car = s.names[i % 2],
        lap = s.trace.turnLaps?.[i] ?? s.lap;
      const text = cn
        ? '第 ' + lap + ' 圈，' + car + (i ? ' 重新排到前面。' : ' 率先反超。')
        : 'Lap ' + lap + '. ' + car + (i ? ' takes the place back.' : ' moves ahead.');
      return { start: Math.ceil((i * s.frames) / n), end: Math.ceil(((i + 1) * s.frames) / n), text };
    });
  }
  if (s.frames < fps * 4 && s.kind !== 'finish' && !isPit(s)) return full();
  let parts;
  if (s.trace?.group === 'duel') {
    const n = s.trace.to - s.trace.from + 1,
      closest = sec(s.trace.closest);
    const breakAt = Math.round(s.frames * 0.61);
    return [
      {
        start: 0,
        end: breakAt,
        text: cn
          ? a + ' 连续 ' + n + ' 圈紧跟 ' + b + '，差距都在一秒以内。'
          : a + ' stays within a second of ' + b + ' for ' + n + ' laps.',
      },
      {
        start: breakAt,
        end: s.frames,
        text: cn
          ? '这段时间，两车最近只差 ' + closest + ' 秒。'
          : 'Closest gap in this battle, ' + closest + 's.',
      },
    ];
  }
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
    parts = cn
      ? [
          [0, a + '原本落后' + b + ' ' + sec(s.deficit) + ' 秒。'],
          [0.2, first + '先停，' + second + '多跑了 ' + n + ' 圈。'],
          [0.45, second + ' 尚未完成停站，差距是暂时的。'],
          [0.88, '双方停完，' + result],
        ]
      : [
          [0, a + ' trailed ' + b + ' by ' + sec(s.deficit) + 's.'],
          [
            0.2,
            first +
              ' pitted first. ' +
              second +
              ' stayed out for ' +
              n +
              (n === 1 ? ' lap.' : ' laps.'),
          ],
          [0.45, second + ' is yet to complete the stop. The gap is temporary.'],
          [0.88, 'After both stops, ' + (r.after ? result : 'they are level.')],
        ];
    const stop = stopsFor(s)[r.first],
      box = stop.box == null ? '' : clockText(stop.box, 'box', stop.source);
    if (box && stop.lane != null && s.frames >= fps * 9) {
      parts[1] = [
        0.18,
        cn
          ? first + ' 先停，停车 ' + box + ' 秒，过站共 ' + clockText(stop.lane) + ' 秒。'
          : first + ' stops first. ' + box + 's stationary, ' + clockText(stop.lane) + 's in the lane.',
      ];
      parts[2] = [
        0.47,
        cn
          ? second + ' 多跑 ' + n + ' 圈，两车停完再比较。'
          : second +
            ' stays out for ' +
            n +
            (n === 1 ? ' lap.' : ' laps.') +
            ' Compare after both stops.',
      ];
    }
    if (s.trace?.group === 'pit' && s.trace.post > s.trace.lateLap)
      parts[3] = [
        0.88,
        cn
          ? '第 ' + s.trace.to + ' 圈末，' + result
          : 'At the end of lap ' + s.trace.to + ', ' + (r.after ? result : 'they are level.'),
      ];
    const reveal = Math.ceil(0.88 * (s.frames - 1));
    if (s.frames < 9 * fps) {
      const margin = (r.after < 0 ? '−' : r.after > 0 ? '+' : '') + sec(r.after) + ' s';
      const when = s.trace?.post ? 'L' + s.trace.post + '  ' : '';
      parts[3] = [0.88, when + a + '  ' + margin];
      if (s.frames < fps * 5) parts = [parts[1], parts[3]];
      parts[0][0] = 0;
    }
    // The second car is already in its box at 58% of the shot. Never keep
    // an interim "stays out" cue over that service or the rejoin.
    if (s.trace?.group === 'pit' && s.frames >= 6 * fps) {
      const visit = (i, name) => {
        const v = stopsFor(s)[i];
        const box = v.box == null ? '' : clockText(v.box, 'box', v.source);
        const lane = v.lane == null ? '' : clockText(v.lane);
        const when = i === r.first ? (cn ? '先停' : 'pits first') : cn ? '随后进站' : 'pits next';
        const clocks = [
          box && (cn ? '停车 ' + box + ' 秒' : box + 's stationary'),
          lane && (cn ? '过站共 ' + lane + ' 秒' : lane + 's in the lane'),
        ].filter(Boolean);
        if (!clocks.length) return name + ' ' + when + (cn ? '。' : '.');
        return (
          name + ' ' + when + (cn ? '，' : '. ') + clocks.join(cn ? '，' : ', ') + (cn ? '。' : '.')
        );
      };
      parts = [
        parts[0],
        [0.14, visit(r.first, first)],
        [
          0.39,
          cn
            ? second + ' 多跑 ' + n + ' 圈，差距暂时不作数。'
            : second + ' stays out ' + n + (n === 1 ? ' lap.' : ' laps.') + ' The gap is temporary.',
        ],
        [0.58, visit(r.second, second)],
        parts.at(-1),
      ];
    }
    return parts.map(([start, text], i) => ({
      start: i === parts.length - 1 ? reveal : Math.round(start * s.frames),
      end:
        i === parts.length - 1
          ? s.frames
          : i === parts.length - 2
            ? reveal
            : Math.round(parts[i + 1][0] * s.frames),
      text,
    }));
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
    const after =
      s.trace?.group === 'pass' && !s.confirmed
        ? cn
          ? a + ' 已排在 ' + b + ' 前面。'
          : a + ' is ahead of ' + b + '.'
        : cn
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
    for (const [index, c] of cues(s, lang).entries())
      out.push(
        [
          out.length + 1,
          stamp(pos + c.start) + ' --> ' + stamp(pos + c.end),
          (index === 0 ? sourceTag(s, lang) : '') + c.text,
        ].join('\n')
      );
    pos += s.frames;
  }
  return out.join('\n\n') + '\n';
}
export function sourceNotes(shots, lang = 'zh') {
  const cn = lang === 'zh';
  let pos = 0;
  const notes = shots.map((s, i) => {
    const h =
      i + 1 + '    ' + stamp(pos) + ' – ' + stamp(pos + s.frames) + '    ' + s.names.join(' / ');
    pos += s.frames;
    const meta = [
      s.source,
      s.archive
        ? 'OpenF1 · ' +
          s.archive.year +
          ' ' +
          (s.archive.venue || '') +
          ' · session ' +
          s.archive.session
        : s.imported
          ? 'local import'
          : '',
      s.numberSource,
    ]
      .filter(Boolean)
      .join(' · ');
    let info = [h, meta, makeScript(s, lang)];
    if (s.archive)
      info.push(
        cn
          ? '使用 OpenF1 历史计时重建。遥测按镜头时间窗取最近样本，容差 0.45 秒，缺测留空。换位信号不证明超车原因。'
          : 'OpenF1 historical timing reconstruction. Telemetry uses nearest samples within 0.45s in each scene window. Gaps are left blank. Swap signals do not establish a cause.',
        'https://openf1.org/docs/'
      );
    if (s.trace && s.source === 'scan') info.push(findingNotes(s, lang));
    else if (s.source === 'scan') {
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
    if (isPit(s) && !s.trace) info.push(clockNote(s, lang));
    if (s.numberSource === 'illustrative' || s.unmatched)
      info.push(cn ? '含示例参数，发布前请核实。' : 'Includes example settings. Check before use.');
    if (s.captionDirty)
      info.push(
        cn ? '参数改动后保留了原稿，请复核字幕。' : 'Parameters changed. Check the original caption.'
      );
    return info.join('\n');
  });
  const fromFile = shots.length && shots.every((s) => s.imported);
  const origin = shots.some((s) => s.archive)
    ? cn
      ? '计时来源见各镜头。模拟赛数据为虚构。'
      : 'See each shot for timing sources. Demo events are fictional.'
    : fromFile
      ? cn
        ? '分镜基于本地导入的数据，请核对原始记录及后续编辑。'
        : 'Shots are based on a local import. Verify the source records and any edits.'
      : cn
        ? '内置比赛为模拟数据。'
        : 'Demo events are fictional.';
  const visuals = cn
    ? '动画路线、涂装与车距为示意。'
    : ' Paths, liveries and visible separation are illustrative.';
  return notes.join('\n\n') + '\n\n' + origin + visuals + '\n';
}
