import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeRace } from './import-race.mjs';

const options = { year: 2024, round: 3, session: 11 };
const date = '2024-01-10';
const at = (ms) => new Date(Date.parse(date + 'T12:00Z') + ms).toISOString();
const control = (ms, message, data = {}) => ({ session_key: 11, date: at(ms), message, ...data });

// Two fictional cars. Recorded lap-one durations are wrong and the second car
// is lapped. The two estimates of lights out differ by 200 ms.
function fixture() {
  const race = {
    season: '2024',
    round: '3',
    date,
    raceName: 'Harbor',
    Results: [],
    Laps: [],
    PitStops: [],
  };
  const feeds = {
    race,
    sessions: [
      {
        session_name: 'Race',
        year: 2024,
        date_start: at(-180000),
        date_end: at(360000),
        gmt_offset: '01:00:00',
      },
    ],
    drivers: [],
    laps: [],
    position: [],
    pit: [],
    stints: [],
    session_result: [],
    overtakes: [],
    race_control: [control(-400, 'SESSION STARTED'), control(240001, 'SESSION FINISHED')],
  };
  for (const [number, code, laps, first, finish] of [
    [7, 'ICE', 4, '1:00.001', '240001'],
    [9, 'ASH', 3, '1:01.200', '251200'],
  ]) {
    const position = number === 7 ? 1 : 2;
    race.Results.push({
      number: String(number),
      Driver: { code, driverId: code.toLowerCase(), permanentNumber: '99' },
      position: String(position),
      laps: String(laps),
      Time: { millis: finish },
    });
    feeds.drivers.push({
      driver_number: number,
      name_acronym: code,
      team_name: code,
      team_colour: 'aacc00',
    });
    feeds.session_result.push({
      driver_number: number,
      position,
      number_of_laps: laps,
      gap_to_leader: number === 7 ? 0 : '+1 LAP',
      duration: number === 7 ? 240.001 : null,
    });
    feeds.position.push({ driver_number: number, position, date: at(-1000) });
    for (let lap = 1; lap <= laps; lap++) {
      const time = lap === 1 ? first : number === 7 ? '1:00.000' : '1:35.000';
      race.Laps[lap - 1] ??= { number: String(lap), Timings: [] };
      race.Laps[lap - 1].Timings.push({
        driverId: code.toLowerCase(),
        position: String(position),
        time,
      });
      const start = number === 7 ? 59901 + 60000 * (lap - 2) : 61300 + 95000 * (lap - 2);
      feeds.laps.push({
        driver_number: number,
        lap_number: lap,
        date_start: at(lap === 1 ? -400 : start),
        lap_duration: lap === 1 ? 61.999 : number === 7 ? 60 : 95,
      });
    }
  }
  for (const list of Object.values(feeds)) {
    if (Array.isArray(list)) for (const row of list) row.session_key = 11;
  }
  return feeds;
}

test('sums every Jolpica lap in integer ms, including lap one, and leaves a lapped car short', () => {
  const data = fixture();
  data.race.Laps.reverse();
  data.race.Laps[2].Timings[0].position = null;
  const result = normalizeRace(options, data);
  assert.equal(result.format, 'gapframe-race-v1');
  assert.equal(result.race, 'r2024-03');
  assert.deepEqual(result.drivers[0], { code: 'ICE', number: 7, team: 'ICE', color: 'AACC00' });
  assert.deepEqual(
    result.rows.map((r) => [r.lap, r.car, r.elapsed, r.position]),
    [
      [1, 'ICE', 60001, 1],
      [1, 'ASH', 61200, 2],
      [2, 'ICE', 120001, null],
      [2, 'ASH', 156200, 2],
      [3, 'ICE', 180001, 1],
      [3, 'ASH', 251200, 2],
      [4, 'ICE', 240001, 1],
    ]
  );
  assert.equal(result.laps, 4);
  assert.ok(result.rows.every((row) => !row.pit && row.flag === 'G'));
});

