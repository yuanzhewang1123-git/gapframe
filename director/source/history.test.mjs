import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeHistory } from './history.mjs';
import { detectField, parseField, restoreTrace } from './field.mjs';
import { archiveFixture, start, at } from '../scripts/archive-fixture.mjs';

function analyze({ event, data }) {
  const { race, origin } = normalizeHistory(event, data);
  const field = parseField(JSON.stringify(race));
  return { field, origin, shots: detectField(field, { complete: true }) };
}

test('OpenF1 first lap is recovered from final duration. Same-lap and stop-cycle evidence are separate', () => {
  const { field, origin, shots } = analyze(archiveFixture());
  assert.equal(origin, start);
  assert.equal(field.rows.length, 36);
  assert.equal(field.rows.find((x) => x.car === 'ICE').elapsed, 65400);
  assert.equal(field.rows.find((x) => x.car === 'GUL' && x.lap === 2).s2, 100520);
  assert.deepEqual(
    shots.filter((s) => s.trace.group === 'pass').map((s) => [s.lap, ...s.names]),
    [[3, 'GUL', 'FOX']]
  );
  assert.ok(shots.some((s) => s.trace.group === 'duel' && s.trace.closest === 600));
  const early = shots.filter((s) => s.kind === 'under');
  assert.equal(early.length, 1);
  assert.equal(early[0].trace.post, 7);
  assert.deepEqual(early[0].names, ['ICE', 'ASH']);
  assert.equal(early[0].deficit, 670);
  assert.equal(early[0].observed, 900);
  assert.equal(early[0].pitAdv, 0);
  assert.equal(early[0].gain, 1570);
  assert.deepEqual(
    early[0].stops.map((s) => [s.box, s.lane, s.before, s.after]),
    [
      [2400, 22100, 'MEDIUM', 'HARD'],
      [null, 22100, 'MEDIUM', 'HARD'],
    ]
  );
  assert.doesNotThrow(() => restoreTrace(early[0].trace, early[0]));
  assert.ok(shots.some((s) => s.trace.group === 'offset' && s.trace.code === 'settled'));
  assert.equal(
    analyze(archiveFixture({ failed: true })).shots.find((s) => s.kind === 'under').observed,
    -1000
  );
});

test('unclassified, lapped or unsynchronised finishers stay out of green comparisons', () => {
  for (const patch of [
    { duration: null, gap_to_leader: '+1 LAP' },
    { dnf: true },
    { duration: 620 },
    { gap_to_leader: 3 },
  ]) {
    const f = archiveFixture();
    Object.assign(
      f.data.session_result.find((r) => r.driver_number === 44),
      patch
    );
    const { shots, field } = analyze(f);
    assert.ok(!shots.some((s) => s.kind !== 'review' && s.names.includes('FOX')));
    assert.ok(field.warnings.some((x) => x.includes('FOX')));
  }
  const missing = archiveFixture();
  missing.data.laps.splice(3, 1);
  assert.ok(!analyze(missing).shots.some((s) => s.kind !== 'review' && s.names.includes('GUL')));
});

test('safety car, penalties, missing out-lap history and contradictory timing never become a confident pass', () => {
  for (const message of [
    'SAFETY CAR DEPLOYED',
    '5 SECOND TIME PENALTY FOR CAR 44',
    'VIRTUAL SAFETY CAR DEPLOYED',
  ]) {
    const f = archiveFixture();
    f.data.race_control.push({ date: at(140000), session_key: 12345, message });
    assert.ok(!analyze(f).shots.some((s) => s.kind === 'pass'));
  }
  const f = archiveFixture();
  f.data.race_control = [];
  assert.ok(!analyze(f).shots.some((s) => s.kind !== 'review'));
  const noPit = archiveFixture();
  noPit.data.pit = [];
  assert.ok(!analyze(noPit).shots.some((s) => s.kind === 'under'));
  const contradicted = archiveFixture();
  contradicted.data.overtakes = [];
  assert.ok(analyze(contradicted).shots.some((s) => s.kind === 'review' && s.trace.code === 'order'));
  const mixed = archiveFixture();
  mixed.data.laps[1].session_key = 99;
  assert.throws(() => analyze(mixed));
});

test('do not invent an anchor when classification and lap clocks cannot be reconciled', () => {
  for (const change of [
    (d) => d.session_result.forEach((r) => (r.duration = null)),
    (d) => d.laps.forEach((l) => (l.date_start = null)),
    (d) => d.laps.push({ ...d.laps[1] }),
    (d) => (d.drivers[0].name_acronym = '<script>'),
  ]) {
    const f = archiveFixture();
    change(f.data);
    assert.throws(() => analyze(f));
  }
});

test('a missing pit feed cannot create an undercut but preserves supported earlier moves', () => {
  const f = archiveFixture();
  f.data.pit = [];
  const { field, shots } = analyze(f);
  assert.ok(shots.some((s) => s.trace.group === 'pass'));
  assert.ok(!shots.some((s) => s.kind === 'under'));
  assert.ok(field.warnings.some((w) => w.includes('No pit')));
  const noTyres = archiveFixture();
  noTyres.data.stints = [];
  noTyres.data.pit.forEach((x) => {
    x.stop_duration = null;
  });
  assert.ok(!analyze(noTyres).shots.some((s) => s.kind === 'under'));
});
