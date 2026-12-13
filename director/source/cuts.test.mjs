import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectField, parseField } from './field.mjs';
import { makeStintRace } from './stint-fixture.mjs';
import { paceShot } from './director.mjs';
import * as cuts from './cuts.mjs';

const field = parseField(makeStintRace());
const cases = detectField(field);
const select = (kind, lap) => cases.find((x) => x.kind === kind && x.lap === lap);
const pass = select('pass', 11),
  under = select('under', 6),
  swap = select('pass', 4),
  battle = select('chase', 4);

test('give a viewer more time to read a pass and strategy by default, without retiming the source or old edits', () => {
  assert.equal(typeof paceShot, 'function');
  assert.equal(paceShot(pass).frames, 180);
  assert.equal(paceShot(under).frames, 330);
  assert.equal(paceShot(swap, 'explain').frames, 288);
  assert.equal(paceShot(pass, 'original').frames, 144);
  assert.equal(paceShot({ ...pass, frames: 660 }, 'explain').frames, 720);
  assert.equal(pass.frames, 144);
  assert.deepEqual(paceShot(under).trace.proof, under.trace.proof);
  assert.deepEqual(paceShot(under).stops, under.stops);
});

// Deliberately use the public boundary even while adding functions one by one.
test('choose the actual swap, both replies and the closest crossing, never a pit artefact or a steward review', () => {
  const map = (s) => cuts.cuePoints(s, field).map((p) => [p.at, p.driver, p.kind]);
  assert.deepEqual(map(pass), [[937000, 'RIV', 'swap']]);
  assert.deepEqual(map(swap), [
    [314230, 'FOX', 'swap'],
    [402500, 'SKY', 'swap'],
  ]);
  assert.deepEqual(map(battle), [[557840, 'ION', 'close']]);
  assert.deepEqual(map(select('review', 6)), []);
  assert.deepEqual(
    cuts.cuePoints(pass, { ...field, exchanges: [] }).map((p) => [p.at, p.kind]),
    [[989000, 'line']]
  );
});
test('two stops and the post-cycle result use independent times and retain the two clocks', () => {
  const m = cuts.cuePoints(under, field);
  assert.deepEqual(
    m.map((p) => [p.at, p.driver, p.kind]),
    [
      [529900, 'SOL', 'entry'],
      [616700, 'RIV', 'entry'],
      [725000, 'RIV', 'settled'],
    ]
  );
  // A sampled stationary interval refines the trim, and never changes the official duration.
  const refined = cuts.cuePoints(
    { ...under, telemetry: [{ part: 1, range: [536000, 538800, 541300, 543500] }] },
    field
  );
  assert.equal(refined[0].at, 538800);
  assert.equal(refined[0].kind, 'box');
  assert.equal(under.stops[0].box, 2300);
});
test('sync an uncut programme, a mid-race extract and a cut after a commercial without changing video speed', () => {
  assert.equal(cuts.readClock('01:02:03.45'), 3723450);
  assert.equal(cuts.readClock('2:03,025'), 123025);
  assert.equal(cuts.readClock('1:60'), null);
  assert.equal(cuts.readClock(' -2:11.000 '), -131000);
  assert.equal(cuts.readClock('1e4'), null);
  assert.equal(cuts.readClock('0:01.0001'), null);
  assert.equal(cuts.clockText(3723450), '01:02:03.450');
  assert.equal(cuts.videoAt(937000, { offset: 17000 }), 954000);
  assert.equal(cuts.videoAt(937000, { offset: -900000 }), 37000);
  const sync = { offset: 17000, anchors: [{ race: 921000, video: 908000 }] };
  assert.equal(cuts.videoAt(937000, sync), 924000);
  assert.equal(cuts.videoAt(401000, sync), 418000);
});
test('exclude missing footage and trim edges to whole frames without substituting a first or last frame', () => {
  const m = cuts.cuePoints(pass, field);
  assert.deepEqual(cuts.windowsFor(m, { offset: 0 }, 20000, {}), []);
  const clips = cuts.windowsFor(m, { offset: -936000 }, 3000, {});
  assert.equal(clips[0].from, 0);
  assert.equal(clips[0].frames, 72);
  assert.equal(clips[0].marker, 1000);
  assert.deepEqual(cuts.windowsFor(m, { offset: -937100 }, 100000, {}), []);
});
test('a measured adjustment, a missing angle and adjacent windows survive the edit without repeating footage', () => {
  const m = cuts.cuePoints(swap, field);
  const clips = cuts.windowsFor(m, { offset: 0 }, 900000, { before: 6, after: 5 }, [
    { delta: 1000 },
    { off: true },
  ]);
  assert.deepEqual(
    clips.map((r) => [r.from, r.frames]),
    [[309230, 264]]
  );
  const nearby = cuts.windowsFor(
    [
      { ...m[0], at: 10000 },
      { ...m[1], at: 12500 },
    ],
    { offset: 0 },
    900000,
    { before: 6, after: 5 }
  );
  assert.equal(nearby.length, 1);
  assert.equal(nearby[0].frames, 324);
  assert.deepEqual(
    nearby[0].points.map((p) => p.driver),
    ['FOX', 'SKY']
  );
});
test('clip, slow animation, then result with correct source and output clocks and no subtitle overlap', () => {
  const opts = { before: 6, after: 5, placement: 'inside', pace: 'steady' };
  const single = cuts.createCut(
    [{ shot: pass, points: cuts.cuePoints(pass, field) }],
    { offset: 2500 },
    1200000,
    opts
  );
  assert.deepEqual(
    single.blocks.map((x) => [x.type, x.start, x.frames, x.from]),
    [
      ['footage', 0, 192, 933500],
      ['animation', 192, 180, undefined],
      ['footage', 372, 72, 941500],
    ]
  );
  assert.equal(single.frames, 444);
  assert.equal(single.blocks[1].shot.frames, 180);
  const srt = cuts.cutCaptions(single, 'en');
  assert.match(srt, /00:00:08,000 -->/);
  assert.match(srt, /--> 00:00:18,500/);
  assert.match(srt, /Simulated/);
  const records = JSON.parse(cuts.editList(single));
  assert.equal(records.format, 'gapframe-edit-list-1');
  assert.equal(records.blocks[0].sourceMs, 933500);
  assert.equal(records.blocks[2].outputFrame, 372);
  assert.equal(records.blocks[1].sourceMs, null);
  assert.equal(records.fps, 24);
  assert.doesNotMatch(JSON.stringify(records), /blob:|Users|api.openf1|samples/i);
});
test('auto sort events, keep the pit stops paired, split before the verdict, and respect the chosen edit style', () => {
  const list = [pass, under].map((shot) => ({ shot, points: cuts.cuePoints(shot, field) }));
  const plan = cuts.createCut(list, { offset: 0 }, 1600000, {
    before: 5,
    after: 5,
    placement: 'inside',
  });
  assert.deepEqual(
    plan.blocks.map((x) => x.type[0]),
    ['f', 'f', 'a', 'f', 'f', 'a', 'f']
  );
  assert.equal(plan.blocks[2].shot.kind, 'under');
  assert.equal(plan.blocks[3].points[0].kind, 'settled');
  assert.equal(
    cuts.createCut(list, { offset: 0 }, 1600000, { placement: 'before' }).blocks[0].type,
    'animation'
  );
  assert.equal(
    cuts.createCut(list, { offset: 0 }, 1600000, { placement: 'after' }).blocks.at(-1).type,
    'animation'
  );
  assert.throws(() => cuts.createCut([], {}, 1600000, {}));
  assert.throws(() => cuts.createCut(list, { offset: -900000 }, 150000, {}));
  assert.throws(() => cuts.createCut(Array(21).fill(list[0]), {}, 1200000, {}));
});

test('the short practice recording has a backed swap, a reply, a closest lap and both stops in range', async () => {
  const { practiceRace } = await import('./practice.mjs');
  assert.equal(typeof practiceRace, 'function');
  const grid = parseField(practiceRace());
  const shots = detectField(grid).filter((s) => s.kind !== 'review');
  const anchors = (group) =>
    cuts
      .cuePoints(
        shots.find((s) => s.trace.group === group),
        grid
      )
      .map((p) => p.at + 8000);
  assert.deepEqual(anchors('exchange'), [22000, 33000]);
  assert.deepEqual(anchors('pit'), [44000, 57000, 75000]);
  assert.ok(shots.some((s) => s.trace.group === 'duel'));
  assert.deepEqual(anchors('pass'), [85000]);
  assert.ok(shots.every((s) => cuts.cuePoints(s, grid).every((p) => p.at + 8000 < 100000)));
});
