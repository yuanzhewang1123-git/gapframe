import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  referenceURL,
  parseCSV,
  secondsToMs,
  analyze,
  writeStory,
  backwards,
  subtitle,
  signed,
} from '../src/model.mjs';
import { makeWindow, asCSV } from '../tools/window.mjs';
import { auditPair, eligible, archived, shortlist } from '../src/quality.mjs';
import { packVideo } from '../src/mp4.mjs';

const read = (name) => readFileSync(new URL('../samples/' + name + '.csv', import.meta.url), 'utf8');
const sample = parseCSV(read('bay'));
const makeRows = (nums) => nums.map((gap, i) => ({ lap: i + 1, gap }));
const pair = { a: 'AA', b: 'BB' };
const atEnd = (arr) => analyze(makeRows(arr), arr.length - 1);
test('all samples round-trip to the exact millisecond', () => {
  for (const f of ['bay', 'ridge', 'cape']) {
    const pts = parseCSV(read(f));
    assert.deepEqual(parseCSV(asCSV(pts)), pts);
  }
});
test('precision, UTF-8 BOM, CRLF and signed zero', () => {
  assert.deepEqual(parseCSV('\uFEFFlap,gap_s\r\n1,-0\r\n2,+0.001\r\n3,-0.825'), makeRows([0, 1, -825]));
  assert.equal(signed(123), '+' + '0.123');
  assert.equal(signed(-1), '−0.001');
});
test('reject malformed numbers, empty values and HTML', () => {
  for (const v of [null, undefined, '', true, '1s', '-', '1.0001', '2e-4', Infinity, NaN, '<script>']) {
    assert.throws(() => secondsToMs(v));
  }
});
test('no invented lap records on invalid imports', () => {
  for (const s of [
    'lap,x\n1,1\n2,5\n3,1',
    'lap,gap_s\n1,1',
    'lap,gap_s\n1,3\n2,2\n4,1',
    'lap,gap_s\n1,1\n2,1\n2,1',
    'lap,gap_s\n0,1\n1,2\n2,1',
    'lap,gap_s\n1,1,0\n2,3\n3,4',
    'x'.repeat(65537),
  ]) {
    assert.throws(() => parseCSV(s));
  }
});
test('N lap intervals require N+1 observations', () => {
  const a = analyze(sample, 10);
  assert.equal(a.points.length, 11);
  assert.equal(a.start.lap, 38);
  assert.equal(a.end.lap, 48);
  assert.throws(() => analyze(sample, 11));
});
test('last strict lead change wins, a recorded tie is separate', () => {
  assert.equal(atEnd([100, -88, 0, 1, -3, 0, 1]).stories[0].to.lap, 5);
  assert.equal(atEnd([100, 0, -100]).stories[0].kind, 'span');
  assert.equal(atEnd([10, 0, -32]).stories[2].to.lap, 2);
});
test('a 376ms deficit and an 812ms lead make a 1188ms swing', () => {
  const a = analyze(sample, 10),
    story = a.stories[0];
  assert.equal(story.change, 1188);
  const copy = writeStory(pair, a, story, 'en');
  assert.equal(copy.delta, '1.188');
  assert.match(copy.news, /0.376s deficit/);
  assert.match(copy.news, /0.812s lead/);
  assert.ok(!/overtook|passed|tyre/.test(copy.news));
});
test('switching A and B preserves the swing and reverses its sign', () => {
  const a = analyze(sample, 10),
    b = analyze(
      sample.map((p) => ({ ...p, gap: -p.gap })),
      10
    );
  a.stories.forEach((s, i) => assert.equal(s.change, -b.stories[i].change));
});
test('latest tie and zero without invented winner', () => {
  const a = atEnd([0, 0, 0, 0]);
  assert.equal(a.stories[2].to.lap, 4);
  assert.match(writeStory(pair, a, a.stories[2], 'zh').news, /持平/);
});
test('closest at a recorded crossing, not an interpolated zero', () => {
  const a = atEnd([-450, 12, -300, 24]);
  assert.equal(a.stories[2].change, 12);
});
test('voiceover cues and SRT timings agree in both languages', () => {
  for (const f of ['bay', 'ridge', 'cape'])
    for (const n of [3, 5, 10])
      for (const lang of ['zh', 'en']) {
        const a = analyze(parseCSV(read(f)), n);
        for (const story of a.stories) {
          const copy = writeStory(pair, a, story, lang);
          assert.equal(copy.cues.length, 3);
          const srt = subtitle(copy.cues);
          assert.equal(srt.match(/-->/g).length, 3);
          assert.match(srt, /00:00:10,000 --> 00:00:15,000/);
          assert.ok(copy.cues.every((line) => srt.includes(line)));
          assert.doesNotMatch(srt, /NaN|undefined/);
        }
      }
});
test('reverse integration uses the crossing gap, not the first flying lap', () => {
  const pts = backwards(
    [
      { lap: 11, aMs: 86000, bMs: 84000 },
      { lap: 12, aMs: 84000, bMs: 83999 },
    ],
    334
  );
  assert.deepEqual(
    pts.map((x) => x.gap),
    [2335, 335, 334]
  );
});
test('reconstruct 100 seeded synthetic traces in both directions exactly', () => {
  let seed = 113;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed % 5000;
  };
  for (let i = 0; i < 100; i++) {
    const pairs = Array.from({ length: 12 }, (_, j) => ({
      lap: j + 2,
      aMs: 80000 + rnd(),
      bMs: 80000 + rnd(),
    }));
    const gaps = [rnd() - 2500];
    for (const p of pairs) gaps.push(gaps.at(-1) + p.bMs - p.aMs);
    assert.deepEqual(backwards(pairs, gaps.at(-1)), makeRows(gaps));
  }
});
function mock() {
  const results = [3, 17].map((driver_number, i) => ({
    driver_number,
    session_key: 99,
    position: i + 1,
    number_of_laps: 20,
    gap_to_leader: i * 1.25,
  }));
  const laps = results.flatMap((r) =>
    Array.from({ length: 20 }, (_, i) => ({
      ...r,
      lap_number: i + 1,
      lap_duration: 75 + r.position / 10,
    }))
  );
  const control = [{ session_key: 99, lap_number: 20, message: 'CHEQUERED FLAG' }];
  return { first: 3, second: 17, results, laps, control, pit: [] };
}
test('regression: CHEQUERED FLAG must not match RED FLAG', () => {
  const v = auditPair(mock());
  assert.equal(v.rows.length, 11);
  assert.equal(v.rows[0].gap, 250);
});
test('red flag and safety car cause a shorter or rejected window', () => {
  for (const message of ['RED FLAG', 'VIRTUAL SAFETY CAR DEPLOYED', 'VSC ENDING', 'VSC DEPLOYED']) {
    const r = mock();
    r.control.push({ session_key: 99, lap_number: 13, message });
    assert.equal(auditPair(r).rows.length, 6);
    r.control.at(-1).lap_number = 19;
    assert.throws(() => auditPair(r));
  }
});
test('a pit event shortens the window, an out-lap cannot be skipped', () => {
  const r = mock();
  r.pit.push({ driver_number: 3, session_key: 99, lap_number: 13 });
  assert.equal(auditPair(r).rows.length, 6);
  r.laps.at(-2).is_pit_out_lap = true;
  assert.throws(() => auditPair(r));
});
test('penalties and post-race investigations reject affected pairs only', () => {
  for (const suffix of ['WILL BE INVESTIGATED AFTER THE RACE', '5 SECOND TIME PENALTY']) {
    const r = mock();
    const notice = { session_key: 99, lap_number: 20, message: 'CAR 31 ' + suffix };
    r.control.push(notice);
    assert.doesNotThrow(() => auditPair(r));
    notice.message = 'CAR 3 ' + suffix;
    assert.throws(() => auditPair(r), /Penalty|penalty/);
  }
});
test('lap deletions deserve a note, not zero seconds', () => {
  const r = mock();
  r.control.push({ session_key: 99, lap_number: 19, message: 'CAR 3 LAP DELETED' });
  const a = auditPair(r);
  assert.ok(a.warnings.includes('deleted'));
  assert.equal(a.rows.at(-1).gap, 1250);
});
test('no current or cancelled events and a full 30-minute buffer', () => {
  const s = { session_key: 1, session_name: 'Race', date_end: '2026-01-01T15:00:00Z' };
  const t = Date.parse(s.date_end);
  assert.ok(!archived(s, t + 1799999));
  assert.ok(archived(s, t + 1800001));
  assert.ok(!archived({ ...s, is_cancelled: true }, t + 2000000));
});
test('excludes lapped, disqualified and non-finishing cars', () => {
  const { results } = mock();
  for (const change of [
    { dsq: true },
    { dnf: true },
    { dns: true },
    { number_of_laps: 19 },
    { gap_to_leader: '+1 LAP' },
  ]) {
    assert.equal(eligible([results[0], { ...results[1], ...change }]).length, 1);
  }
});
test('mixed session keys, missing laps, duplicates and invalid finish anchors', () => {
  const { laps, results } = mock();
  assert.throws(() => makeWindow(laps, results, 3, 17, 5, 1.24));
  assert.throws(() => makeWindow(laps.slice(0, -1), results, 3, 17, 5, 1.25));
  assert.throws(() => makeWindow(laps.concat(laps.at(-1)), results, 3, 17, 5, 1.25));
  const r = mock();
  r.control[0].session_key = 50;
  assert.throws(() => auditPair(r));
});
test('MP4 has single-track structure, keyframe and presentation-order guards', async () => {
  const f = { index: 0, key: true, data: new Uint8Array([1, 2, 3]) },
    meta = new Uint8Array([4, 5]);
  const blob = packVideo([f], meta, 1920, 1080, 24);
  const buf = Buffer.from(await blob.arrayBuffer());
  for (const label of ['ftyp', 'avcC', 'mdat', 'moov', 'stco', 'tkhd', 'stsz'])
    assert.ok(buf.includes(label));
  assert.equal(buf.readUInt32BE(buf.indexOf('stco') + 12), buf.indexOf('mdat') + 4);
  assert.throws(() => packVideo([{ ...f, key: false }], meta, 1, 1, 24));
  assert.throws(() => packVideo([{ ...f, index: 9 }], meta, 1, 1, 24));
});