test('rejects ambiguous driver identity, incomplete lap sequences and mixed sessions', () => {
  const broken = (change, pattern) => {
    const data = fixture();
    change(data);
    assert.throws(() => normalizeRace(options, data), pattern);
  };
  broken((d) => d.race.Laps[1].Timings.pop(), /missing.*ASH|ASH.*missing/i);
  broken((d) => d.race.Laps[1].Timings.push(d.race.Laps[1].Timings[0]), /duplicate/i);
  broken((d) => (d.race.Laps[1].Timings[0].time = '1:60.000'), /duration/i);
  broken((d) => (d.race.Results[0].number = '9'), /driver/i);
  broken((d) => (d.sessions[0].session_name = 'Sprint'), /session/i);
  broken((d) => (d.race.round = '4'), /round/i);
  broken((d) => (d.laps[0].session_key = 12), /session/i);
});

test('keeps cumulative sector crossings only with three valid sectors and two matching totals', () => {
  const data = fixture();
  for (const lap of data.laps) {
    Object.assign(lap, { duration_sector_1: 20.001, duration_sector_2: 18, duration_sector_3: 22.001 });
  }
  data.laps[2].duration_sector_3 = 22.002; // 3 ms residual
  data.laps[3].lap_duration = 59.997; // source lap off by 3 ms
  Object.assign(data.laps[5], { duration_sector_1: null, duration_sector_3: 77 });
  Object.assign(data.laps[6], { duration_sector_1: -1, duration_sector_3: 78 });
  const result = normalizeRace(options, data);
  assert.deepEqual(
    result.rows.filter((r) => 's1' in r || 's2' in r).map((r) => [r.car, r.lap, r.s1, r.s2]),
    [['ICE', 2, 80002, 98002]]
  );
  assert.equal(result.rows.at(-1).elapsed, 240001);
});

test('uses the median lap-two clock and keeps raw swaps only while both cars are racing', () => {
  const data = fixture();
  data.overtakes = [240002, 62500, -1, 61000].map((ms) => ({
    session_key: 11,
    date: at(ms),
    position: 1,
    overtaking_driver_number: 9,
    overtaken_driver_number: 7,
  }));
  const result = normalizeRace(options, data);
  assert.deepEqual(result.exchanges, [
    { a: 'ASH', b: 'ICE', at: 61000, position: 1 },
    { a: 'ASH', b: 'ICE', at: 62500, position: 1 },
  ]);
  assert.match(result.warnings.join(' '), /200 ms/);
  data.laps[1].date_start = at(50000);
  assert.throws(() => normalizeRace(options, data), /clock/i);
});

function pitFixture() {
  const data = fixture();
  data.race.PitStops.push({ driverId: 'ash', lap: '2', duration: '1:04.320', time: '13:02:30' });
  data.pit.push({
    session_key: 11,
    driver_number: 9,
    lap_number: 2,
    date: at(214900),
    lane_duration: 64.3,
    stop_duration: 2.52,
  });
  data.laps[6].is_pit_out_lap = true;
  data.stints = ['SOFT', 'HARD'].map((compound, i) => ({
    session_key: 11,
    driver_number: 9,
    lap_start: i ? 3 : 1,
    lap_end: i ? 3 : 2,
    compound,
  }));
  return data;
}

test('marks pit entry on the in-lap, separates stationary time and checks the inferred interval', () => {
  const result = normalizeRace(options, pitFixture());
  const rows = result.rows.filter((r) => r.car === 'ASH');
  assert.deepEqual(
    rows.map((r) => [r.pit, r.tyre]),
    [
      [false, 'SOFT'],
      [true, 'SOFT'],
      [false, 'HARD'],
    ]
  );
  const { pitMs, stopMs, atIn, atOut } = rows[1];
  assert.deepEqual([pitMs, stopMs, atIn, atOut], [64320, 2520, 150580, 214900]);
  assert.ok(!('pitMs' in rows[2]));
});

