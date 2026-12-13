import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWeekend, strategic } from './events.mjs';
import { parseField, detectField, restoreTrace } from './field.mjs';
import { restoreStops } from './service.mjs';

// Every length below is an integer millisecond. AA starts behind BB.
// The reference car takes 90 seconds per lap. Each fixture states both gaps
// and event signals separately so a missing signal cannot be reconstructed.
function fixture(gaps, { a = [], b = [], passes = [], team = false } = {}) {
  const rows = gaps.flatMap((gap, i) => [
    { lap: i + 1, car: 'AA', elapsed: (i + 1) * 90000 + gap, pit: a.includes(i + 1), flag: 'G' },
    { lap: i + 1, car: 'BB', elapsed: (i + 1) * 90000, pit: b.includes(i + 1), flag: 'G' },
  ]);
  return {
    format: 'gapframe-race-v1',
    race: 'TEST',
    title: 'Harbour',
    laps: gaps.length,
    rows,
    drivers: [
      { code: 'AA', team: 'Red' },
      { code: 'BB', team: team ? 'Red' : 'Ice' },
    ],
    exchanges: passes.map(([at, who]) => ({ at, a: who, b: who === 'AA' ? 'BB' : 'AA' })),
  };
}
const analyse = (data, options) => detectField(parseField(JSON.stringify(data)), options);
const group = (shots, key) => shots.filter((s) => s.trace.group === key);