test('optional source citations cannot embed code, credentials or Markdown links', () => {
  assert.equal(referenceURL(' https://example.org/pdf#page=7 '), 'https://example.org/pdf#page=7');
  assert.equal(referenceURL(''), '');
  assert.throws(() => referenceURL('javascript:void(0)'));
  assert.throws(() => referenceURL('https://guest:pw@example.org'));
  assert.ok(!referenceURL('https://example.org/x(y)').includes(')'));
});

test('tip selection excludes penalized cars and avoids nonadjacent classifications', () => {
  const data = mock();
  assert.equal(shortlist(data)[0].first, 3);
  data.control.push({ session_key: 99, lap_number: 20, message: 'CAR 3 TIME PENALTY' });
  assert.equal(shortlist(data).length, 0);
  data.control.pop();
  data.results[1].position = 3;
  assert.equal(shortlist(data).length, 0);
});
test('shortlist limits unique pairs, with the leaders first', () => {
  const data = mock();
  for (let i = 3; i <= 9; i++) {
    data.results.push({ ...data.results[0], driver_number: i + 20, position: i, gap_to_leader: i });
    data.laps.push(...data.laps.slice(0, 20).map((r) => ({ ...r, driver_number: i + 20 })));
  }
  const picks = shortlist(data);
  assert.equal(picks.length, 3);
  assert.equal(picks[0].first, 3);
  assert.equal(new Set(picks.map((p) => p.first)).size, 3);
  assert.ok(picks.every((p) => p.analysis.stories[p.story]));
});
test('a full synthetic event produces three distinct shortlist entries', () => {
  const data = JSON.parse(readFileSync(new URL('../samples/race.json', import.meta.url), 'utf8'));
  const picks = shortlist(data);
  assert.equal(picks.length, 3);
  assert.equal(picks[0].analysis.stories[0].kind, 'flip');
  assert.equal(picks[0].analysis.stories[0].change, 1188);
  assert.equal(picks[1].analysis.stories[picks[1].story].kind, 'near');
  assert.equal(picks[1].analysis.stories[picks[1].story].change, 179);
});

