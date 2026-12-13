import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clockSplit, restoreStops, stopsFor } from './service.mjs';
import {
  preset,
  strategic,
  finishPlan,
  parseScript,
  scanRace,
  makeWeekend,
  readRace,
  makeScript,
  framesAt,
  locate,
  formatSrt,
  parseSrt,
} from './events.mjs';
test('same timing swing, different first stops, no assumed success', () => {
  for (const k of ['under', 'over']) {
    const s = preset(k, { deficit: 1200, gain: 1800, pitAdv: 0 }),
      r = strategic(s);
    assert.equal(r.after, 600);
    assert.equal(r.first, k === 'under' ? 0 : 1);
    assert.equal(strategic({ ...s, gain: 1200 }).after, 0);
    assert.equal(strategic({ ...s, gain: 1500, pitAdv: -500 }).after, -200);
    assert.equal(strategic({ ...s, gain: 800, pitAdv: 500 }).after, 100);
  }
});
test('finish timing uses the two noses and preserves the stated gap under slow motion', () => {
  for (let gap of [0, 1, 38, 50, 188, 376, 812, 1100, 5000])
    for (let winner of [0, 1]) {
      let p = finishPlan(preset('finish', { gap, winner }));
      assert(Math.abs(((p.t[1 - winner] - p.t[winner]) * 1000) / p.slow - gap) < 0.00001);
      assert(p.t[0] >= 0 && p.t[1] <= p.duration);
      assert(p.t[winner] <= p.t[1 - winner]);
    }
});
test('text angles are steerable and decimal input survives sentence splitting', () => {
  const s = parseScript('最后一个弯，红车紧追银车。红车在外侧完成超车。红车领先银车 0.038 秒冲线！');
  assert.deepEqual(
    s.map((x) => x.kind),
    ['bend', 'pass', 'finish']
  );
  assert.equal(s.at(-1).gap, 38);
  let first = parseScript('Silver wins by 0.18s at the line.')[0];
  assert.equal(first.skins[first.winner], 'w17');
  assert.equal(first.gap, 180);
  assert.equal(parseScript('第24圈，红车落后1.1秒，尝试 undercut，追回1.6秒。')[0].gain, 1600);
  assert.equal(parseScript('红车晚停一圈，尝试 Overcut。')[0].kind, 'over');
  assert.equal(parseScript('银车早停尝试 under cut。')[0].kind, 'under');
  assert.equal(parseScript('银车过线领先 38 毫秒。')[0].gap, 38);
  assert.equal(parseScript('最后，红车以零点几秒领先。')[0].numberSource, 'illustrative');
});
test('a complete synthetic event distinguishes strategy from on-track moves', () => {
  const rows = readRace(makeWeekend());
  assert.equal(rows.length, 520);
  const list = scanRace(rows);
  assert.deepEqual(list.map((x) => x.kind).sort(), ['finish', 'over', 'pass', 'review', 'under']);
  let u = list.find((s) => s.kind === 'under'),
    o = list.find((s) => s.kind === 'over');
  assert.equal(u.lap, 19);
  assert.equal(strategic(u).after, 600);
  assert.equal(o.lap, 32);
  assert.equal(strategic(o).after, 450);
  assert.equal(list.find((s) => s.kind === 'finish').gap, 38);
  assert.equal(list.find((s) => s.kind === 'review').confirmed, false);
});
test('unknown passes, incomplete results, neutralisations and isolated stops are not staged as overtakes', () => {
  const rows = readRace(makeWeekend());
  for (const r of rows) r.pass = '';
  assert(!scanRace(rows).some((s) => s.kind === 'pass'));
  assert(!scanRace(rows.filter((r) => r.lap !== 19)).some((s) => s.kind === 'under'));
  assert(
    !scanRace(rows.map((r) => (r.lap === 20 ? { ...r, flag: 'SC' } : r))).some((s) => s.kind === 'under')
  );
  assert(
    !scanRace(rows.map((r) => (r.lap === 20 ? { ...r, pit: false, loss: null } : r))).some(
      (s) => s.kind === 'under'
    )
  );
  assert(
    !scanRace(rows.filter((r) => !(r.lap === 52 && r.car === 'SOL'))).some((s) => s.kind === 'finish')
  );
});
test('source validation rejects duplicates, mixed sessions, bad times and ambiguous pit flags', () => {
  const sample = makeWeekend().trim().split('\n');
  assert.throws(() => readRace(sample.concat(sample[1]).join('\n')));
  for (const [f, v] of [
    [0, '!'],
    [1, ''],
    [2, '=1+1'],
    [3, '1.00244'],
    [4, 'maybe'],
    [5, '-300'],
    [6, 'X'],
  ]) {
    const row = sample[1].split(',');
    row[f] = v;
    assert.throws(() => readRace([sample[0], row.join(','), ...sample.slice(2)].join('\n')));
  }
});
test('SRT output, inputs, and playback share frame boundaries', () => {
  let clips = ['pass', 'finish', 'under', 'over'].map((k) => preset(k));
  let srt = formatSrt(clips, 'zh');
  let next = parseSrt(srt);
  assert.equal(next.length, 4);
  assert.deepEqual(
    next.map((x) => x.frames),
    clips.map((x) => x.frames)
  );
  assert.equal(locate(clips, framesAt(clips, 2)).index, 2);
  assert.equal(locate(clips, framesAt(clips, 4)).index, 3);
  assert.throws(() => parseSrt('1\n00:00:04,000 --> 00:00:02,000\nbad'));
  for (const k of ['under', 'over', 'finish', 'start', 'pass', 'bend', 'chase'])
    for (const l of ['zh', 'en']) assert(makeScript(preset(k), l).length > 8);
});