test('an early stop can lose even when it recovers most of the deficit', () => {
  const data = fixture([1700, 1800, 4500, 21300, 420, 530, 680], { a: [3], b: [4] });
  const shots = analyse(data);
  const pit = group(shots, 'pit');
  assert.equal(pit.length, 1);
  assert.equal(pit[0].kind, 'under');
  assert.equal(pit[0].trace.to, 5);
  assert.deepEqual(pit[0].names, ['AA', 'BB']);
  assert.equal(pit[0].deficit, 1800);
  assert.equal(pit[0].gain, 1380);
  assert.equal(pit[0].rawFirst, -21300);
  assert.equal(strategic(pit[0]).after, -420);
  assert.equal(pit[0].lossKnown, false);
  assert.equal(group(shots, 'pass').length, 0);
  assert.equal(group(shots, 'offset').length, 1);
});
test('compare after the out-lap, never infer pace from pit-lane duration or credit the same move twice', () => {
  const data = fixture([1800, 1400, 3900, 19000, -300, -400, -500], {
    a: [3],
    b: [4],
    passes: [[388000, 'AA']],
  });
  Object.assign(data.rows[4], { pitMs: 22100, atIn: 269000, atOut: 291100 });
  Object.assign(data.rows[7], { pitMs: 26000, atIn: 356000, atOut: 382000 });
  const shots = analyse(data),
    pit = group(shots, 'pit')[0];
  assert.equal(pit.kind, 'under');
  assert.equal(pit.gain, 1700);
  assert.equal(pit.pitAdv, 0);
  assert.equal(strategic(pit).after, 300);
  assert.equal(pit.trace.code, 'exit');
  assert.equal(group(shots, 'pass').length, 0);
  assert.equal(pit.confirmed, false);
  const level = analyse(fixture([1800, 1400, 3900, 19000, 0, 170, 290], { a: [3], b: [4] }));
  assert.equal(strategic(group(level, 'pit')[0]).after, 0);
});
test('a pass later on the out-lap invalidates attribution to pit exit', () => {
  const data = fixture([900, 950, 3800, 18800, -950, -1100, -1200], {
    a: [3],
    b: [4],
    passes: [[414000, 'AA']],
  });
  Object.assign(data.rows[7], { atIn: 359000, atOut: 382000 });
  Object.assign(data.rows[8], { s1: 393000, s2: 425000 });
  Object.assign(data.rows[9], { s1: 392000, s2: 425600 });
  const shots = analyse(data);
  assert.equal(group(shots, 'pit').length, 0);
  assert(shots.some((s) => s.kind === 'review' && s.trace.code === 'mixed'));
});
test('use a verified in-lap sector only when a pass really precedes the stop', () => {
  const data = fixture([-660, -365, 3000, 21500, 19700, -650, -390, -460], {
    a: [3],
    b: [5],
    passes: [
      [191000, 'BB'],
      [475000, 'AA'],
    ],
  });
  Object.assign(data.rows[4], { atIn: 266000, atOut: 291000, s2: 247000 });
  data.rows[5].s2 = 246140;
  Object.assign(data.rows[9], { atIn: 449000, atOut: 472000 });
  const shots = analyse(data),
    pit = group(shots, 'pit')[0];
  assert.equal(pit.kind, 'under');
  assert.equal(pit.deficit, 860);
  assert.equal(pit.trace.base, 'S2');
  assert.equal(strategic(pit).after, 650);
  assert(shots.some((s) => s.trace.code === 'inlap' && s.names[0] === 'BB'));
  delete data.rows[4].s2;
  assert.equal(group(analyse(data), 'pit').length, 0);
});
test('hold out a pending cycle, neutralisations, repeat stops, missing rows and outlying losses', () => {
  const data = fixture([900, 950, 3900, 20800, -600, -620], { a: [3], b: [4] });
  const pending = analyse(fixture([900, 950, 3900, 21600, 21500, 20400], { a: [3] }));
  assert.equal(group(pending, 'offset').length, 1);
  assert.equal(pending.filter((s) => s.kind !== 'review').length, 0);
  for (const f of [
    (d) => (d.rows[7].flag = 'VSC'),
    (d) => d.rows.splice(6, 1),
    (d) => (d.rows[6].pit = true),
    (d) => (d.rows[8].elapsed = 426000),
    (d) => (d.rows[5].pit = true),
    (d) => (d.rows[8].flag = 'PEN'),
    (d) => (d.rows[3].flag = 'UNK'),
    (d) => (d.rows[7].flag = 'RED'),
  ]) {
    const invalid = structuredClone(data);
    f(invalid);
    assert.equal(group(analyse(invalid), 'pit').length, 0);
  }
});
test('a changed running order while stops are offset is separate from an equal-cycle place gain', () => {
  const data = fixture([-910, -800, 1200, 19900, 19000, 18000, 17000], {
    a: [3],
    passes: [[272000, 'BB']],
  });
  const shots = analyse(data);
  assert(group(shots, 'offset').length);
  assert.equal(group(shots, 'pass').length, 0);
  assert.equal(group(shots, 'pit').length, 0);
});
test('persistent crossover requires later readings, and a swap feed is never called verified', () => {
  const data = fixture([620, 412, -250, -620, -655, -760], { passes: [[204000, 'AA']] });
  const s = group(analyse(data), 'pass')[0];
  assert.equal(s.trace.held, 2);
  assert.equal(s.kind, 'pass');
  assert.equal(s.confirmed, false);
  assert.equal(s.observed, 250);
  const weak = fixture([620, 412, -250], { passes: [[204000, 'AA']] });
  assert.equal(group(analyse(weak), 'pass').length, 0);
  const noSource = fixture([620, 412, -250, -620, -655, -760]);
  const change = analyse(noSource).find((s) => s.trace.code === 'order');
  assert.equal(change.kind, 'review');
  assert.equal(change.trace.held, 2);
  data.drivers[1].team = 'Red';
  assert(analyse(data).some((s) => s.trace.code === 'team' && s.kind === 'review'));
});
test('group reciprocal overtakes, split pit cycles and discard timing jitter', () => {
  const trade = fixture([400, 350, -450, 210, 465, 850], {
    passes: [
      [204000, 'AA'],
      [285000, 'BB'],
    ],
  });
  const result = analyse(trade);
  const swaps = group(result, 'exchange');
  assert.equal(swaps.length, 1);
  assert.equal(swaps[0].trace.turns, 2);
  assert.equal(swaps[0].trace.net, false);
  assert.equal(group(result, 'pass').length, 0);
  const sameLap = fixture([400, 350, 450, 210, 465, 850], {
    passes: [
      [205000, 'AA'],
      [214000, 'BB'],
    ],
  });
  const signal = group(analyse(sameLap), 'exchange')[0];
  assert.equal(signal.kind, 'review');
  assert.equal(signal.trace.code, 'signal');
  sameLap.exchanges[1].at = 205065;
  assert.equal(group(analyse(sameLap), 'exchange').length, 0);
  trade.rows[6].pit = true;
  assert.equal(group(analyse(trade), 'exchange').length, 0);
});
test('close battle is sustained proximity without passing at the line', () => {
  const close = analyse(fixture([1500, 880, 500, 490, 670, 1500]));
  const duel = group(close, 'duel');
  assert.equal(duel.length, 1);
  assert.equal(duel[0].trace.from, 2);
  assert.equal(duel[0].trace.to, 5);
  assert.equal(duel[0].trace.closest, 490);
  assert.equal(duel[0].kind, 'chase');
  assert.equal(group(analyse(fixture([1500, 880, 500, 1200, 670, 1500])), 'duel').length, 0);
  assert.equal(group(analyse(fixture([1400, 800, 600, 900, 1200], { a: [3] })), 'duel').length, 0);
});
test('only a genuinely close final crossing can become a finish shot', () => {
  const far = fixture([410, 430, 440, 455]);
  assert.equal(group(analyse(far, { complete: true }), 'finish').length, 0);
  const near = fixture([420, 270, 120, 46]);
  assert.equal(group(analyse(near, { complete: false }), 'finish').length, 0);
  assert.equal(group(analyse(near, { complete: true }), 'finish')[0].gap, 46);
});
test('CSV retains its credited-stop convention and explicit pass signal', () => {
  const shots = detectField(parseField(makeWeekend()), { complete: true });
  const early = shots.find((s) => s.kind === 'under');
  assert.equal(early.trace.to, 20);
  assert.equal(strategic(early).after, 600);
  assert(shots.some((v) => v.kind === 'pass' && v.confirmed && v.lap === 12));
  assert(shots.some((v) => v.kind === 'over' && v.observed === 450));
  assert(shots.some((v) => v.kind === 'review' && v.lap === 39));
});
test('reject mixed sessions, duplicate readings, invalid clocks, invalid drivers and unbounded payloads', () => {
  const base = fixture([600, 900, 920, 2100]);
  for (const f of [
    (d) => d.rows.push(d.rows[0]),
    (d) => (d.rows[0].car = 'XX'),
    (d) => (d.rows[2].elapsed = d.rows[0].elapsed),
    (d) => (d.rows[0].race = 'OTHER'),
    (d) => (d.rows[2].flag = 'N'),
    (d) => (d.rows[0].s2 = 111111),
    (d) => (d.rows[0].elapsed = 90.1),
    (d) => (d.rows[0].pit = 'false'),
    (d) => (d.drivers[0].code = '<i>'),
    (d) => d.exchanges.push({ a: 'AA', b: 'AA', at: 209411 }),
    (d) => d.drivers.push(d.drivers[1]),
    (d) => (d.format = 'not-race'),
    (d) => (d.drivers[1].color = 'url(bad)'),
    (d) => (d.rows[0].position = 3),
    (d) => (d.rows[0].lap = 1001),
  ]) {
    const invalid = structuredClone(base);
    f(invalid);
    assert.throws(() => parseField(JSON.stringify(invalid)));
  }
  assert.throws(() => parseField(' '.repeat(2000001)));
  assert.deepEqual(analyse(base), analyse({ ...base, rows: [...base.rows].reverse() }));
});