test('withholds uncorroborated pit timestamps and absent stationary times', () => {
  const data = pitFixture();
  data.pit[0].date = at(204990);
  data.pit[0].stop_duration = null;
  const race = normalizeRace(options, data);
  const entry = race.rows.find((r) => r.pit);
  assert.match(race.warnings.join(' '), /pit.*ASH L2/i);
  assert.equal(entry?.pitMs, 64320);
  assert.ok(!('atIn' in entry || 'atOut' in entry || 'stopMs' in entry));
  data.race.PitStops = [];
  const fallback = normalizeRace(options, data);
  assert.equal(fallback.rows.find((r) => r.pit)?.pitMs, 64300);
  assert.match(fallback.warnings.join(' '), /one feed.*ASH L2/i);
});

test('sector clears and pit exit lights cannot end a whole-track neutralization', () => {
  const data = fixture();
  data.race_control.push(
    control(7000, 'YELLOW', { flag: 'YELLOW', scope: 'Sector', sector: 2 }),
    control(12000, 'CLEAR', { flag: 'CLEAR', scope: 'Sector', sector: 2 }),
    control(62000, 'VIRTUAL SAFETY CAR DEPLOYED'),
    control(76000, 'VIRTUAL SAFETY CAR ENDING'),
    control(80000, 'GREEN LIGHT - PIT EXIT OPEN', { flag: 'GREEN', scope: 'Track' }),
    control(84000, 'CLEAR', { flag: 'CLEAR', scope: 'Sector', sector: 1 }),
    control(123000, 'TRACK CLEAR', { flag: 'CLEAR', scope: 'Track' }),
    control(190000, 'SAFETY CAR DEPLOYED'),
    control(200000, 'SAFETY CAR IN THIS LAP')
  );
  const result = normalizeRace(options, data);
  const ice = result.rows.filter((r) => r.car === 'ICE');
  assert.deepEqual(
    ice.map((r) => r.flag),
    ['G', 'VSC', 'VSC', 'SC']
  );
  assert.deepEqual(
    ice.map((r) => !!r.localYellow),
    [true, false, false, false]
  );
  assert.deepEqual(
    result.rows.filter((r) => r.car === 'ASH').map((r) => r.flag),
    ['G', 'VSC', 'SC']
  );
});

test('red and track yellow cover affected crossings and absent race control stays unknown', () => {
  const data = fixture();
  data.race_control.push(
    control(35000, 'YELLOW', { flag: 'YELLOW', scope: 'Track' }),
    control(96000, 'RED FLAG', { flag: 'RED', scope: 'Track' }),
    control(138000, 'TRACK CLEAR', { flag: 'CLEAR', scope: 'Track' })
  );
  const ice = normalizeRace(options, data).rows.filter((r) => r.car === 'ICE');
  assert.deepEqual(
    ice.map((r) => r.flag),
    ['Y', 'RED', 'RED', 'G']
  );
  data.race_control = [];
  assert.ok(normalizeRace(options, data).rows.every((r) => r.flag === 'UNK'));
});

test('classifications and penalty messages never change raw crossing times', () => {
  const data = fixture();
  data.race_control.push(control(75000, 'FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 9 (ASH)'));
  data.race.Results[1].Time.millis = '256200';
  data.session_result[0].number_of_laps = 3;
  data.session_result[0].gap_to_leader = 1;
  data.position[0].position = 2;
  const { rows, warnings } = normalizeRace(options, data);
  const ash = rows.filter((r) => r.car === 'ASH');
  assert.deepEqual(
    ash.map((r) => r.flag),
    ['G', 'PEN', 'PEN']
  );
  assert.equal(ash.at(-1).elapsed, 251200);
  const notes = warnings.join(' ');
  assert.match(notes, /ASH.*5000 ms/i);
  assert.match(notes, /ICE.*lap count/i);
  assert.match(notes, /ICE.*gap/i);
  assert.match(notes, /ICE.*position/i);
});

