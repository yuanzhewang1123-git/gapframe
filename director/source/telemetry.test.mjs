import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archiveFixture, at, start } from '../scripts/archive-fixture.mjs';
import { normalizeHistory } from './history.mjs';
import { detectField, parseField } from './field.mjs';
import { preset } from './events.mjs';
import {
  anchorShot,
  telemetryRequests,
  collectTelemetry,
  hudReading,
  restoreTelemetry,
} from './telemetry.mjs';

function setup() {
  const { event, data } = archiveFixture();
  const ctx = { event, ...normalizeHistory(event, data) };
  const shots = detectField(parseField(JSON.stringify(ctx.race))).filter((s) => s.kind !== 'review');
  for (const s of shots) {
    s.imported = true;
    anchorShot(s, ctx);
  }
  return { ctx, shots };
}
function sample(number, ms, speed = 211, gear = 5) {
  return { driver_number: number, session_key: 12345, date: at(ms), speed, n_gear: gear };
}
test('read only the selected attacker at the matching swap, never attach neighbours or stale values', async () => {
  const { ctx, shots } = setup();
  const pass = shots.find((s) => s.kind === 'pass');
  const jobs = telemetryRequests([pass], ctx);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].number, 33);
  assert.ok(
    jobs[0].from < start + 150000 && jobs[0].to > start + 150000 && jobs[0].to - jobs[0].from < 12000
  );
  const samples = async () => [
    sample(44, 150000, 244, 8),
    sample(33, 149950),
    { ...sample(33, 150000), session_key: 15 },
    sample(33, 150200, null, 0),
    sample(33, 150400, 0, null),
    sample(33, 150600, 900, -1),
  ];
  await collectTelemetry(jobs, { samples }, ctx);
  assert.equal(hudReading(pass, 0.54).speed, 211);
  assert.equal(hudReading(pass, 0.54).gear, 5);
  assert.equal(hudReading(pass, 0.54).at, start + 149950);
  assert.equal(hudReading(pass, 0.54).mode, 'measured');
  assert.equal(hudReading(pass, 1).mode, 'missing');
  assert.equal(hudReading(pass, 1).speed, null);
  assert.deepEqual(pass.telemetry[0].samples, [
    [149950, 211, 5],
    [150200, null, 0],
    [150400, 0, null],
  ]);
  assert.ok(shots.filter((s) => s !== pass).every((s) => !s.telemetry));
});

test('each battle cut reads its own crossing. A reply tracks the other attacker', async () => {
  const { ctx, shots } = setup();
  const duel = shots.find((s) => s.kind === 'chase' && s.names[0] === 'ICE');
  const jobs = telemetryRequests([duel], ctx);
  assert.equal(jobs.length, 4);
  await collectTelemetry(
    jobs,
    { samples: async (e, n, from, to) => [sample(n, (from + to) / 2 - start)] },
    ctx
  );
  for (const [i, row] of duel.trace.proof.entries()) {
    const reading = hudReading(duel, (i + 0.5) / 4);
    assert.equal(reading.at, start + row[1]);
    assert.equal(reading.code, 'ICE');
  }
  const pass = shots.find((s) => s.kind === 'pass');
  const chain = {
    ...pass,
    trace: { ...pass.trace, group: 'exchange', code: 'sector', turns: 2, signals: [147000, 157000] },
  };
  delete chain.telemetry;
  const turns = telemetryRequests([chain], ctx);
  assert.deepEqual(
    turns.map((v) => v.number),
    [33, 44]
  );
  await collectTelemetry(
    turns,
    { samples: async (e, n) => [sample(n, n === 33 ? 147000 : 157000, n)] },
    ctx
  );
  assert.equal(hudReading(chain, 0.27).code, 'GUL');
  assert.equal(hudReading(chain, 0.77).code, 'FOX');
  assert.equal(hudReading(chain, 0.77).speed, 44);
});

test('two pit windows follow different cars. An idle sample is not a stationary-time measurement', async () => {
  const { ctx, shots } = setup();
  const s = shots.find((s) => s.kind === 'under'),
    jobs = telemetryRequests([s], ctx);
  assert.equal(jobs.length, 5);
  assert.ok(jobs.every((x) => x.to - x.from <= 90000));
  const samples = async (e, n, from, to) => {
    const out = [];
    for (let t = from - start; t < to - start; t += 200) {
      const idle = t >= (n === 71 ? 320000 : 380000) && t <= (n === 71 ? 322500 : 382400);
      out.push(sample(n, t, idle ? 0 : 78, n === 71 ? 1 : 2));
    }
    return out;
  };
  await collectTelemetry(jobs, { samples }, ctx);
  for (const [p, code, gear] of [
    [0.265, 'ICE', 1],
    [0.67, 'ASH', 2],
  ]) {
    const v = hudReading(s, p);
    assert.equal(v.code, code);
    assert.equal(v.gear, gear);
    assert.equal(v.speed, 0);
  }
  assert.equal(hudReading(s, 0.4).code, 'ICE');
  assert.equal(hudReading(s, 0.78).code, 'ASH');
  assert.equal(hudReading(s, 0.96).code, 'ICE');
  assert.equal(s.stops[1].box, null);
  const empty = structuredClone(s);
  delete empty.telemetry;
  await collectTelemetry(
    telemetryRequests([empty], ctx),
    { samples: async () => [sample(71, 320000, 51, 2)] },
    ctx
  );
  assert.equal(hudReading(empty, 0.265).mode, 'missing');
});

