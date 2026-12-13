import { isHistoricalRace } from './openf1.mjs';
import {
  addSectors,
  byLap,
  check,
  editorTimeLimit,
  exchanges,
  flagLaps,
  index,
  key,
  raceClock,
  secondsMs,
} from './timing.mjs';

const byNumber = (r) => r.driver_number;
const minute = 60000;
const cleanName = (s, n = 48) =>
  typeof s === 'string' && s.length <= n && !/[<>\u0000-\u001f]/.test(s) ? s.trim() : '';
const positive = (n, limit) => Number.isInteger(n) && n > 0 && n <= limit;
const byCar = (rows, number) => rows.filter((x) => x.driver_number === number);

// The feed's first lap can start before lights out. Reconstruct it from the
// classified time only for a full-distance finisher with an unbroken clock.
// Never spread a penalty or a lost lap across a car's earlier crossings.
function clockFor(number, result, winner, laps) {
  const readings = [],
    durations = [];
  for (let lap = 1; lap <= winner.number_of_laps; lap++) {
    const reading = laps.get(key(number, lap));
    const duration = secondsMs(reading?.lap_duration);
    if (!reading || !positive(duration, 86400000)) break;
    readings.push(reading);
    durations.push(duration);
  }
  const total = secondsMs(result?.duration);
  const first = total - durations.slice(1).reduce((sum, d) => sum + d, 0);
  const anchor = Date.parse(readings[1]?.date_start);
  const reliable =
    positive(total, 86400000) &&
    !result.dnf &&
    !result.dns &&
    !result.dsq &&
    result.number_of_laps === winner.number_of_laps &&
    durations.length === result.number_of_laps &&
    secondsMs(result.gap_to_leader) === total - secondsMs(winner.duration) &&
    first > 0 &&
    Math.abs(first - durations[0]) <= 1500 &&
    Number.isFinite(anchor);
  return { readings, durations, first, anchor, reliable };
}

function stopsFor(rows, number, feeds, pits, warnings) {
  const stints = byCar(feeds.stints, number);
  for (const row of rows) {
    const tyres = stints.filter((x) => x.lap_start <= row.lap && row.lap <= x.lap_end);
    if (tyres.length === 1 && typeof tyres[0].compound === 'string') row.tyre = tyres[0].compound;
    const item = pits.get(key(number, row.lap));
    if (!item) continue;
    row.pit = true;
    // A stop is already part of the lane interval and both are in the elapsed
    // lap. No second subtraction. OpenF1's pit date alone cannot prove an exit.
    const lane = secondsMs(item.lane_duration ?? item.pit_duration);
    const box = secondsMs(item.stop_duration);
    if (positive(lane, editorTimeLimit)) row.pitMs = lane;
    if (positive(box, editorTimeLimit) && (!row.pitMs || box <= row.pitMs)) {
      row.stopMs = box;
      row.stopSource = 'OpenF1';
    }
    if (lane > editorTimeLimit || (box > lane && lane > 0)) {
      row.flag = 'UNK';
      warnings.push(row.car + ' L' + row.lap + ' has inconsistent pit timing.');
    }
    // A pit-lane passage alone could be a drive-through. Keep its stop
    // count for context, but require service or a fresh stint for strategy.
    if (!row.stopMs && !stints.some((s) => s.lap_start === row.lap + 1)) {
      row.flag = 'UNK';
      warnings.push(row.car + ' L' + row.lap + ' lacks a service time or a new stint.');
    }
  }
  // A missing visit breaks every later stop count. Also check stint changes,
  // as the out-lap marker is not populated for every season.
  const unpaired = byCar(feeds.laps, number)
    .filter((l) => l.is_pit_out_lap)
    .map((l) => l.lap_number)
    .concat(stints.map((st) => st.lap_start));
  for (const lap of unpaired) {
    if (!Number.isInteger(lap) || lap < 2 || !rows[lap - 2] || rows[lap - 2].pit) continue;
    for (const r of rows.slice(lap - 2)) r.flag = 'UNK';
    warnings.push(
      rows[0].car + ' L' + lap + ' stint or out-lap without a stop. Later stop counts are uncertain.'
    );
    break;
  }
}