test('a deleted lap remains part of the race clock and an investigation is not a penalty', () => {
  const data = fixture();
  data.race_control.push(
    control(70000, 'CAR 7 (ICE) TIME 1:00.001 DELETED - TRACK LIMITS AT TURN 1 LAP 1'),
    control(90000, 'CAR 7 (ICE) UNDER INVESTIGATION - FAILING TO SERVE TIME PENALTY CORRECTLY')
  );
  data.session_result[1].duration = 251.202;
  const { rows, warnings } = normalizeRace(options, data);
  assert.equal(rows[0].elapsed, 60001);
  assert.ok(rows.filter((r) => r.car === 'ICE').every((r) => r.flag === 'G'));
  assert.match(warnings.join(' '), /ASH.*duration/i);
});

const script = fileURLToPath(new URL('./import-race.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

function cacheFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'race-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cache = join(dir, '2024-3-11');
  const out = join(dir, 'result.json');
  mkdirSync(cache);
  const save = (key, object) => writeFileSync(join(cache, key + '.json'), JSON.stringify(object));
  const { race, ...feeds } = pitFixture();
  for (const [key, data] of Object.entries(feeds)) save('openf1-' + key, data);
  const { Results, Laps, PitStops, ...meta } = race;
  const page = (endpoint, offset, total, values) =>
    save('jolpica-' + endpoint + '-' + offset, {
      MRData: {
        limit: '3',
        offset: String(offset),
        total: String(total),
        RaceTable: { season: '2024', round: '3', Races: [{ ...meta, ...values }] },
      },
    });
  page('results', 0, 2, { Results });
  page('pitstops', 0, 1, { PitStops });
  page('laps', 0, 7, { Laps: [Laps[0], { number: '2', Timings: [Laps[1].Timings[0]] }] });
  page('laps', 3, 7, { Laps: [{ number: '2', Timings: [Laps[1].Timings[1]] }, Laps[2]] });
  page('laps', 6, 7, { Laps: [Laps[3]] });
  const args = ['--year', '2024', '--round', '3', '--session', '11', '--cache', dir, '--offline'];
  return { cache, out, args, save };
}

test('offline CLI handles a page boundary inside a lap and never overwrites different content', (t) => {
  const { out, args } = cacheFixture(t);
  const result = run(...args, '--out', out);
  assert.equal(result.status, 0, result.stderr);
  const race = JSON.parse(readFileSync(out, 'utf8'));
  assert.equal(race.rows.length, 7);
  assert.equal(race.rows.find((r) => r.pit).elapsed, 156200);
  assert.equal(race.session, 11);
  writeFileSync(out, 'keep this file');
  assert.notEqual(run(...args, '--out', out).status, 0);
  assert.equal(readFileSync(out, 'utf8'), 'keep this file');
});

test('offline mode fails on missing or inconsistent cached pages and writes no partial output', (t) => {
  const { args, out, cache, save } = cacheFixture(t);
  rmSync(join(cache, 'jolpica-laps-3.json'));
  assert.match(run(...args, '--out', out).stderr, /offline.*jolpica-laps-3/i);
  save('jolpica-laps-3', { MRData: { total: '8', offset: '0' } });
  assert.match(run(...args, '--out', out).stderr, /page|offset/i);
  assert.throws(() => readFileSync(out), { code: 'ENOENT' });
});

test('CLI documents its options and rejects unsafe destinations and invalid identifiers', (t) => {
  const { args, out } = cacheFixture(t);
  assert.match(run('--help').stdout, /--session.*--out/s);
  assert.match(run(...args, '--out', 'example.json').stderr, /absolute/i);
  assert.match(run(...args, '--out', script).stderr, /outside/i);
  assert.match(run(...args, '--year', '2024.5', '--out', out).stderr, /year/i);
});

function supplement(t, csv, retainOpen = false) {
  const { args, out, cache, save } = cacheFixture(t);
  if (!retainOpen) {
    const pits = pitFixture().pit;
    pits[0].stop_duration = null;
    save('openf1-pit', pits);
  }
  const file = join(cache, 'stops.csv');
  writeFileSync(file, csv);
  const result = run(...args, '--out', out, '--stops', file);
  return { result, out };
}

test('CSV supplements stationary time with a short source while keeping the lane record intact', (t) => {
  const { result, out } = supplement(t, '\ufeffcar,lap,stop_ms,source\r\nASH,2,2415,DHL\r\n');
  assert.equal(result.status, 0, result.stderr);
  const row = JSON.parse(readFileSync(out)).rows.find((r) => r.pit);
  assert.deepEqual([row.stopMs, row.stopSource, row.pitMs], [2415, 'DHL', 64320]);
  assert.equal(normalizeRace(options, pitFixture()).rows.find((r) => r.pit).stopSource, 'OpenF1');
});

test('CSV rejects duplicates, conflicts, unsafe source labels, non-stops and impossible times', (t) => {
  const header = 'car,lap,stop_ms,source\n';
  for (const [csv, pattern, existing] of [
    ['ash,lap,stop_ms,source\nASH,2,2415,DHL', /header/i],
    [header + 'ASH,2,2000,Team\nASH,2,2000,DHL', /duplicate/i],
    [header + 'ASH,2,2400,Team', /conflict/i, true],
    [header + 'ASH,2,2400,<script>', /source/i],
    [header + 'ASH,3,2400,Team', /pit entry/i],
    [header + 'ASH,2,64321,Team', /lane/i],
    [header + 'ASH,2,2.4,Team', /stop_ms/i],
    [header + 'ASH,2,0,Team', /stop_ms/i],
  ]) {
    const { result, out } = supplement(t, csv, existing);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, pattern);
    assert.throws(() => readFileSync(out), { code: 'ENOENT' });
  }
});