test('stationary time is a subset of lane time and missing values stay unknown', () => {
  const base = fixture([1200, 1300, 4000, 22500, -500, -600, -700], { a: [3], b: [4] });
  Object.assign(base.rows[4], { pitMs: 24300, stopMs: 2300, stopSource: 'DHL', tyre: 'MEDIUM' });
  Object.assign(base.rows[7], { pitMs: 25100, stopMs: 2900, stopSource: 'DHL' });
  base.rows[6].tyre = 'HARD';
  const s = group(analyse(base), 'pit')[0];
  assert.equal(s.stops[0].box, 2300);
  assert.equal(s.stops[1].lane, 25100);
  assert.equal(s.stops[0].after, 'HARD');
  assert.equal(s.stops[0].source, 'DHL');
  assert.equal(s.gain, 1800);
  assert.equal(strategic(s).after, 500);
  delete base.rows[4].stopMs;
  assert.equal(group(analyse(base), 'pit')[0].stops[0].box, null);
  base.rows[4].stopMs = 25000;
  assert.throws(() => analyse(base));
});

test('an actual exchange with unequal stop counts stays visible without claiming a net position', () => {
  const race = fixture([-700, -920, 2000, 20000, 300, -500, -800, -1000], {
    a: [3],
    passes: [[462000, 'AA']],
  });
  const rows = analyse(race);
  const onRoad = rows.find((s) => s.trace.code === 'unequal');
  assert.equal(onRoad.trace.group, 'offset');
  assert.equal(onRoad.names[0], 'AA');
  assert.equal(onRoad.trace.turns, 1);
  assert.equal(onRoad.kind, 'review');
  assert.equal(group(rows, 'pass').length, 0);
});
test('a real exchange near an interrupted slow stop is separated from an undercut', () => {
  const data = fixture([700, 600, 3500, 16000, -1800, -1400, -900], { a: [3], b: [4] });
  Object.assign(data.rows[7], { stopMs: 18800, pitMs: 41700 });
  const result = analyse(data);
  assert.equal(group(result, 'pit').length, 0);
  assert(result.some((s) => s.trace.code === 'slow'));
});
test('a long anticorrelated stop cannot be celebrated as a failure with a fabricated duration', () => {
  const d = fixture([750, 830, 3900, 18500, 460, 700], { a: [3], b: [4] });
  d.rows[4].stopMs = 6000;
  d.rows[4].pitMs = 28500;
  const p = group(analyse(d), 'pit')[0];
  assert.equal(p.trace.slow, true);
  assert.equal(p.stops[1].box, null);
});
test('support independent field events in a single import and protect trace on restore', () => {
  const s = analyse(fixture([700, 600, 3500, 16000, -1800, -1400, -900], { a: [3], b: [4] })).find(
    (s) => s.kind === 'under'
  );
  const orig = structuredClone(s.trace);
  assert.deepEqual(restoreTrace(s.trace, s), orig);
  for (const tamper of [
    (v) => (v.proof[0][1] = 50),
    (v) => v.proof[0].push(0),
    (v) => (v.from = 500),
    (v) => (v.group = '<svg>'),
    (v) => (v.post = 4),
  ]) {
    const copy = structuredClone(orig);
    tamper(copy);
    assert.throws(() => restoreTrace(copy, s));
  }
});

