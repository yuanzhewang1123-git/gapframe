// Local, historical import only. Browser builds have no dependency on this module.
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parseField, detectField } from '../source/field.mjs';

const endpoints = [
  'sessions',
  'drivers',
  'laps',
  'pit',
  'stints',
  'overtakes',
  'race_control',
  'session_result',
  'position',
];

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function integer(value, label, min = 1) {
  check(/^\d+$/.test(value) && Number.isSafeInteger(+value) && +value >= min, 'Invalid ' + label);
  return +value;
}

// Jolpica uses [h:]m:ss.sss for laps and sometimes just ss.sss for the pit lane.
function duration(text) {
  const m = /^(?:(?:(\d+):)?(\d+):)?(\d+)(?:\.(\d{1,3}))?$/.exec(text);
  check(m && (m[1] == null || +m[2] < 60) && (m[2] == null || +m[3] < 60), 'Invalid duration ' + text);
  const seconds = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3]);
  return integer(seconds * 1000 + Number((m[4] ?? '').padEnd(3, '0')), 'duration');
}

const secondsMs = (n) => (Number.isFinite(n) ? Math.round(1000 * n) : null);
const key = (number, lap) => number + '/' + lap;
const byLap = (x) => key(x.driver_number, x.lap_number);
const editorTimeLimit = 1800000;
const positionInField = (n, size) => (Number.isInteger(n) && n >= 1 && n <= size ? n : null);

function index(list, getKey, label) {
  const map = new Map();
  for (const item of list) {
    const id = getKey(item);
    check(id != null && !map.has(id), 'Missing or duplicate ' + label + ' ' + id);
    map.set(id, item);
  }
  return map;
}

function checkArchive({ year, session }, sessions) {
  const event = sessions?.[0];
  check(
    sessions?.length === 1 &&
      event.session_key === session &&
      event.year === year &&
      event.session_name === 'Race' &&
      !event.is_cancelled,
    'Wrong or cancelled race session'
  );
  check(
    Date.parse(event.date_end) + 30 * 60 * 1000 < Date.now(),
    'Use a completed historical session at least 30 minutes after its end'
  );
}

function checkSession({ year, round, session }, feeds) {
  const { race, sessions } = feeds;
  checkArchive({ year, session }, sessions);
  check(+race.season === year && +race.round === round, 'Jolpica year or round mismatch');
  for (const endpoint of endpoints) {
    check(
      Array.isArray(feeds[endpoint]) && feeds[endpoint].every((x) => x.session_key === session),
      'Invalid OpenF1 session data for ' + endpoint
    );
  }
  check(sessions[0].date_start.slice(0, 10) === race.date, 'Wrong race session date');
}

function addSectors(row, reading, lapMs) {
  if (row.lap === 1 || !reading) return;
  const [a, b, c] = [1, 2, 3].map((i) => secondsMs(reading['duration_sector_' + i]));
  if (
    a > 0 &&
    b > 0 &&
    c > 0 &&
    a + b < lapMs &&
    Math.abs(secondsMs(reading.lap_duration) - lapMs) <= 2 &&
    Math.abs(a + b + c - lapMs) <= 2
  ) {
    row.s1 = row.elapsed - lapMs + a;
    row.s2 = row.s1 + b;
  }
}