test('zero-lap retirements have no invented crossing or rowless driver in the editor', () => {
  const data = fixture();
  data.race.Results.push({
    Driver: { code: 'SUN', driverId: 'sun' },
    number: '3',
    position: '3',
    laps: '0',
  });
  data.drivers.push({
    driver_number: 3,
    name_acronym: 'SUN',
    team_name: 'Sun',
    team_colour: 'ffffff',
    session_key: 11,
  });
  data.overtakes.push({
    session_key: 11,
    date: at(350),
    position: 3,
    overtaking_driver_number: 9,
    overtaken_driver_number: 7,
  });
  const result = normalizeRace(options, data);
  assert.deepEqual(
    result.drivers.map((d) => d.code),
    ['ICE', 'ASH']
  );
  assert.match(result.warnings.join(' '), /SUN.*no completed/i);
  assert.equal(result.rows.length, 7);
  assert.equal(result.exchanges[0].position, null);
});

test('pit intervals longer than the editor limit are omitted with a specific warning', () => {
  const data = pitFixture();
  data.race.PitStops[0].duration = '31:04.320';
  data.pit[0].lane_duration = 1864.32;
  data.race_control.push(control(70000, 'RED FLAG', { flag: 'RED', scope: 'Track' }));
  const race = normalizeRace(options, data);
  const row = race.rows.find((r) => r.pit);
  assert.equal(row.flag, 'RED');
  assert.equal(row.pitMs, undefined);
  assert.equal(row.stopMs, 2520);
  assert.match(race.warnings.join(' '), /ASH L2.*lane/i);
});

test('absent pit feed on a known out-lap blocks both affected laps from green comparisons', () => {
  const data = pitFixture();
  data.race.PitStops = [];
  data.pit = [];
  const race = normalizeRace(options, data);
  const ash = race.rows.filter((r) => r.car === 'ASH');
  assert.deepEqual(
    ash.map((x) => x.flag),
    ['G', 'UNK', 'UNK']
  );
  assert.match(race.warnings.join(' '), /ASH.*out-lap/i);
});

