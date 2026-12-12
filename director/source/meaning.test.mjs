import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  shotFor,
  parseScript,
  preset,
  formatSrt,
  parseSrt,
  makeScript,
  makeWeekend,
  strategic,
  readRace,
  scanRace,
  finishPlan,
  fps,
  constrain,
} from './events.mjs';
import { animState } from './motion.mjs';
test('Distinguish a blocked move, an attempt, a completed pass and an unresolved side-by-side', () => {
  for (const line of [
    '红车差点超过银车',
    '红车没超越银车',
    '银车守住了红车的进攻',
    '红车被银车挡住，没能超过银车',
    'Red nearly passed Silver.',
    "Red didn't pass Silver.",
    'Silver held off Red.',
    'Red couldn’t pass Silver.',
  ]) {
    const s = shotFor(line);
    assert.equal(s.kind, 'pass', line);
    assert.equal(s.move, 'held', line);
    assert.deepEqual(s.skins, ['sf26', 'w17'], line);
  }
  for (const line of [
    '红车尝试超车',
    '红车准备从左侧抽头',
    'Red tries to overtake Silver.',
    'Red is attempting to pass Silver.',
  ]) {
    const s = shotFor(line);
    assert.equal(s.move, 'attempt', line);
    assert(!/超过了|完成了/.test(makeScript(s)), line);
  }
  assert.equal(shotFor('红车与银车并肩').move, 'level');
  assert.doesNotMatch(makeScript(shotFor('红车超越银车')), /42|侧/);
  assert.throws(() => shotFor('红车提前7圈进站。'), /1–6/);
  assert.equal(shotFor('红车尝试超车，最终完成超越').move, 'clear');
  assert.deepEqual(shotFor('红车和银车并排，银车从外线超越红车。').skins, ['w17', 'sf26']);
  assert.deepEqual(shotFor('RIV 守住了 SOL 的攻击').names, ['SOL', 'RIV']);
});
test('One stop window produces one shot with the correct chaser', () => {
  for (const line of [
    '银车先进站，红车多跑了一圈后反超。',
    '银车进站，红车多跑一圈，完成Overcut。',
    'Silver pits first, Red stays out for one more lap and completes the overcut.',
    '银车停站，红车留在赛道，完成了 overcut。',
    '银车提前进站，红车晚停一圈，最终反超银车。',
  ]) {
    const a = parseScript(line);
    assert.equal(a.length, 1, line);
    assert.equal(a[0].kind, 'over', line);
    assert.deepEqual(a[0].skins, ['sf26', 'w17'], line);
  }
  assert.deepEqual(parseScript('SOL 先进站，RIV 多跑一圈后反超 SOL。')[0].names, ['RIV', 'SOL']);
  assert.equal(parseScript('红车抢先停站尝试 Undercut，银车多跑一圈。')[0].kind, 'under');
});
test('Gap signs follow the driver associated with the timing statement', () => {
  for (const line of [
    '红车进站前落后1.2秒，提前一圈进站，出站后仅落后0.3秒。',
    '红车先停，落后1.2秒，追到只差0.3秒。',
    '红车进站前落后银车 1.2 秒，早停后银车仍领先 0.3 秒。',
    'Red tried an undercut from 1.2s behind Silver but ended up 0.3s behind.',
  ]) {
    const s = shotFor(line);
    assert.equal(strategic(s).after, -300, line);
    assert.equal(s.numberSource, 'inferred', line);
  }
  const stop = shotFor('红车原本落后1.2秒，早停，追回了1.8秒，进站慢了0.9秒。');
  assert.equal(stop.pitAdv, -900);
  assert.equal(strategic(stop).after, -300);
  assert.throws(() => shotFor('红车落后1.2秒抢先进站，追回1.8秒，但没能反超。'), /核对/);
  assert.throws(() => shotFor('红车落后1.2秒抢先进站，追回1.8秒，最终领先0.2秒。'), /核对/);
  assert.throws(
    () => shotFor('Red started 1.2s behind, gained 0.4s in the undercut and finished 0.2s ahead.'),
    /核对/
  );
});
test('The margin belongs to the line, independent of historic gaps and penalties', () => {
  const lines = [
    ['红车以38毫秒优势冲线，银车被罚5秒。', 'sf26', 38],
    ['红车领先0.038秒冲线，银车落后。', 'sf26', 38],
    ['红车被银车以38毫秒的优势击败，完赛。', 'w17', 38],
    ['红车原本落后银车，最终红车以38毫秒优势冲线。', 'sf26', 38],
    ['Red finishes ahead, Silver is 38ms behind.', 'sf26', 38],
    ['Silver crosses the finish line 0.038s before Red, but picks up a 5s penalty.', 'w17', 38],
    ['Red finished second to Silver by 0.038s.', 'w17', 38],
    ['银车比红车慢0.3秒过线。', 'sf26', 300],
    ['Red crosses the line 0.3s ahead of Silver.', 'sf26', 300],
    ['Silver wins by .142s.', 'w17', 142],
  ];
  for (const [line, key, ms] of lines) {
    const s = shotFor(line);
    assert.equal(s.kind, 'finish', line);
    assert.equal(s.numberSource, 'text', line);
    assert.equal(s.gap, ms, line);
    assert.equal(s.skins[s.winner], key, line);
  }
  assert.equal(shotFor('红车原本落后银车1.2秒，最终红车率先冲线。').numberSource, 'illustrative');
  assert.throws(() => shotFor('红车领先银车0.0004秒冲线。'), /毫秒/);
  assert.throws(() => shotFor('红车与银车同时过线，差距0.2秒。'), /核对/);
  assert.throws(() => shotFor('红车以7.1秒优势冲线。'), /5/);
});
test('Only a complete file can claim a finish, and a pass within the pit window wins over inference', () => {
  const csv = makeWeekend().trim().split('\n');
  const clipped = readRace(csv.slice(0, 201).join('\n'));
  assert.equal(
    scanRace(clipped, { complete: false }).some((e) => e.kind === 'finish'),
    false
  );
  assert.equal(
    scanRace(readRace(makeWeekend()), { complete: true }).find((e) => e.kind === 'finish').gap,
    38
  );
  const example = [
    csv[0],
    'X,1,AA,91,0,,G,',
    'X,1,BB,90,0,,G,',
    'X,2,AA,183,1,2,G,',
    'X,2,BB,180,0,,G,',
    'X,3,AA,269.9,0,,G,BB',
    'X,3,BB,270,0,,G,',
    'X,4,AA,360,0,,G,',
    'X,4,BB,362,1,2,G,',
  ].join('\n');
  assert.deepEqual(
    scanRace(readRace(example)).map((e) => e.kind),
    ['pass']
  );
  assert.deepEqual(
    scanRace(readRace(example.replace(',G,BB', ',G,'))).map((e) => e.kind),
    ['review']
  );
  assert.deepEqual(
    scanRace(readRace(example.replace('X,3,BB,270,0,,G,', 'X,3,BB,270,0,,G,AA'))).map((e) => e.kind),
    ['review']
  );
  for (const ms of [0, 1, 38, 999, 1000, 1001]) {
    const rows = readRace(
      [csv[0], 'X,10,AA,999998,0,,G,', 'X,10,BB,' + (999998 + ms / 1000).toFixed(3) + ',0,,G,'].join(
        '\n'
      )
    );
    const finish = scanRace(rows).find((e) => e.kind === 'finish');
    assert.equal(finish?.gap, ms <= 1000 ? ms : undefined);
  }
});
test('Shot-level SRT keeps supported motion and net results in both languages', () => {
  for (const lang of ['zh', 'en'])
    for (const kind of ['under', 'over'])
      for (const gain of [1200, 1500, 1800]) {
        const s = preset(kind, { deficit: 1500, gain, stint: 3 });
        const [out] = parseSrt(formatSrt([s], lang));
        assert.equal(out.kind, s.kind);
        assert.equal(out.stint, s.stint);
        assert.equal(strategic(out).after, strategic(s).after);
      }
});
test('Every integer millisecond through 5 s maps to a real crossing frame', () => {
  for (let gap = 0; gap <= 5000; gap++) {
    const s = constrain(preset('finish', { gap, frames: 24 })),
      plan = finishPlan(s);
    const f = Math.ceil(plan.t[1] * fps - 1e-9);
    assert(f < s.frames);
    assert(Math.abs(((plan.t[1] - plan.t[0]) * 1000) / plan.slow - gap) < 1e-6);
    assert(animState(s, f / (s.frames - 1)).cars[1].passed);
    assert(!animState(s, (f - 1) / (s.frames - 1)).cars[1].passed);
  }
});

test('A leading rival describes a deficit for the chaser and a later result takes priority', () => {
  for (const raw of [
    '银车领先红车1.2秒，红车尝试undercut，追回1.8秒。',
    'Silver leads Red by 1.2s, Red attempts an undercut and gains 1.8s.',
  ]) {
    const s = shotFor(raw);
    assert.equal(strategic(s).after, 600, raw);
    assert.equal(s.skins[0], 'sf26', raw);
  }
  const statements = parseScript('红车落后银车1.2秒，抢先停站。两车都完成进站后，红车领先0.45秒。');
  assert.equal(statements.length, 1);
  assert.equal(strategic(statements[0]).after, 450);
  const final = shotFor('红车在第12圈落后0.9秒，领先银车0.3秒越过终点线。');
  assert.equal(final.gap, 300);
  assert.equal(final.skins[final.winner], 'sf26');
  const explicit = shotFor('Red was 1.2s behind Silver, pitted two laps earlier, and gained 1.8s.');
  assert.equal(explicit.stint, 2);
  assert.equal(strategic(explicit).after, 600);
});
