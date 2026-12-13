// Shared clock alignment and race-control logic for the browser and offline converter.
export function check(ok, message) {
  if (!ok) throw new Error(message);
}

export const secondsMs = (n) => (Number.isFinite(n) ? Math.round(1000 * n) : null);
export const key = (number, lap) => number + '/' + lap;
export const byLap = (x) => key(x.driver_number, x.lap_number);
export const editorTimeLimit = 1800000;
export const positionInField = (n, size) => (Number.isInteger(n) && n >= 1 && n <= size ? n : null);

export function index(list, getKey, label) {
  const map = new Map();
  for (const item of list) {
    const id = getKey(item);
    check(id != null && !map.has(id), 'Missing or duplicate ' + label + ' ' + id);
    map.set(id, item);
  }
  return map;
}

export function addSectors(row, reading, lapMs) {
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

export function raceClock(lines, sourceLaps, warnings) {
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

export function exchanges(list, lines, start, warnings) {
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

export function flagLaps(control, lines, start, warnings) {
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
