// Online mode verifies the full archive. The offline case uses only verified comparisons.
import { detectField, parseField } from './field.mjs';
import { fps, preset, strategic } from './events.mjs';
import { anchorShot } from './telemetry.mjs';
import { clockSplit, clockText, serviceWindow } from './service.mjs';
import { pitBeat } from './broadcast.mjs';

export const japanRace = {
  year: 2025,
  session: 10006,
  lap: 20,
  pair: [
    ['PIA', 81],
    ['NOR', 4],
  ],
};
// OpenF1 session 10006, v2.3.1 verification record. Only the two line gaps
// and the two pit visits are known here. Never fabricate a lap trace or HUD.
export function offlineJapan() {
  const deficit = 2520, remaining = 1808;
  const stops = [[2100, 23037], [2300, 23222]].map(([box, lane]) => ({
    box, lane, source: 'OpenF1', before: '', after: '',
  }));
  const pitAdv = stops[1].lane - stops[0].lane;
  return preset('under', {
    frames: fps * 25, lap: japanRace.lap, names: japanRace.pair.map(([code]) => code),
    skins: ['mcl40', 'w17'], neutral: [false, true],
    colors: ['#ffa052', '#c9d8ff'], imported: true, source: 'scan',
    stops, deficit, pitAdv, gain: deficit - remaining - pitAdv,
    archive: { year: japanRace.year, session: japanRace.session, venue: 'SUZUKA', numbers: japanRace.pair.map(([, n]) => n) },
  });
}

function requireEvidence(ok) {
  if (!ok) throw Object.assign(Error('Insufficient evidence for this story'), { code: 'story' });
}
export function storyFor(ctx, target = japanRace) {
  const { event, race } = ctx;
  requireEvidence(
    event.year === target.year &&
      event.session_key === target.session &&
      race.session === event.session_key &&
      target.pair.every(([code, number]) =>
        race.drivers.some((d) => d.code === code && d.number === number)
      )
  );
  const shots = detectField(parseField(JSON.stringify(race)), { complete: true });
  const s = shots.find(
    (s) =>
      s.kind === 'under' &&
      s.trace.group === 'pit' &&
      s.lap === target.lap &&
      target.pair.every(([code], i) => s.names[i] === code)
  );
  requireEvidence(
    s &&
      s.trace.base === 'line' &&
      s.trace.from === s.lap - 1 &&
      s.trace.early === 0 &&
      s.trace.lateLap === s.lap + 1 &&
      s.trace.post === s.trace.lateLap + 1 &&
      !s.trace.yellow &&
      !s.trace.slow &&
      s.trace.code === 'behind' &&
      strategic(s).after < 0 &&
      strategic(s).initial < 0 &&
      s.stops?.every((r) => r.lane > 0)
  );
  const split = clockSplit(s);
  requireEvidence(split.box == null || split.box > 0);
  s.frames = fps * 25;
  s.imported = true;
  anchorShot(s, ctx);
  return s;
}

export function storyJump(s, index, focus) {
  if (index === 1) {
    const { parked, release } = serviceWindow(s, focus === 1);
    return Math.round(((s.frames - 1) * (parked + release)) / 2);
  }
  return Math.round((s.frames - 1) * (index === 2 ? 0.94 : 0.067));
}
export function storyAt(s, frame, focus = 0) {
  const f = Math.max(0, Math.min(s.frames - 1, Math.floor(frame))),
    p = f / (s.frames - 1);
  const b = pitBeat(s, p),
    phase = b.stage,
    sign = focus === 0 ? 1 : -1;
  const result = strategic(s),
    split = clockSplit(s);
  const gap =
    phase === 0 ? result.initial : phase === 2 ? b.provisional : phase === 5 ? result.after : null;
  const drivers = s.stops.map((stop, i) => ({
    ...stop,
    code: s.names[i],
    number: s.archive.numbers[i],
    lap: i ? s.lap + s.stint : s.lap,
    transit: stop.box == null ? null : stop.lane - stop.box,
  }));
  return {
    frame: f,
    p,
    phase,
    chapter: phase === 0 ? 0 : phase < 4 ? 1 : 2,
    index: focus,
    focus: drivers[focus],
    other: drivers[1 - focus],
    drivers,
    active: phase === 1 ? 0 : phase === 3 ? 1 : null,
    lap: phase === 0 ? s.lap - 1 : phase >= 4 ? (s.trace?.post ?? s.lap + s.stint + 1) : b.lap,
    temporary: phase === 2,
    gap: gap == null ? null : gap * sign,
    closing: result.total,
    initial: result.initial,
    after: result.after,
    boxEdge: split.box == null ? null : split.box * sign,
    laneEdge: split.lane * sign,
  };
}
export const seconds = (ms) => (ms == null ? '—' : (Math.abs(ms) / 1000).toFixed(3));
export const stopTime = (d) => clockText(d.box, 'box', d.source);
export function storyCues(s, lang) {
  const zh = lang === 'zh',
    x = storyAt(s, 0),
    [a, b] = x.drivers;
  const gap = seconds(x.initial),
    final = seconds(x.after),
    lane = seconds(x.laneEdge);
  const service = (d) =>
    d.box == null
      ? zh
        ? `第 ${d.lap} 圈，${d.code} 进站，缺少静止计时。`
        : `L${d.lap} · ${d.code} pits. Stationary time unavailable.`
      : zh
        ? `第 ${d.lap} 圈，${d.code} 静止换胎 ${stopTime(d)} 秒，过站共 ${seconds(d.lane)} 秒。`
        : `L${d.lap} · ${d.code} stops for ${stopTime(d)} s. Total pit lane time is ${seconds(d.lane)} s.`;
  const text = zh
    ? [
        `进站前，${a.code} 落后 ${gap} 秒。早停一圈，能反超吗？`,
        service(a),
        `两车进站不同步，此刻的差距只是暂时的。`,
        service(b),
        `过站总计已含换胎。${x.laneEdge === 0 ? '两车用时相同' : a.code + (x.laneEdge > 0 ? '快' : '慢') + '了 ' + lane + ' 秒'}。`,
        `第 ${b.lap + 1} 圈，${a.code} 仍落后 ${final} 秒。${b.code} 守住位置。`,
      ]
    : [
        `${a.code} trails by ${gap} s. Can stopping a lap earlier close the gap?`,
        service(a),
        'The stops are out of sync. This gap is temporary.',
        service(b),
        `The lane total includes service. ${x.laneEdge === 0 ? 'Equal times' : a.code + ' is ' + lane + ' s ' + (x.laneEdge > 0 ? 'quicker' : 'slower')}.`,
        `L${b.lap + 1} · ${a.code} is still ${final} s behind. ${b.code} holds the position.`,
      ];
  if (!s.trace) {
    text[2] = zh ? '两车进站不同步，等双方停完再比。' : 'Wait until both stops count before comparing gaps.';
    text[5] = zh
      ? `第 22 圈，PIA 追回 ${seconds(x.closing)} 秒，仍落后 NOR ${final} 秒。`
      : `L22 · PIA gained ${seconds(x.closing)} s but still trails NOR by ${final} s.`;
  }
  const cues = [];
  for (let f = 0; f < s.frames; f++) {
    const i = pitBeat(s, f / (s.frames - 1)).stage;
    if (!cues[i]) cues.push({ from: f, to: f + 1, text: text[i] });
    else cues[i].to = f + 1;
  }
  return cues;
}