const pitScripts = [
  '红车落后1.2秒，提前一圈进站，红车换胎3.30秒，过站25.300秒，银车换胎2.30秒，过站24.300秒，红车在赛道上追回1.8秒。',
  'Red trails by 1.2s and pits first, Red stationary 3.30s, lane total 25.300s, Silver stationary 2.30s, lane total 24.300s, Red gains 1.8s on track.',
];
test('labelled pit scripts count the lane difference exactly once in either language', () => {
  for (const text of pitScripts) {
    const shots = parseScript(text);
    assert.equal(shots.length, 1);
    const [s] = shots;
    assert.equal(s.kind, 'under');
    assert.deepEqual(s.names, ['SOL', 'RIV']);
    assert.equal(s.caption, text);
    assert.deepEqual(
      s.stops.map((r) => [r.box, r.lane, r.source]),
      [
        [3300, 25300, 'script'],
        [2300, 24300, 'script'],
      ]
    );
    assert.deepEqual(restoreStops(s.stops), s.stops);
    assert.deepEqual(clockSplit(s), { lane: -1000, box: -1000, transit: 0, rest: 1800 });
    assert.deepEqual([s.deficit, s.gain, s.pitAdv, strategic(s).after], [1200, 1800, -1000, -400]);
    assert.equal(s.numberSource, 'text');
    assert.deepEqual(parseSrt(formatSrt([s]))[0].stops, s.stops);
  }
});
test('a net gain or settled margin already includes both visits', () => {
  for (const text of [
    pitScripts[0].replace('在赛道上追回1.8秒', '净追回0.8秒'),
    pitScripts[0].replace('在赛道上追回1.8秒', '净收益800毫秒'),
    pitScripts[0].replace('在赛道上追回1.8秒', '最终仍落后0.4秒'),
    pitScripts[1].replace('gains 1.8s on track', 'has a net gain of 0.8s'),
    pitScripts[1].replace('gains 1.8s on track', 'gains 800ms net'),
    pitScripts[1].replace('gains 1.8s on track', 'gains 1.8s on track, a net gain of 0.8s'),
  ]) {
    const [s] = parseScript(text);
    assert.deepEqual([s.deficit, s.gain, s.pitAdv, strategic(s).after], [1200, 1800, -1000, -400], text);
  }
});
test('signed net changes and a repeated pit comparison keep the given sign and driver', () => {
  for (const text of [
    pitScripts[0].replace('在赛道上追回1.8秒', '净变化−0.4秒'),
    pitScripts[0].replace('在赛道上追回1.8秒', '净损失0.4秒'),
    pitScripts[1].replace('gains 1.8s on track', 'net change -0.4s'),
    pitScripts[1].replace('Red gains 1.8s on track', 'Silver gains 0.4s net'),
  ]) {
    const [s] = parseScript(text);
    assert.equal(strategic(s).total, -400, text);
    assert.equal(strategic(s).after, -1600, text);
  }
  const [s] = parseScript(pitScripts[0].replace('。', '，红车过站慢了1秒。'));
  assert.equal(strategic(s).after, -400);
});
test('driver codes follow the chaser in an overcut, even if the rival is named first', () => {
  for (const text of [
    'RIV 先进站，SOL 落后1.2秒，多跑一圈，RIV 静止时间2300毫秒，过站总计24.3秒，SOL 过站总时间25.3秒，SOL 在赛道上追回1.8秒。',
    'RIV pits first, SOL trails by 1.2s and stays out for one more lap, RIV service time 2300ms, pit lane time 24.3s, SOL pit-lane total 25.3s, SOL gains 1.8s on track.',
  ]) {
    const [s] = parseScript(text);
    assert.equal(s.kind, 'over');
    assert.deepEqual(s.names, ['SOL', 'RIV']);
    assert.deepEqual(
      s.stops.map((r) => [r.box, r.lane]),
      [
        [null, 25300],
        [2300, 24300],
      ]
    );
    assert.equal(strategic(s).after, -400);
  }
});
test('missing lane clocks and ordinary scripts never fabricate measured durations', () => {
  const [s] = parseScript(
    pitScripts[1].replace(', lane total 24.300s', '').replace('1.8s on track', '0.8s net')
  );
  assert.deepEqual(
    s.stops.map((r) => [r.box, r.lane]),
    [
      [3300, 25300],
      [2300, null],
    ]
  );
  assert.equal(clockSplit(s).lane, null);
  assert.equal(s.pitAdv, 0);
  assert.equal(s.lossKnown, false);
  assert.equal(strategic(s).after, -400);
  const [partial] = parseScript(pitScripts[0].replace('，过站24.300秒', ''));
  assert.equal(partial.stops[1].lane, null);
  assert.equal(partial.numberSource, 'illustrative');
  const [plain] = parseScript('红车落后1.2秒，提前一圈换胎，追回1.8秒，进站慢了0.9秒。');
  assert.equal(plain.stops, undefined);
  assert(stopsFor(plain).every((r) => r.lane === null && r.box === null));
  assert.equal(strategic(plain).after, -300);
});
test('labelled clocks reject invalid durations, conflicting repeats and contradictory results', () => {
  for (const text of [
    pitScripts[0].replace('3.30秒', '0秒'),
    pitScripts[0].replace('3.30秒', '-3.30秒'),
    pitScripts[0].replace('3.30秒', '26秒'),
    pitScripts[0].replace('25.300秒', '1800.001秒'),
    pitScripts[1].replace('3.30s', '3.30s, Red stationary 3.40s'),
    pitScripts[1].replace('on track.', 'on track, net gain 1.8s.'),
    pitScripts[0].replace('。', '，最终领先0.6秒。'),
    pitScripts[0].replace('。', '，红车进站慢了0.5秒。'),
  ])
    assert.throws(() => parseScript(text), undefined, text);
});

