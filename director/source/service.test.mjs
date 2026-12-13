import test from 'node:test';
import assert from 'node:assert/strict';
import { preset, strategic } from './events.mjs';
import {
  clockSplit,
  editStop,
  pairedExample,
  restoreStops,
  clockText,
  serviceTiming,
} from './service.mjs';
import { cues, sourceNotes, shortlist } from './director.mjs';

test('only lane time contributes once to the net stop swing', () => {
  const win = pairedExample(true),
    loss = pairedExample(false);
  assert.equal(strategic(win).after, 600);
  assert.equal(strategic(loss).after, -400);
  assert.equal(loss.gain, win.gain);
  assert.equal(loss.stops[0].box - win.stops[0].box, 1000);
  assert.equal(clockSplit(loss).box, -1000);
  assert.equal(clockSplit(loss).lane, -1000);
  assert.equal(clockSplit(loss).rest, 1800);
  assert.equal(clockSplit(loss).transit, 0);
  assert.equal(clockSplit(preset('under', { source: 'scan', stops: undefined })).lane, null);
  assert.equal(clockText(null, 'box'), '—');
});
test('change service time keeping transit fixed, then change total keeping service fixed', () => {
  const s = pairedExample(true);
  editStop(s, 1, 'box', s.stops[1].box + 300);
  assert.equal(strategic(s).after, 900);
  const at = s.stops[0].box;
  const lane = s.stops[0].lane;
  editStop(s, 0, 'lane', lane + 900);
  assert.equal(strategic(s).after, 0);
  assert.equal(s.stops[0].box, at);
  assert.throws(() => editStop(s, 0, 'lane', 1000));
  assert.throws(() => editStop(s, 1, 'box', -1));
  assert.equal(strategic(s).after, 0);
});
test('reported net changes must be preserved while converting an import into a what-if edit', () => {
  const s = pairedExample(true);
  Object.assign(s, { lossKnown: false, pitAdv: 0, gain: 900, source: 'scan' });
  s.stops[1].lane += 400;
  assert.equal(clockSplit(s).rest, 500);
  editStop(s, 0, 'box', s.stops[0].box + 100);
  assert.equal(strategic(s).after, -400);
  assert.equal(s.source, 'edit');
  assert.equal(s.gain, 500);
  assert.equal(s.pitAdv, 300);
  assert.equal(s.stops[0].source, 'manual');
});
test('filling missing clocks decomposes the observed net gain before any later what-if edit', () => {
  for (const order of [
    [0, 1],
    [1, 0],
  ]) {
    const s = preset('under', { source: 'scan', lossKnown: false, deficit: 1200, gain: 700, pitAdv: 0 });
    for (const i of order) {
      editStop(s, i, 'lane', [23000, 24500][i]);
      assert.equal(strategic(s).after, -500);
    }
    assert.deepEqual(clockSplit(s), { lane: 1500, box: null, transit: null, rest: -800 });
    editStop(s, 0, 'lane', 22000);
    assert.equal(strategic(s).after, 500);
  }
});
test('lap credits and service clocks follow the correct car when it is the leader who stops first', () => {
  const s = { ...pairedExample(false), kind: 'over' };
  assert.equal(serviceTiming(s, 0.27).car, 1);
  assert.equal(serviceTiming(s, 0.68).car, 0);
  assert.equal(serviceTiming(s, 0.18).boxNow, 0);
  assert.equal(serviceTiming(s, 0.34).boxNow, s.stops[1].box);
  assert.ok(serviceTiming(s, 0.72).boxNow > 2300 && serviceTiming(s, 0.72).boxNow < s.stops[0].box);
  assert.equal(serviceTiming(s, 0.75).boxNow, s.stops[0].box);
  assert.deepEqual(restoreStops(s.stops), s.stops);
  for (const bad of [
    { lane: 1000 },
    { box: -1 },
    { box: 1.5 },
    { source: '<a>' },
    { before: '<IMG>' },
  ]) {
    assert.throws(() => restoreStops([{ ...s.stops[0], ...bad }, s.stops[1]]));
  }
});
test('service and full lane time travel together in the notes and result wording works for negative gaps', () => {
  const s = pairedExample(false);
  const n = sourceNotes([s], 'en');
  assert(n.includes(clockText(s.stops[0].box, 'box')));
  assert(n.includes(clockText(s.stops[0].lane, 'lane')));
  assert.match(n, /includ/i);
  assert.match(cues(s, 'zh').at(-1).text, /落后.*0\.400/);
});
test('shortlisting a pit analysis prefers a useful contrast over repeated successful stops', () => {
  const win = pairedExample(true),
    loss = pairedExample(false);
  win.trace = loss.trace = { group: 'pit', code: 'window' };
  loss.gain = 400;
  const more = { ...win, names: ['III', 'HHH'], lap: 17 };
  const output = shortlist([win, more, loss], { seconds: 15 });
  assert.equal(output.length, 2);
  assert.deepEqual(new Set(output.map((s) => strategic(s).success)), new Set([true, false]));
});
test('the notes distinguish a faster service from slower travel and respect missing clocks', () => {
  const shot = pairedExample(true);
  shot.imported = true;
  shot.names = ['SUN', 'ICE'];
  shot.stops[0].box = 2000;
  shot.stops[0].lane = 24500;
  shot.pitAdv = -200;
  assert.match(sourceNotes([shot]), /SUN 过站慢 0\.200 s（停车快 0\.300 s，通行慢 0\.500 s）/);
  assert.match(sourceNotes([shot], 'en'), /SUN lost 0\.200 s in the pit lane.*gained 0\.300 s.*lost 0\.500 s/);
  assert.doesNotMatch(sourceNotes([shot]), /内置比赛/);
  assert.doesNotMatch(sourceNotes([shot], 'en'), /Demo events/);
  shot.stops[1].box = null;
  assert.match(sourceNotes([shot]), /SUN 过站慢 0\.200 s/);
  assert.doesNotMatch(sourceNotes([shot]), /通行[快慢]|停车[快慢]/);
  assert.match(sourceNotes([pairedExample(true)]), /停车和通行用时均相同/);
});

test('a reported loss and a measured lane clock describe distinct quantities on first entry', () => {
  const s = preset('under', {
    source: 'scan',
    lossKnown: true,
    deficit: 1200,
    gain: 600,
    pitAdv: 200,
    observed: -400,
  });
  editStop(s, 1, 'lane', 24500);
  assert.equal(strategic(s).after, -400);
  editStop(s, 0, 'lane', 23500);
  assert.equal(strategic(s).after, -400);
  assert.equal(clockSplit(s).rest, -200);
  editStop(s, 0, 'lane', 23900);
  assert.equal(strategic(s).after, -800);
});