test('project replay validates samples, including participant order. A user rename detaches the data', async () => {
  const { ctx, shots } = setup(),
    s = shots.find((s) => s.kind === 'pass');
  await collectTelemetry(
    telemetryRequests([s], ctx),
    { samples: async () => [sample(33, 150000, 0, 0)] },
    ctx
  );
  const dest = structuredClone(s);
  delete dest.archive;
  delete dest.telemetry;
  restoreTelemetry(dest, JSON.parse(JSON.stringify(s)));
  assert.equal(hudReading(dest, 0.54).speed, 0);
  assert.equal(hudReading(dest, 0.54).gear, 0);
  for (const tamper of [
    (x) => (x.archive.session = 999),
    (x) => (x.telemetry[0].number = 44),
    (x) => (x.telemetry[0].samples[0][0] = 123),
    (x) => (x.telemetry[0].samples[0][1] = '211'),
    (x) => (x.telemetry[0].samples[0][2] = 9),
    (x) => (x.telemetry[0].part = 777),
  ]) {
    const invalid = structuredClone(s);
    tamper(invalid);
    assert.throws(() => restoreTelemetry(structuredClone(dest), invalid));
  }
  dest.names[0] = 'XXX';
  assert.equal(hudReading(dest, 0.54).mode, 'missing');
  assert.equal(hudReading(preset('pass'), 0.54).mode, 'simulated');
  assert.equal(hudReading(preset('pass', { imported: true, source: 'scan' }), 0.54).mode, 'missing');
});

test('standalone captions identify generated examples and historical timing even outside the studio', async () => {
  const { formatCaptions, sourceNotes } = await import('./director.mjs');
  const { formatSrt } = await import('./events.mjs');
  const { shots } = setup();
  const sample = preset('pass');
  for (const formatter of [formatSrt, formatCaptions]) {
    const text = formatter([sample, shots[0]], 'en');
    assert.match(text, /\[Simulated\]/);
    assert.match(text, /OpenF1/);
    assert.match(formatter([sample, shots[0]], 'zh'), /模拟赛/);
    assert.doesNotMatch(
      formatter([preset('pass', { source: 'script', caption: 'Voice line.' })], 'en'),
      /Simulated/
    );
  }
  assert.match(sourceNotes(shots, 'en'), /OpenF1/);
});

test('real pit captions follow the two stops, interim gap and settled result', async () => {
  const { subtitleAt, cues } = await import('./director.mjs');
  const s = setup().shots.find((s) => s.kind === 'under');
  for (const lang of ['zh', 'en']) {
    assert.match(subtitleAt(s, 0.28, lang).text, /ICE.+2\.4/);
    assert.match(subtitleAt(s, 0.48, lang).text, /暂时|temporary/);
    assert.match(subtitleAt(s, 0.66, lang).text, /ASH.+22\.100/);
    assert.doesNotMatch(subtitleAt(s, 0.66, lang).text, /0\.000|stays out|尚未/);
    assert.match(subtitleAt(s, 0.82, lang).text, /ASH/);
    assert.doesNotMatch(subtitleAt(s, 0.82, lang).text, /0\.900/);
    const lines = cues(s, lang);
    assert.equal(lines.at(-1).start, Math.ceil((s.frames - 1) * 0.88));
    assert.equal(lines.at(-1).end, s.frames);
    for (let i = 1; i < lines.length; i++) assert.equal(lines[i].start, lines[i - 1].end);
  }
});

test('a saved clip carries its venue and only comparable post-cycle evidence', () => {
  const { shots, ctx } = setup(),
    s = shots.find((s) => s.kind === 'under');
  assert.equal(s.archive.venue, 'Harbor · Bay');
  assert.deepEqual(s.archive.follow, [8, 506500, 507400]);
  const clean = structuredClone(s);
  delete clean.archive;
  restoreTelemetry(clean, s);
  assert.deepEqual(clean.archive, s.archive);
  const invalid = structuredClone(s);
  invalid.archive.follow[0] = 3;
  assert.throws(() => restoreTelemetry(clean, invalid));
  ctx.race.rows.find((r) => r.car === 'ICE' && r.lap === 8).pit = true;
  anchorShot(s, ctx);
  assert.equal(s.archive.follow, undefined);
});
