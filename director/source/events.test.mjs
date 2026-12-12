import assert from 'node:assert/strict';
import { test } from 'node:test';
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