function raceClock(lines, sourceLaps, warnings) {
  const starts = [];
  for (const [number, rows] of lines) {
    const date = Date.parse(sourceLaps.get(key(number, 2))?.date_start);
    if (rows.length && Number.isFinite(date)) starts.push(date - rows[0].elapsed);
  }
  const median = (a) =>
    Math.round((a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2);
  starts.sort((a, b) => a - b);
  const center = median(starts);
  const agreed = starts.filter((t) => Math.abs(t - center) <= 1000);
  check(agreed.length >= 2 && agreed.length > starts.length / 2, 'Cannot align the OpenF1 clock');
  const start = median(agreed);
  warnings.push(
    'Estimated OpenF1 clock origin ' +
      new Date(start).toISOString() +
      ' from ' +
      agreed.length +
      '/' +
      starts.length +
      ' lap-two anchors, spread ' +
      (agreed.at(-1) - agreed[0]) +
      ' ms. Pit and exchange timestamps are approximate.'
  );
  return start;
}

function exchanges(list, lines, start, warnings) {
  const swaps = [];
  for (const x of list) {
    const a = lines.get(x.overtaking_driver_number)?.at(-1);
    const b = lines.get(x.overtaken_driver_number)?.at(-1);
    const at = Date.parse(x.date) - start;
    if (a && b && a !== b && at >= 0 && at <= Math.min(a.elapsed, b.elapsed)) {
      swaps.push({ a: a.car, b: b.car, at, position: positionInField(x.position, lines.size) });
    }
  }
  warnings.push('OpenF1 swaps can include pit stops and rulings. The feed may be incomplete.');
  if (list.length > swaps.length)
    warnings.push(
      list.length -
        swaps.length +
        ' swaps outside the shared timing window or without valid participants were omitted.'
    );
  return swaps.sort((a, b) => a.at - b.at);
}

// The OpenF1 date has no documented entry/exit meaning. Only use it as exit
// when two independent checks agree, including the local Jolpica entry clock.
function pitWindow(row, pit, stop, event, start) {
  const offset = event.gmt_offset?.match(/^([+-]?\d\d:\d\d)/)?.[1];
  if (!offset || !stop?.time || !row.pitMs || !pit?.date) return;
  const zone = /^[+-]/.test(offset) ? offset : '+' + offset;
  const local = Date.parse(event.date_start.slice(0, 10) + 'T' + stop.time + zone);
  const exit = Date.parse(pit.date);
  const entry = exit - row.pitMs;
  const delta = entry - local;
  const clockError = Math.abs(delta - Math.round(delta / 86400000) * 86400000);
  if (
    clockError <= 2000 &&
    entry >= start &&
    entry - start <= row.elapsed &&
    row.elapsed <= exit - start
  ) {
    row.atIn = entry - start;
    row.atOut = exit - start;
  }
}

function addStops(feeds, results, lines, start, warnings) {
  const pits = index(feeds.pit, byLap, 'OpenF1 pit entry');
  const stops = index(
    feeds.race.PitStops,
    (s) => key(integer(results.get(s.driverId)?.number, 'pit driver'), integer(s.lap, 'pit lap')),
    'pit entry'
  );
  const unmatched = [],
    uncertain = [];
  for (const [number, rows] of lines) {
    const stints = feeds.stints.filter((s) => s.driver_number === number);
    for (const row of rows) {
      const st = stints.filter((s) => s.lap_start <= row.lap && row.lap <= s.lap_end);
      if (st.length === 1 && st[0].compound) row.tyre = st[0].compound;
      const id = key(number, row.lap);
      const pit = pits.get(id),
        stop = stops.get(id);
      if (!pit && !stop) continue;
      row.pit = true;
      const label = row.car + ' L' + row.lap;
      if (!pit || !stop) unmatched.push(label);
      const lane = secondsMs(pit?.lane_duration ?? pit?.pit_duration);
      const pitMs = stop?.duration ? duration(stop.duration) : lane;
      const stopMs = secondsMs(pit?.stop_duration);
      if (pitMs > 0 && pitMs <= editorTimeLimit) row.pitMs = pitMs;
      if (pitMs > editorTimeLimit)
        warnings.push(
          row.car + ' L' + row.lap + ' lane duration exceeds 30 minutes. Check for a suspension.'
        );
      if (stopMs > 0 && stopMs <= editorTimeLimit && (!pitMs || stopMs <= pitMs)) {
        row.stopMs = stopMs;
        row.stopSource = 'OpenF1';
      }
      if (!lane || Math.abs(lane - pitMs) <= 250) pitWindow(row, pit, stop, feeds.sessions[0], start);
      if (row.atOut == null) uncertain.push(label);
      pits.delete(id);
      stops.delete(id);
    }
  }
  for (const [items, note] of [
    [unmatched, 'Only one feed reported pit entry for '],
    [uncertain, 'Could not verify pit entry and exit timestamps for '],
  ]) {
    for (let i = 0; i < items.length; i += 15)
      warnings.push(note + items.slice(i, i + 15).join(', ') + '.');
  }
  if (pits.size || stops.size) warnings.push('Pit records without a completed crossing were omitted.');
  for (const lap of feeds.laps) {
    if (!lap.is_pit_out_lap || lap.lap_number < 2) continue;
    const rows = lines.get(lap.driver_number);
    const entry = rows?.[lap.lap_number - 2];
    if (!entry || entry.pit) continue;
    entry.flag = 'UNK';
    if (rows[entry.lap]) rows[entry.lap].flag = 'UNK';
    warnings.push(entry.car + ' L' + lap.lap_number + ' out-lap without a matching pit entry.');
  }
}

function flagLaps(control, lines, start, warnings) {
  const windows = [],
    active = new Map(),
    penalties = new Set();
  const events = control
    .map((x) => ({ ...x, at: Date.parse(x.date) - start }))
    .sort((a, b) => a.at - b.at);
  const finished = events.some(
    (x) => x.flag === 'CHEQUERED' || /^(?:CHEQUERED FLAG|SESSION FINISHED)\b/.test(x.message)
  );
  const unknown = !finished || events.some((x) => !Number.isFinite(x.at));
  if (unknown) warnings.push('Missing or invalid race control. Treat unmarked laps as unknown.');
  function change(scope, at, flag) {
    if (active.has(scope)) active.get(scope).end = at;
    active.delete(scope);
    if (flag) {
      const window = { from: at, end: Infinity, flag };
      active.set(scope, window);
      windows.push(window);
    }
  }
  for (const { at, message, flag, scope, sector } of events) {
    if (!Number.isFinite(at)) continue;
    const local = scope === 'Sector';
    if (flag === 'RED' || /^(?:SESSION ABORTED|RED FLAG)\b/.test(message)) change('track', at, 'RED');
    else if (/^(?:VIRTUAL SAFETY CAR|VSC) DEPLOYED\b/.test(message)) change('track', at, 'VSC');
    else if (message === 'SAFETY CAR DEPLOYED') change('track', at, 'SC');
    else if (flag === 'YELLOW' || flag === 'DOUBLE YELLOW') {
      if (local) change(sector, at, 'local');
      else if (!active.has('track')) change('track', at, 'Y');
    } else if (flag === 'CLEAR' || (flag === 'GREEN' && !/PIT EXIT/.test(message))) {
      if (local) change(sector, at);
      else if (scope === 'Track') change('track', at);
    } else if (message === 'SESSION STARTED' && active.get('track')?.flag === 'RED') {
      change('track', at);
    }

    const match = /\bPENALTY FOR CARS?\s+(\d+\b(?:(?:\s*[,/&]\s*|\s+AND\s+)\d+\b)*)/.exec(message);
    if (!match || /\bNO (?:TIME )?PENALTY\b/.test(message)) continue;
    for (const number of match[1].match(/\d+/g).map(Number)) {
      const rows = lines.get(number);
      if (!rows?.length) continue;
      penalties.add(number);
      const notice = rows.find((r) => r.elapsed >= at) ?? rows.at(-1);
      notice.flag = 'PEN';
      // Serving the penalty cannot be inferred from a long stop. Keep the
      // next stop and out-lap out of green comparisons conservatively.
      const next = rows.find((r) => r.pit && r.elapsed >= at);
      if (next) {
        next.flag = 'PEN';
        if (rows[next.lap]) rows[next.lap].flag = 'PEN';
      }
      warnings.push(
        notice.car + ' penalty notice near L' + notice.lap + '. Verify service and classification.'
      );
    }
  }
  const priority = ['G', 'UNK', 'PEN', 'Y', 'VSC', 'SC', 'RED'];
  for (const rows of lines.values()) {
    let prev = 0;
    for (const row of rows) {
      if (unknown && row.flag === 'G') row.flag = 'UNK';
      for (const w of windows) {
        if (w.from > row.elapsed || w.end <= prev) continue;
        if (w.flag === 'local') row.localYellow = true;
        else if (priority.indexOf(w.flag) > priority.indexOf(row.flag)) row.flag = w.flag;
      }
      prev = row.elapsed;
    }
  }
  return penalties;
}

function checkClassification(feeds, lines, penalties, warnings) {
  const statuses = index(feeds.session_result, (r) => r.driver_number, 'classification');
  const finalPositions = new Map();
  for (const p of feeds.position) {
    const prior = finalPositions.get(p.driver_number);
    if (!prior || Date.parse(p.date) > Date.parse(prior.date)) finalPositions.set(p.driver_number, p);
  }
  const winner = feeds.race.Results.find((r) => +r.position === 1);
  check(winner && +winner.laps > 0, 'Missing winner classification');
  for (const result of feeds.race.Results) {
    const number = +result.number;
    const last = lines.get(number)?.at(-1);
    if (!last) continue;
    const status = statuses.get(number);
    const report = (problem) => warnings.push(last.car + ' ' + problem + '.');
    const classified = result.Time?.millis != null ? integer(result.Time.millis, 'result time') : null;
    if (classified != null && last.elapsed !== classified) {
      report('classification differs from its last crossing by ' + (classified - last.elapsed) + ' ms');
      if (last.flag === 'G') last.flag = penalties.has(number) ? 'PEN' : 'UNK';
    }
    if (!status) {
      report('missing OpenF1 classification');
      continue;
    }
    if (status.number_of_laps !== last.lap) report('lap count differs between feeds');
    if (status.position !== +result.position) report('classified position differs between feeds');
    if (finalPositions.get(number)?.position !== +result.position)
      report('last recorded position differs from result');
    if (status.dsq || status.dnf || status.dns)
      report('status ' + (status.dsq ? 'DSQ' : status.dns ? 'DNS' : 'DNF'));
    if (status.duration != null && secondsMs(status.duration) !== (classified ?? last.elapsed)) {
      report('OpenF1 duration differs from result');
    }
    const deficit = +winner.laps - last.lap;
    if (
      deficit === 0 &&
      classified != null &&
      winner.Time?.millis &&
      status.gap_to_leader != null &&
      secondsMs(status.gap_to_leader) !== classified - Number(winner.Time.millis)
    ) {
      report('gap to winner differs between feeds');
    }
    const lapped = /^\+(\d+) LAPS?$/i.exec(status.gap_to_leader);
    if (lapped && +lapped[1] !== deficit) report('lap deficit differs between feeds');
  }
}

export function normalizeRace({ year, round, session }, feeds) {
  checkSession({ year, round, session }, feeds);
  const { race } = feeds;
  const byNumber = index(feeds.drivers, (d) => d.driver_number, 'OpenF1 driver');
  const sourceLaps = index(feeds.laps, byLap, 'OpenF1 lap');
  const results = index(race.Results, (r) => r.Driver.driverId, 'driver');
  const drivers = [],
    rows = [],
    warnings = [];
  const lines = new Map();
  const timings = race.Laps.flatMap((l) =>
    l.Timings.map((t) => ({ ...t, lap: integer(l.number, 'lap') }))
  );
  const times = index(timings, (t) => key(t.driverId, t.lap), 'lap');
  for (const [id, result] of results) {
    const number = integer(result.number, 'driver number');
    const driver = byNumber.get(number);
    const code = result.Driver.code;
    const count = integer(result.laps, 'lap count', 0);
    if (!count) {
      warnings.push(code + ' has no completed laps and was omitted from the timing field.');
      continue;
    }
    check(
      driver && driver.name_acronym === code && /^[A-Z]{3}$/.test(code),
      'Driver mismatch for ' + id
    );
    const team = driver.team_name || result.Constructor?.name;
    const color = driver.team_colour?.toUpperCase();
    check(team && /^[0-9A-F]{6}$/.test(color), 'Invalid driver metadata for ' + code);
    drivers.push({ code, number, team, color });
    lines.set(number, []);
    let elapsed = 0;
    for (let lap = 1; lap <= count; lap++) {
      const timing = times.get(key(id, lap));
      check(timing, 'Missing crossing for ' + code + ' L' + lap);
      const lapMs = duration(timing.time);
      elapsed += lapMs;
      const position = timing.position == null ? null : integer(timing.position, 'position');
      const row = { lap, car: code, elapsed, position, pit: false, flag: 'G' };
      addSectors(row, sourceLaps.get(key(number, lap)), lapMs);
      lines.get(number).push(row);
      rows.push(row);
    }
  }
  index(drivers, (d) => d.code, 'driver code');
  check(rows.length > 0 && rows.length === times.size, 'Unexpected crossings or missing results');
  rows.sort((a, b) => a.lap - b.lap || a.elapsed - b.elapsed);
  for (const row of rows) row.position = positionInField(row.position, drivers.length);
  const start = raceClock(lines, sourceLaps, warnings);
  addStops(feeds, results, lines, start, warnings);
  const penalties = flagLaps(feeds.race_control, lines, start, warnings);
  checkClassification(feeds, lines, penalties, warnings);
  return {
    format: 'gapframe-race-v1',
    race: 'r' + year + '-' + String(round).padStart(2, '0'),
    year,
    round,
    session,
    title: race.raceName,
    date: race.date,
    laps: rows.at(-1).lap,
    drivers,
    rows,
    exchanges: exchanges(feeds.overtakes, lines, start, warnings),
    warnings,
  };
}

function supplementStops(rows, csv) {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  check(
    header === 'car,lap,stop_ms,source' && lines.length,
    'Expected CSV header car,lap,stop_ms,source and data'
  );
  const seen = new Set();
  for (const [i, text] of lines.entries()) {
    const fields = text.split(',').map((s) => s.trim());
    const [car, lap, time, source] = fields;
    const label = 'CSV line ' + (i + 2) + ' (' + car + ' L' + lap + ') ';
    check(
      fields.length === 4 && /^[\p{L}\d][\p{L}\d ._-]{0,31}$/u.test(source),
      label + 'invalid source'
    );
    const n = integer(lap, label + 'lap');
    const row = rows.find((r) => r.car === car && r.lap === n && r.pit);
    check(row, label + 'has no matching pit entry');
    check(!seen.has(row), label + 'duplicate stop');
    seen.add(row);
    const stopMs = integer(time, label + 'stop_ms');
    check(row.pitMs && stopMs <= row.pitMs, label + 'cannot verify time against pit lane duration');
    check(!row.stopMs || row.stopMs === stopMs, label + 'conflicts with the recorded stationary time');
    row.stopMs = stopMs;
    row.stopSource ??= source;
  }
}

const help = `Usage from director/ (Node 22+)
  node scripts/import-race.mjs --year 2024 --round 1 [--session 9472] \\
    --out /absolute/path/race.json [--cache /absolute/path/cache] [--offline] [--stops file.csv] [--studio /absolute/path/review.html]

Use a completed Grand Prix. An omitted --session is resolved by race date.
--studio writes an optional, self-contained editor with the timing file already loaded.
Choose a new file outside this repository. --cache reuses saved public responses.
--offline requires a complete cache and never calls either API.
--stops reads car,lap,stop_ms,source for independently timed stationary stops. See IMPORT.md.`;

function outside(file, option) {
  check(file && isAbsolute(file), option + ' needs an absolute path');
  const root = realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
  const target = resolve(file);
  let parent = target;
  while (!existsSync(parent)) parent = dirname(parent);
  const actual = realpathSync(parent);
  check(actual !== root && !actual.startsWith(root + sep), option + ' must be outside the repository');
  return target;
}

async function getJson(url) {
  // Requests are serial and paced. Cache misses alone reach this function.
  for (let attempt = 0; ; attempt++) {
    await delay(400);
    let response;
    try {
      response = await fetch(url, {
        signal: AbortSignal.timeout(30000),
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Gapframe Director/0.2 historical race importer',
        },
      });
      if (response.ok) return await response.json();
    } catch (error) {
      if (attempt >= 2) throw new Error(url + ' — ' + error.message);
    }
    const code = response?.status;
    const retry = response?.headers.get('retry-after');
    const wait = /^\d+$/.test(retry) ? 1000 * Number(retry) : Date.parse(retry) - Date.now();
    const pause = Math.max(2000 * 2 ** attempt, wait || 0);
    if (attempt >= 2 || (code && code !== 429 && code < 500) || pause > 60000) {
      throw new Error(url + ' returned HTTP ' + code + (retry ? ' (Retry-After ' + retry + ')' : ''));
    }
    await delay(pause);
  }
}