test('a same-lap reply needs both sector crossings between the messages and a decisive return', () => {
  const data = fixture([400, 350], {
    passes: [
      [141000, 'AA'],
      [152000, 'BB'],
    ],
  });
  Object.assign(data.rows[2], { s1: 113000, s2: 155100 });
  Object.assign(data.rows[3], { s1: 113500, s2: 155000 });
  const exchange = () => group(analyse(data), 'exchange')[0];
  assert.equal(exchange().kind, 'review');
  data.rows[2].s2 = 144000;
  assert.equal(exchange().kind, 'review'); // BB passed the timing line only after the reply.
  data.rows[3].s2 = 144100;
  const shot = exchange();
  assert.equal(shot.trace.code, 'sector');
  assert.equal(shot.confirmed, false);
  assert.deepEqual(restoreTrace(shot.trace, shot), shot.trace);
  assert.throws(() => restoreTrace({ ...shot.trace, sectorTime: [113000, 113500] }, shot));
  data.rows[2].elapsed = data.rows[3].elapsed;
  assert.equal(exchange()?.kind, 'review');
});

test('an off-cycle change can end adjacent after starting two places apart', () => {
  const data = fixture([1200, 23000, 19000, 1200, -900], { a: [2], passes: [[405000, 'AA']] });
  data.drivers.push({ code: 'CC' });
  for (let l = 1; l <= 5; l++)
    data.rows.push({
      car: 'CC',
      lap: l,
      elapsed: l * 90000 + (l === 5 ? 2000 : 600),
      pit: false,
      flag: 'G',
    });
  const moves = analyse(data).filter((s) => s.lap === 5 && s.names.join('/') === 'AA/BB');
  assert.equal(moves.length, 1);
  assert.equal(moves[0].trace.code, 'unequal');
  assert.equal(moves[0].kind, 'review');
});

test('uncertain pit clocks and a conflicting late move cannot produce a pit win', () => {
  const data = fixture([1200, 4000, 19000, -500], { a: [2], b: [3], passes: [[336000, 'AA']] });
  const second = data.rows[5];
  second.pitMs = 23000;
  assert(analyse(data).some((s) => s.trace.code === 'mixed'));
  delete second.pitMs;
  assert(analyse(data).some((s) => s.trace.code === 'mixed'));
  Object.assign(second, { atIn: 268000, atOut: 291000 });
  data.exchanges[0].at = 297000;
  assert.equal(group(analyse(data), 'pit')[0].trace.code, 'exit');
  data.rows[6].elapsed = 360400;
  assert(!analyse(data).some((s) => s.trace.code === 'exit'));
  Object.assign(second, { atIn: 1000, atOut: 1500 });
  assert.throws(() => analyse(data));
  const between = fixture([1200, 3900, 21500, 20000, -300], {
    a: [2],
    b: [4],
    passes: [[255000, 'AA']],
  });
  between.rows[2].pitMs = 23000;
  between.rows[7].pitMs = 24000;
  assert(analyse(between).some((s) => s.trace.code === 'mixed'));
});

test('an overcut keeps both clocks and provisional margins in the displayed order', () => {
  const data = fixture([-500, 2500, 19000, 400], { a: [2], b: [3] });
  Object.assign(data.rows[2], { pitMs: 24000, stopMs: 3000, stopSource: 'Track/Feed' });
  Object.assign(data.rows[5], { pitMs: 23000, stopMs: 2000, stopSource: 'Track/Feed' });
  const out = analyse(data),
    shot = group(out, 'pit')[0];
  assert.equal(shot.kind, 'over');
  assert.deepEqual(shot.names, ['BB', 'AA']);
  assert.deepEqual(
    shot.stops.map((r) => [r.box, r.lane]),
    [
      [2000, 23000],
      [3000, 24000],
    ]
  );
  assert.equal(shot.rawFirst, 19000);
  assert.equal(group(out, 'offset')[0].rawFirst, -19000);
  assert.equal(shot.observed, 400);
  assert.deepEqual(restoreTrace(shot.trace, shot), shot.trace);
  assert.deepEqual(restoreStops(shot.stops), shot.stops);
});