test('a stewards note about an earlier safety car does not imply a new deployment', () => {
  const sample = mock();
  sample.control.push({
    session_key: 99,
    lap_number: 19,
    category: 'Other',
    message: 'INCIDENT INVOLVING CAR 12 NOTED - SAFETY CAR INFRINGEMENT',
  });
  assert.equal(auditPair(sample).rows.length, 11);
  sample.control.push({
    session_key: 99,
    lap_number: 19,
    category: 'SafetyCar',
    message: 'VSC DEPLOYED',
  });
  assert.throws(() => auditPair(sample));
});

test('an interrupted advantage cannot be described as staying ahead', () => {
  const a = atEnd([500, -80, 250]);
  const span = a.stories.find((s) => s.kind === 'span');
  assert.equal(writeStory(pair, a, span, 'en').title, 'AA leads at the end of lap 3');
  assert.doesNotMatch(writeStory(pair, a, span, 'zh').title, /仍领先/);
});

test('a repeated closest-lap pitch yields a window story for the remaining pair', () => {
  const fixture = JSON.parse(readFileSync(new URL('../samples/race.json', import.meta.url)));
  const choices = shortlist(fixture);
  assert.deepEqual(
    choices.map((p) => p.analysis.stories[p.story].kind),
    ['flip', 'near', 'span']
  );
});

test('subtitle files have exactly three blocks and one terminating line break', () => {
  assert.match(subtitle(['a', 'b', 'c']), /^1\n[^\n]+\na\n\n2\n[^\n]+\nb\n\n3\n[^\n]+\nc\n$/);
});