function reader(cache, offline, roundResults = null) {
  return async (name, url) => {
    const file = cache && join(cache, name + '.json');
    if (file && existsSync(file)) {
      try {
        return JSON.parse(readFileSync(file, 'utf8'));
      } catch {
        throw new Error('Cannot read cached JSON ' + file);
      }
    }
    const initial = name === 'jolpica-results-0' ? roundResults : null;
    check(initial || !offline, 'Offline cache miss for ' + name);
    const value = initial ?? (await getJson(url));
    check(
      name.startsWith('openf1-') ? Array.isArray(value) : value?.MRData,
      'Unexpected response for ' + url
    );
    if (file && !offline) {
      mkdirSync(cache, { recursive: true });
      writeFileSync(file, JSON.stringify(value), { flag: 'wx', mode: 0o600 });
    }
    return value;
  };
}

async function loadRace({ year, round, session }, read) {
  const openF1 = (name) =>
    read('openf1-' + name, 'https://api.openf1.org/v1/' + name + '?session_key=' + session);
  const sessions = await openF1('sessions');
  checkArchive({ year, session }, sessions);
  const race = { Results: [], Laps: [], PitStops: [] };
  for (const field of ['Results', 'PitStops', 'Laps']) {
    const endpoint = field.toLowerCase();
    const base =
      'https://api.jolpi.ca/ergast/f1/' + year + '/' + round + '/' + endpoint + '.json?limit=100';
    let offset = 0,
      total;
    do {
      const url = base + (offset ? '&offset=' + offset : '');
      const { MRData: page } = await read('jolpica-' + endpoint + '-' + offset, url);
      total ??= integer(page?.total, 'page total', 0);
      check(
        +page.offset === offset && +page.total === total,
        'Inconsistent ' + endpoint + ' page at ' + offset
      );
      const races = page.RaceTable?.Races;
      if (total === 0 && field === 'PitStops' && races?.length === 0) break;
      const event = races?.[0];
      check(
        races?.length === 1 &&
          +event.season === year &&
          +event.round === round &&
          event.date === sessions[0].date_start.slice(0, 10),
        'Wrong year, round or date in ' + endpoint + ' page'
      );
      const batch = event[field];
      check(Array.isArray(batch), 'Missing ' + field + ' on page ' + offset);
      if (!race.date)
        Object.assign(race, {
          date: event.date,
          season: event.season,
          round: event.round,
          raceName: event.raceName,
        });
      // Pagination counts individual timings. A lap can straddle two pages.
      const count = field === 'Laps' ? batch.reduce((n, x) => n + x.Timings.length, 0) : batch.length;
      check((count || !total) && offset + count <= total, 'Invalid ' + endpoint + ' page size');
      race[field].push(...batch);
      offset += count;
    } while (offset < total);
  }
  const feeds = { race, sessions };
  for (const name of endpoints) {
    if (name !== 'sessions') feeds[name] = await openF1(name);
  }
  return feeds;
}

