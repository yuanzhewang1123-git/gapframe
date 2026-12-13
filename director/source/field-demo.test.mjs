import test from 'node:test';
import assert from 'node:assert/strict';
import { preset, strategic } from './events.mjs';
import { parseField, detectField, restoreTrace } from './field.mjs';
import { makeStintRace } from './stint-fixture.mjs';
import { sourceNotes, formatCaptions, shortlist, makeReel } from './director.mjs';
import { prepareBatch } from './batch.mjs';

test('the fictional demo includes contrasting early stops with the same initial deficit and a real reply', () => {
  const field = parseField(makeStintRace());
  const events = detectField(field);
  const trials = events.filter((s) => s.kind === 'under' && s.names.join('/') === 'SOL/RIV');
  assert.equal(trials.length, 2);
  assert.deepEqual(
    trials.map((x) => x.deficit),
    [1200, 1200]
  );
  assert.deepEqual(
    trials.map((x) => strategic(x).after),
    [600, -400]
  );
  assert.deepEqual(
    trials.map((x) => x.stops[0].box),
    [2300, 3300]
  );
  for (const k of ['duel', 'exchange', 'pass', 'offset', 'review'])
    assert(
      events.some((e) => e.trace.group === k),
      k
    );
  const ret = events.find((e) => e.trace.group === 'exchange');
  assert.equal(ret.trace.net, false);
  assert.equal(ret.kind, 'pass');
  for (const s of events.filter((s) => s.kind !== 'review')) {
    assert.deepEqual(restoreTrace(JSON.parse(JSON.stringify(s.trace)), s), s.trace);
    assert.doesNotMatch(sourceNotes([s]) + formatCaptions([s]), /NaN|undefined/);
  }
  const queue = shortlist(trials, { seconds: 15 });
  assert.equal(
    makeReel(queue, 15).reduce((n, s) => n + s.frames, 0),
    360
  );
});
test('normalized local packages use the same selection in batch as in single-race edits', () => {
  const json = makeStintRace();
  const { active } = prepareBatch([{ csv: json, complete: true }]).select({ seconds: 30 });
  assert.equal(active.length, 1);
  assert(active[0].list.some((s) => s.trace?.group === 'pit'));
  assert(active[0].list.every((s) => s.imported && s.kind !== 'review'));
  assert(active[0].frames <= 720);
});

import { demoStopClocks } from './service.mjs';
test('only legacy demo entries can receive explicitly fictional clocks', () => {
  const s = preset('under', { source: 'scan' });
  assert.equal(demoStopClocks(s).stops, undefined);
  assert.equal(demoStopClocks({ ...s, imported: true }).stops, undefined);
  assert.equal(demoStopClocks({ ...s, imported: false, trace: { group: 'pit' } }).stops, undefined);
  assert.equal(demoStopClocks({ ...s, imported: false }).stops[0].box, 2300);
  const ridge = demoStopClocks({ ...s, names: ['RAE', 'KAI'], pitAdv: 350, imported: false });
  assert.equal(ridge.stops[1].lane - ridge.stops[0].lane, 350);
  assert.equal(
    demoStopClocks({ ...s, names: ['RAE', 'KAI'], pitAdv: 350, imported: true }).stops,
    undefined
  );
});