export function normalizeHistory(event, feeds) {
  check(isHistoricalRace(event), 'Invalid session');
  for (const k of ['laps', 'drivers', 'session_result', 'race_control', 'pit', 'stints', 'overtakes'])
    check(
      Array.isArray(feeds[k]) && feeds[k].every((r) => r.session_key === event.session_key),
      'Mixed or missing session data'
    );
  const results = index(feeds.session_result, byNumber, 'result');
  const source = index(feeds.laps, byLap, 'lap');
  const pits = index(feeds.pit, byLap, 'pit');
  const winner = feeds.session_result.find((r) => r.position === 1);
  check(
    positive(winner?.number_of_laps, 999) && positive(secondsMs(winner.duration), 86400000),
    'Missing winner time'
  );
  const drivers = [],
    warnings = [],
    clocks = new Map(),
    anchors = new Map(),
    lines = new Map(),
    uncertain = [];
  check(feeds.drivers.length <= 32, 'Too many drivers');
  for (const d of feeds.drivers) {
    const number = d.driver_number,
      code = d.name_acronym;
    check(
      positive(number, 999) &&
        !clocks.has(number) &&
        typeof code === 'string' &&
        /^[A-Z][A-Z0-9]{2}$/.test(code),
      'Invalid driver'
    );
    const m = clockFor(number, results.get(number), winner, source);
    if (!m.readings.length) {
      warnings.push(code + ' has no continuous laps from the start.');
      continue;
    }
    const team = cleanName(d.team_name, 64),
      color = cleanName(d.team_colour, 6);
    drivers.push({ code, number, team, ...(/^[\dA-F]{6}$/i.test(color) ? { color } : {}) });
    clocks.set(number, m);
    if (m.reliable) anchors.set(number, [{ elapsed: m.first }]);
  }
  index(drivers, (d) => d.code, 'code');
  const origin = raceClock(anchors, source, warnings);
  check(
    origin >= Date.parse(event.date_start) - minute && origin < Date.parse(event.date_end),
    'Invalid start clock'
  );
  for (const { number, code } of drivers) {
    const m = clocks.get(number);
    const reliable = m.reliable && Math.abs(m.anchor - m.first - origin) <= 1000;
    // Keep uncertain rows as context for traffic, never as green evidence.
    if (!reliable) uncertain.push(code);
    const fallback = m.anchor - origin;
    let elapsed = 0;
    const rows = m.readings.map((reading, i) => {
      let ms = m.durations[i];
      if (!i) {
        if (reliable) ms = m.first;
        else if (fallback > 0 && Math.abs(fallback - ms) <= 1500) ms = fallback;
      }
      elapsed += ms;
      const row = { car: code, lap: i + 1, elapsed, flag: reliable ? 'G' : 'UNK', pit: false };
      addSectors(row, reading, ms);
      return row;
    });
    stopsFor(rows, number, feeds, pits, warnings);
    lines.set(number, rows);
  }
  const missing = ['pit', 'race_control', 'stints', 'overtakes'].filter((k) => !feeds[k].length);
  for (const k of missing)
    warnings.unshift('No ' + k + ' records returned by OpenF1. Coverage is incomplete.');
  if (uncertain.length)
    warnings.unshift(
      uncertain.join(', ') +
        ' missing a reliable full-distance clock. Approximate positions only, excluded from green comparisons.'
    );
  flagLaps(feeds.race_control, lines, origin, warnings);
  const rows = [...lines.values()].flat().sort((a, b) => a.lap - b.lap || a.elapsed - b.elapsed);
  const swaps = exchanges(feeds.overtakes, lines, origin, warnings);
  const title = [
    ...new Set(
      [cleanName(event.country_name, 36), cleanName(event.circuit_short_name, 36)].filter(Boolean)
    ),
  ].join(' · ');
  const race = {
    format: 'gapframe-race-v1',
    race: 'of1-' + event.year + '-' + event.session_key,
    title: title || 'OpenF1 ' + event.session_key,
    year: event.year,
    date: event.date_start.slice(0, 10),
    session: event.session_key,
    laps: rows.at(-1).lap,
    drivers,
    rows,
    exchanges: swaps,
    warnings,
  };
  return { origin, race, uncertain, missing };
}