export function embedTiming(html, race) {
  check(
    html.includes('</head>') && !html.includes('id="gf-session"'),
    'Expected a clean Director build'
  );
  const data = JSON.stringify(race)
    .replaceAll('&', '\\u0026')
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e');
  const script = '<script id="gf-session" type="application/json">' + data + '</script>';
  return html
    .replace('All built-in timing is synthetic.', 'This local review includes imported timing.')
    .replace('</head>', () => script + '</head>');
}

// Resolve the round by date rather than assuming a fixed race calendar.
async function resolveRound(year, round, read) {
  const results = await read(
    'jolpica-results-0',
    'https://api.jolpi.ca/ergast/f1/' + year + '/' + round + '/results.json?limit=100'
  );
  const first = results?.MRData?.RaceTable?.Races?.[0];
  check(
    +first?.round === round &&
      +first.season === year &&
      first.Results?.length &&
      /^\d{4}-\d\d-\d\d$/.test(first.date),
    'Could not find a completed Grand Prix for this year and round'
  );
  const races = await read(
    'openf1-season',
    'https://api.openf1.org/v1/sessions?year=' + year + '&session_name=Race'
  );
  const matches = races.filter(
    (r) =>
      r.year === year &&
      r.session_name === 'Race' &&
      !r.is_cancelled &&
      r.date_start?.slice(0, 10) === first.date
  );
  check(
    matches.length === 1,
    'No unique OpenF1 race matches this round. Check the date and supply --session.'
  );
  const session = integer(matches[0].session_key, 'matched session');
  checkArchive({ year, session }, matches);
  return { session, results };
}

