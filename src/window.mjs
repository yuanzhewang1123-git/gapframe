import { backwards, secondsToMs } from './model.mjs';

export function makeWindow(laps, results, first, second, count, lineMargin) {
  if (first === second || !Number.isInteger(count) || count < 2 || count > 200)
    throw Error('Select two different cars and 2–200 complete intervals.');
  const get = (number) => {
    const matches = results.filter((d) => d.driver_number === number);
    const r = matches[0];
    if (matches.length !== 1 || r.dnf || r.dns || r.dsq || !Number.isInteger(r.number_of_laps))
      throw Error('Ambiguous or non-finisher result for car ' + number);
    return r;
  };
  const a = get(first),
    b = get(second);
  if (!a.session_key || a.session_key !== b.session_key || a.number_of_laps !== b.number_of_laps)
    throw Error('Require the same race and the same lap count.');
  const last = a.number_of_laps;
  if (count >= last) throw Error('Window includes the start. Shorten the window.');
  // Require a measured finish-line anchor. Classified gaps can include penalties.
  const finish = secondsToMs(lineMargin);
  const classified = secondsToMs(b.gap_to_leader) - secondsToMs(a.gap_to_leader);
  if (finish !== classified)
    throw Error('Line and classification margins disagree. Check time penalties before use.');
  const value = (car, i) => {
    const found = laps.filter(
      (x) => x.driver_number === car && x.lap_number === i && x.session_key === a.session_key
    );
    if (found.length !== 1) throw Error('Absent or duplicate car ' + car + ' lap ' + i);
    const f = found[0];
    if (f.is_pit_out_lap)
      throw Error('Out-lap detected. Select a clean window or review the race manually.');
    return secondsToMs(f.lap_duration, i);
  };
  const pairs = [];
  for (let lap = last - count + 1; lap <= last; lap++) {
    pairs.push({ lap, aMs: value(first, lap), bMs: value(second, lap) });
  }
  return backwards(pairs, finish);
}