const clockHeader = 'session,lap,driver,elapsed_s,pit,pit_loss_s,flag,pass_on,stationary_s,pit_lane_s';
function clockCSV(over = false) {
  return [
    clockHeader,
    'TEST,1,AAA,91.2,0,,G,,,',
    'TEST,1,BBB,90,0,,G,,,',
    over ? 'TEST,2,AAA,181,0,,G,,,' : 'TEST,2,AAA,201,1,20.4,G,,3.30,25.300',
    over ? 'TEST,2,BBB,200,1,20,G,,2.30,24.300' : 'TEST,2,BBB,180,0,,G,,,',
    over ? 'TEST,3,AAA,290,1,20.4,G,,3.30,25.300' : 'TEST,3,AAA,290,0,,G,,,',
    over ? 'TEST,3,BBB,290.6,0,,G,,,' : 'TEST,3,BBB,290.6,1,20,G,,2.30,24.300',
  ].join('\n');
}
test('the two optional CSV columns stay separate from pit losses in either stop order', () => {
  for (const over of [false, true]) {
    const rows = readRace(clockCSV(over));
    const first = rows.find((r) => r.car === 'AAA' && r.pit);
    assert.deepEqual(
      [first.stopMs, first.pitMs, first.stopSource, first.loss],
      [3300, 25300, 'CSV', 20400]
    );
    const [s] = scanRace(rows, { complete: false });
    assert.equal(s.kind, over ? 'over' : 'under');
    assert.deepEqual(
      s.stops.map((r) => [r.box, r.lane, r.source]),
      [
        [3300, 25300, 'CSV'],
        [2300, 24300, 'CSV'],
      ]
    );
    assert.deepEqual(restoreStops(s.stops), s.stops);
    assert.equal(clockSplit(s).lane, -1000);
    assert.deepEqual([s.pitAdv, s.gain, strategic(s).after], [-400, 2200, 600]);
  }
  const raw = clockCSV()
    .replace('3.30,25.300', ',25.300')
    .replace('2.30,24.300', '2.30,')
    .replace('1,20.4,G', '1,,G');
  const [s] = scanRace(readRace(raw), { complete: false });
  assert.deepEqual(
    s.stops.map((r) => [r.box, r.lane]),
    [
      [null, 25300],
      [2300, null],
    ]
  );
  assert.deepEqual([s.lossKnown, s.pitAdv, s.gain, strategic(s).after], [false, 0, 1800, 600]);
  assert.equal(scanRace(readRace(makeWeekend())).find((s) => s.kind === 'under').stops, undefined);
});
test('extra CSV columns require the exact header, pit rows and physically valid clocks', () => {
  for (const raw of [
    clockCSV().replace('stationary_s,pit_lane_s', 'pit_lane_s,stationary_s'),
    clockCSV().replace('stationary_s,pit_lane_s', 'stationary_s'),
    clockCSV().replace('0,,G,,,', '0,,G,,2,20'),
    clockCSV().replace('3.30,25.300', '3.30'),
    ...['0,25', '-1,25', '2.0001,25', '2,1', '2,0', '2,1800.001', '2,NaN', ',Infinity'].map((v) =>
      clockCSV().replace('3.30,25.300', v)
    ),
  ])
    assert.throws(() => readRace(raw));
});