async function main() {
  const text = { type: 'string' };
  const { values } = parseArgs({
    options: {
      year: text,
      round: text,
      session: text,
      out: text,
      studio: text,
      cache: text,
      stops: text,
      offline: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(help);
  const year = integer(values.year, '--year', 2023);
  const round = integer(values.round, '--round');
  const out = outside(values.out, '--out');
  const studio = values.studio !== undefined ? outside(values.studio, '--studio') : null;
  if (studio) {
    check(/\.html$/i.test(studio) && studio !== out, 'Choose a separate .html file for --studio');
    check(!existsSync(studio), '--studio already exists. Use a new filename.');
  }
  check(!existsSync(out), '--out exists. Choose a new file outside the repository.');
  check(!values.offline || values.cache, '--offline requires --cache');
  const lookup = values.cache && outside(join(values.cache, 'lookup', year + '-' + round), '--cache');
  const found =
    values.session == null ? await resolveRound(year, round, reader(lookup, values.offline)) : null;
  const session = found?.session ?? integer(values.session, '--session');
  const cache = values.cache && outside(join(values.cache, [year, round, session].join('-')), '--cache');
  const options = { year, round, session };
  const csv = values.stops == null ? null : readFileSync(values.stops, 'utf8');
  const data = await loadRace(options, reader(cache, values.offline, found?.results));
  const race = normalizeRace(options, data);
  if (csv != null) supplementStops(race.rows, csv);
  const verified = parseField(JSON.stringify(race));
  const events = detectField(verified);
  const html = studio
    ? embedTiming(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), race)
    : null;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(race) + '\n', { flag: 'wx', mode: 0o600 });
  if (studio) {
    mkdirSync(dirname(studio), { recursive: true });
    writeFileSync(studio, html, { flag: 'wx', mode: 0o600 });
  }
  console.log(
    race.title +
      ' • ' +
      race.rows.length +
      ' crossings • ' +
      race.rows.filter((r) => r.pit).length +
      ' pit entries • ' +
      race.rows.filter((r) => r.stopMs != null).length +
      ' stationary readings • ' +
      race.exchanges.length +
      ' raw swaps\n' +
      out
  );
  console.log(
    events.filter((s) => s.kind !== 'review').length +
      ' editable candidates • ' +
      events.filter((s) => s.kind === 'review').length +
      ' review only. Categories can overlap.'
  );
  if (studio) console.log('Open local review ' + studio);
  for (const warning of race.warnings) console.warn(warning);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error('Race import failed. ' + error.message + '\nRun with --help for usage.');
    process.exitCode = 1;
  });
}