test('project evidence must agree with the event, driver order, and stop history', () => {
  const pick = (key, d) => group(analyse(d), key)[0];
  const pass = pick('pass', fixture([400, -100, -250, -450], { passes: [[145000, 'AA']] }));
  const exchange = pick(
    'exchange',
    fixture([400, -450, 210], {
      passes: [
        [114000, 'AA'],
        [195000, 'BB'],
      ],
    })
  );
  const duel = pick('duel', fixture([300, 500, 700]));
  const pit = pick('pit', fixture([1200, 4000, 19000, -500], { a: [2], b: [3] }));
  const check = (s, ...changes) => {
    assert.deepEqual(restoreTrace(s.trace, s), s.trace);
    for (const change of changes) {
      const d = structuredClone(s);
      change(d);
      assert.throws(() => restoreTrace(d.trace, d));
    }
  };
  check(
    pass,
    (s) => delete s.observed,
    (s) => (s.trace.held = 1),
    (s) => (s.trace.proof[1][1] = s.trace.proof[1][2] + 100),
    (s) => s.trace.proof[2][4]++,
    (s) => (s.confirmed = true),
    (s) => (s.trace.signals[0] = 100)
  );
  check(
    exchange,
    (s) => s.trace.turnLaps.reverse(),
    (s) => (s.observed = 500),
    (s) => (s.trace.code = 'line'),
    (s) => (s.move = 'held')
  );
  check(
    duel,
    (s) => (s.observed = 100),
    (s) => (s.trace.proof[0][3] = 1),
    (s) => (s.trace.proof[1][6] = 4)
  );
  check(
    pit,
    (s) => s.trace.proof.forEach((r) => (r[3] = 0)),
    (s) => (s.trace.code = 'behind'),
    (s) => (s.confirmed = true)
  );
  for (const s of detectField(parseField(makeWeekend()), { complete: true }).filter(
    (v) => v.kind !== 'review'
  ))
    check(s);
});

test('an off-cycle pass can regain the original place after an extra stop without a net gain', () => {
  const data = fixture([-700, -500, 5200, 16100, 430, -620, -2100, -3800, -22000], {
    a: [3],
    b: [8],
    passes: [[470000, 'AA']],
  });
  const moves = group(analyse(data), 'offset');
  const swap = moves.find((s) => s.trace.code === 'unequal');
  assert.equal(swap.kind, 'review');
  const cycle = swap.trace.cycle;
  assert.equal(cycle.direct, true);
  assert.deepEqual(cycle.before, { lap: 2, delta: 500, a: 0, b: 0 });
  assert.deepEqual(cycle.during, { lap: 6, delta: 620, a: 1, b: 0 });
  assert.deepEqual(cycle.after, { lap: 9, delta: 22000, a: 1, b: 1 });
  assert.equal(cycle.verdict, 'restored');
  assert.equal(group(analyse(data), 'pass').length, 0);
  const early = moves.find((s) => s.trace.code === 'settled');
  assert.equal(early.trace.cycle.during.b, 0, 'a pit-entry marker is distinct from a completed service');
  assert.equal(early.trace.cycle.during.lap, 8);
});
test('temporary leads, lasting flips, and cycles interrupted by flags are labelled separately', () => {
  const swapped = fixture([700, 500, 5200, 16100, 430, -620, -2100, -3800, -22000], {
    a: [3],
    b: [8],
    passes: [[470000, 'AA']],
  });
  const lookup = (data) =>
    group(analyse(data), 'offset').find((s) => s.trace.code === 'unequal').trace.cycle;
  assert.equal(lookup(swapped).verdict, 'changed');
  const short = fixture([700, 500, 230, 430, 350, -620, -2100, 1800, 17300], {
    b: [3],
    a: [8],
    passes: [[470000, 'AA']],
  });
  assert.equal(lookup(short).verdict, 'temporary');
  assert.equal(lookup(short).during.a, 0);
  assert.equal(lookup(short).during.b, 1);
  short.rows[13].flag = 'SC';
  assert.equal(lookup(short).after, null);
  assert.equal(lookup(short).verdict, 'open');
});