test('declines a current session and marks a truncated control feed unknown', () => {
  const data = fixture();
  data.sessions[0].date_end = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  assert.throws(() => normalizeRace(options, data), /historical|completed/i);
  const partial = fixture();
  partial.race_control.pop();
  assert.ok(normalizeRace(options, partial).rows.every((r) => r.flag === 'UNK'));
});

test('VSC abbreviations, text-only red flags and penalty notices are anchored to event times', () => {
  const data = pitFixture();
  data.race_control.push(
    control(10000, 'VSC DEPLOYED'),
    control(23000, 'TRACK CLEAR', { flag: 'CLEAR', scope: 'Track' }),
    control(70000, '5 SECOND TIME PENALTY FOR CAR 9 (ASH)'),
    control(200000, 'RED FLAG')
  );
  const { rows } = normalizeRace(options, data);
  assert.deepEqual(
    rows.filter((r) => r.car === 'ICE').map((r) => r.flag),
    ['VSC', 'G', 'G', 'RED']
  );
  assert.deepEqual(
    rows.filter((r) => r.car === 'ASH').map((r) => r.flag),
    ['VSC', 'PEN', 'RED']
  );
});

test('an explicit multi-car penalty marks listed drivers and the next pit/out-lap', () => {
  const data = pitFixture();
  data.race_control.push(
    control(25000, 'FIA STEWARDS: 5 SECOND TIME PENALTY FOR CARS 7 AND 9 - TURN 2')
  );
  const { rows } = normalizeRace(options, data);
  assert.deepEqual(
    rows.filter((r) => r.car === 'ICE').map((r) => r.flag),
    ['PEN', 'G', 'G', 'G']
  );
  assert.deepEqual(
    rows.filter((r) => r.car === 'ASH').map((r) => r.flag),
    ['PEN', 'PEN', 'PEN']
  );
});
test('year and round resolve one archived race and can create an offline studio copy', (t) => {
  const { cache, out, args } = cacheFixture(t);
  const dir = join(cache, '..', 'lookup', '2024-3');
  mkdirSync(dir, { recursive: true });
  const results = readFileSync(join(cache, 'jolpica-results-0.json'), 'utf8');
  const sessions = JSON.parse(readFileSync(join(cache, 'openf1-sessions.json')));
  writeFileSync(join(dir, 'jolpica-results-0.json'), results);
  const schedule = join(dir, 'openf1-season.json');
  writeFileSync(
    schedule,
    JSON.stringify([{ ...sessions[0], session_key: 15, session_name: 'Sprint' }, ...sessions])
  );
  const file = join(cache, '..', 'private.html');
  const flags = args.filter((x) => !['--session', '11'].includes(x));
  const result = run(...flags, '--out', out, '--studio', file);
  assert.equal(result.status, 0, result.stderr);
  const html = readFileSync(file, 'utf8'),
    doc = JSON.parse(readFileSync(out, 'utf8'));
  assert.equal(doc.session, 11);
  const match = html.match(/<script id="gf-session" type="application\/json">([^<]*)<\/script>/);
  assert.deepEqual(JSON.parse(match[1]), doc);
  assert.match(result.stdout, /stationary/);
  assert.match(run(...flags, '--out', out + '2', '--studio', file).stderr, /exists/);
  writeFileSync(schedule, JSON.stringify([...sessions, { ...sessions[0], session_key: 18 }]));
  assert.match(run(...flags, '--out', out + '2').stderr, /unique|ambiguous/i);
});
test('embedded JSON cannot terminate the data script or modify the replacement text', async () => {
  const { embedTiming } = await import('./import-race.mjs');
  const data = { title: '</script><script>alert(1)</script>&$&', id: 5 };
  const html = embedTiming('<html><head></head><body></body></html>', data);
  assert.equal(html.match(/<script/g).length, 1);
  assert.deepEqual(JSON.parse(html.match(/application\/json">([^<]+)/)[1]), data);
  assert.throws(() => embedTiming(html, data));
});
