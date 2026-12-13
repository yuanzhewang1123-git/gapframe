// Two different timing conventions are intentional. Plain CSV records the
// first crossing with service already accounted for. Historical JSON records
// the in-lap. Its following out-lap must be present before we compare gaps.
import { readRace, preset } from './events.mjs';
import { validStopSource } from './service.mjs';
const ok = (v) => {
  if (!v) throw Error('计时文件不一致或数据越界 / Invalid timing file');
};
const int = (v, min = 0, max = 86400000) => Number.isSafeInteger(v) && v >= min && v <= max;
const short = (v, n = 80) => typeof v === 'string' && v.length <= n && !/[\u0000-\u001f<>]/.test(v);
const validCode = (v) => typeof v === 'string' && /^[A-Z][A-Z0-9]{1,7}$/.test(v);
const MAX_LAPS = 999;
const byTime = (a, b) => a.lap - b.lap || a.elapsed - b.elapsed || a.car.localeCompare(b.car);
const pairId = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
const inRange = (n, a, b) => a <= n && n <= b;
const tyreNames = new Set([
  'HARD',
  'MEDIUM',
  'SOFT',
  'INTERMEDIATE',
  'WET',
  'UNKNOWN',
  'INTER',
  'C1',
  'C2',
  'C3',
  'C4',
  'C5',
  'C6',
]);
export function parseField(raw) {
  ok(typeof raw === 'string' && raw.length <= 2000000);
  if (!raw.trimStart().startsWith('{')) {
    const rows = readRace(raw);
    const drivers = [...new Set(rows.map((r) => r.car))].sort().map((code) => ({ code }));
    return {
      race: rows[0].race,
      drivers,
      rows,
      laps: rows.at(-1).lap,
      exchanges: [],
      basis: 'credited',
      title: rows[0].race,
    };
  }
  const z = JSON.parse(raw);
  ok(
    z.format === 'gapframe-race-v1' && typeof z.race === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(z.race)
  );
  ok(int(z.laps, 1, MAX_LAPS) && Array.isArray(z.drivers) && inRange(z.drivers.length, 2, 32));
  ok(Array.isArray(z.rows) && inRange(z.rows.length, 2, 25000));
  ok(Array.isArray(z.exchanges) && z.exchanges.length <= 10000);
  const race = z.race.toUpperCase();
  const names = new Set(),
    seen = new Map();
  const drivers = z.drivers.map((d) => {
    ok(d && validCode(d.code) && !names.has(d.code));
    names.add(d.code);
    ok(d.color == null || (typeof d.color === 'string' && /^[a-f0-9]{6}$/i.test(d.color)));
    ok(d.team == null || short(d.team, 64));
    ok(d.number == null || int(d.number, 0, 999));
    return {
      code: d.code,
      number: d.number ?? null,
      team: d.team || '',
      color: d.color?.toUpperCase() || '',
    };
  });
  const rows = z.rows
    .map((v) => {
      ok(v && names.has(v.car) && int(v.lap, 1, z.laps) && int(v.elapsed, 1));
      ok((v.race == null || v.race === z.race) && typeof v.pit === 'boolean');
      ok(['G', 'Y', 'SC', 'VSC', 'RED', 'PEN', 'UNK'].includes(v.flag));
      ok(v.position == null || int(v.position, 1, drivers.length));
      const r = {
        race,
        car: v.car,
        lap: v.lap,
        elapsed: v.elapsed,
        flag: v.flag,
        position: v.position ?? null,
        pit: v.pit,
        pass: '',
        loss: null,
        localYellow: v.localYellow === true,
      };
      if (v.tyre != null && tyreNames.has(v.tyre)) r.tyre = v.tyre;
      for (const k of ['s1', 's2', 'pitMs', 'stopMs', 'atIn', 'atOut'])
        if (v[k] != null) {
          ok(int(v[k], 1, k === 'stopMs' || k === 'pitMs' ? 1800000 : 86400000));
          ok(k === 's1' || k === 's2' || r.pit);
          r[k] = v[k];
        }
      if (r.stopMs != null && r.pitMs != null) ok(r.stopMs <= r.pitMs);
      // The in-lap crossing must fall inside any supplied lane interval.
      if (r.atIn) ok(r.atIn <= r.elapsed);
      if (r.atOut) ok(r.atOut >= r.elapsed);
      if (r.atIn && r.atOut) ok(r.atOut - r.atIn >= (r.stopMs ?? 1));
      if (v.stopSource != null) ok(validStopSource(v.stopSource));
      if (r.stopMs && v.stopSource) r.stopSource = v.stopSource;
      return r;
    })
    .sort(byTime);
  for (const row of rows) {
    const prev = seen.get(row.car);
    ok(!prev || prev.lap < row.lap);
    if (row.atIn && prev) ok(row.atIn > prev.elapsed);
    if (prev?.atOut) ok(prev.atOut < row.elapsed);
    let earlier = prev?.elapsed || 0;
    for (const tick of [row.s1, row.s2, row.elapsed]) {
      if (tick == null) continue;
      ok(tick > earlier);
      earlier = tick;
    }
    seen.set(row.car, row);
  }
  ok(seen.size === drivers.length);
  const exchanges = z.exchanges
    .map((x) => {
      ok(x && names.has(x.a) && names.has(x.b) && x.a !== x.b && int(x.at));
      ok(x.position == null || int(x.position, 1, drivers.length));
      return { a: x.a, b: x.b, at: x.at, position: x.position ?? null };
    })
    .sort((a, b) => a.at - b.at);
  const title = short(z.title) ? z.title : race;
  const year = int(z.year, 1950, 2500) ? z.year : null;
  return {
    race,
    title,
    year,
    drivers,
    rows,
    laps: z.laps,
    exchanges,
    basis: 'entry',
    warnings: Array.isArray(z.warnings) ? z.warnings.filter((w) => short(w, 250)).slice(0, 12) : [],
  };
}

// Index by the lap a particular car has actually completed. Comparing result
// positions at a wall-clock instant would incorrectly pair lapped traffic.
function indexField(field) {
  const table = new Map(),
    all = new Map(),
    feed = new Map(),
    drivers = new Map(field.drivers.map((d) => [d.code, d]));
  const blocked = new Set();
  for (const src of field.rows) {
    const r = { ...src };
    if (!table.has(r.lap)) table.set(r.lap, new Map());
    if (!all.has(r.car)) all.set(r.car, []);
    const car = all.get(r.car),
      prev = car.at(-1);
    r.out = !!(field.basis === 'entry' && prev?.pit && prev.lap === r.lap - 1);
    r.prior = prev?.stops || 0;
    r.stops = r.prior + Number(r.pit);
    r.broken =
      !!prev?.broken || (!prev ? field.basis === 'entry' && r.lap !== 1 : r.lap !== prev.lap + 1);
    if (['SC', 'VSC', 'RED', 'Y'].includes(r.flag)) blocked.add(r.lap);
    const lap = table.get(r.lap);
    r.rank = lap.size + 1;
    lap.set(r.car, r);
    car.push(r);
  }
  for (const x of field.exchanges) {
    const id = pairId(x.a, x.b);
    if (!feed.has(id)) feed.set(id, []);
    feed.get(id).push(x);
  }
  const get = (l, a) => table.get(l)?.get(a);
  const gap = (l, a, b) => get(l, b).elapsed - get(l, a).elapsed;
  const clean = (l, a, b) =>
    !blocked.has(l) && [get(l, a), get(l, b)].every((v) => v && v.flag === 'G' && !v.broken);
  const regular = (l, a, b) => clean(l, a, b) && [get(l, a), get(l, b)].every((r) => !r.pit && !r.out);
  const equal = (l, a, b) => get(l, a).stops === get(l, b).stops;
  const signals = (a, b, start, end) =>
    (feed.get(pairId(a, b)) || []).filter((x) => x.at > start && x.at <= end);
  const together = (l, a, b) => Math.abs(get(l, a).rank - get(l, b).rank) === 1;
  const team = (a, b) => !!drivers.get(a).team && drivers.get(a).team === drivers.get(b).team;
  return { field, table, drivers, get, gap, clean, equal, regular, together, signals, team };
}
function colours(c, a, b) {
  const set = [a, b].map((k) => c.drivers.get(k));
  function key(d, i) {
    return /ferrari/i.test(d.team)
      ? 'sf26'
      : /mercedes/i.test(d.team)
        ? 'w17'
        : /mclaren/i.test(d.team)
          ? 'mcl40'
          : i
            ? 'w17'
            : 'sf26';
  }
  let skins = set.map(key);
  if (skins[0] === skins[1]) {
    const replace = !/(ferrari|mercedes|mclaren)/i.test(set[0].team) ? 0 : 1;
    skins[replace] = ['mcl40', 'w17', 'sf26'].find((x) => x !== skins[1 - replace]);
  }
  const colors = set.map((d, i) => (d.color ? '#' + d.color : i ? '#36D9BE' : '#FF6542'));
  if (colors[0] === colors[1]) colors[1] = '#D4DAEB';
  const neutral = set.map(
    (d, i) => !/(ferrari|mercedes|mclaren)/i.test(d.team) || key(d, i) !== skins[i]
  );
  return set.every((d) => d.color) ? { skins, colors, neutral } : { skins };
}
function makeEvent(c, group, kind, a, b, from, to, code, patch = {}, extra = {}) {
  const { get } = c,
    proof = [];
  let yellow = false;
  for (let l = from; l <= to; l++) {
    const x = get(l, a),
      y = get(l, b);
    if (!x || !y) continue;
    yellow = yellow || !!(x.localYellow || y.localYellow);
    proof.push([
      l,
      x.elapsed,
      y.elapsed,
      Number(x.pit) + Number(y.pit) * 2,
      x.stops,
      y.stops,
      x.rank,
      y.rank,
    ]);
  }
  const trace = { race: c.field.race, group, code, from, to, yellow, proof, ...extra };
  const base = {
    ...colours(c, a, b),
    names: [a, b],
    customNames: true,
    source: 'scan',
    numberSource: 'crossings',
    confirmed: false,
    lap: from,
    ...patch,
    trace,
  };
  return kind === 'review' ? { ...base, kind } : preset(kind, base);
}

const opposite = ([a, b]) => [b, a];
const STOP_WINDOW = 6;
const MIN_RETURN_MS = 5000;
const REJOIN_MS = 12000;
const upTo = (from, to, predicate) => {
  for (let i = from; i <= to; i++) if (!predicate(i)) return false;
  return true;
};
function stopDetail(c, r) {
  return {
    lane: r.pitMs ?? null,
    box: r.stopMs ?? null,
    source: r.stopSource || '',
    before: r.tyre || '',
    after: c.get(r.lap + 1, r.car)?.tyre || '',
  };
}
// When exact timestamps are missing, the lane duration bounds the possible
// interval around the crossing. These bounds can exclude a pit-related move,
// but only a recorded exit can support an exit-swap label.
const latestExit = (r) => r.atOut ?? (r.pitMs ? (r.atIn ?? r.elapsed) + r.pitMs : null);
const earliestEntry = (r) => r.atIn ?? (r.pitMs ? (r.atOut ?? r.elapsed) - r.pitMs : null);

// A pit crossing is not a rejoin. Keep the raw gap and the post-cycle gap in
// separate records. Lane duration includes service, it is not pit loss.
function windows(c, out) {
  const { field, get, clean, table, gap, equal, signals } = c;
  const entry = field.basis === 'entry';
  for (const [i, lap] of table) {
    if (!table.has(i - 1)) continue;
    const order = [...table.get(i - 1).keys()];
    for (const first of lap.values()) {
      if (!first.pit) continue;
      const early = first.car;
      const k = order.indexOf(early);
      if (k === -1) continue;
      for (const late of order.slice(Math.max(0, k - 6), k + 2)) {
        if (
          late === early ||
          !clean(i - 1, early, late) ||
          !clean(i, early, late) ||
          !equal(i - 1, early, late)
        )
          continue;
        const distance = Math.abs(k - get(i - 1, late).rank + 1);
        const rival = get(i, late);
        if (rival.pit || first.out || rival.out || get(i - 1, early).pit || get(i - 1, late).pit)
          continue;
        let before = gap(i - 1, early, late),
          base = 'line',
          baseTime = null;
        if (!before || Math.abs(before) > 4000) continue;
        let clash = false;
        const boundary = Math.max(get(i - 1, early).elapsed, get(i - 1, late).elapsed);
        const inSignals = signals(early, late, boundary, (first.atIn || first.elapsed) - 1500);
        if (first.pass === late || rival.pass === early) clash = true;
        if (inSignals.length) {
          // A documented in-lap pass can reverse the order before pit entry.
          // Use a common sector just before the pit only with corroboration.
          const point = first.s2 && rival.s2 ? Math.max(first.s2, rival.s2) : 0;
          const last = inSignals.at(-1);
          const sectorGap = rival.s2 - first.s2;
          if (
            Math.abs(sectorGap) <= 4000 &&
            point &&
            first.atIn > point &&
            last.at < Math.min(first.s2, rival.s2) &&
            sectorGap &&
            Math.sign(sectorGap) !== Math.sign(before) &&
            (last.a === early) === sectorGap > 0
          ) {
            before = sectorGap;
            base = 'S2';
            baseTime = [first.s2, rival.s2];
            const pair = before < 0 ? [late, early] : [early, late];
            out.push(
              makeEvent(
                c,
                'review',
                'review',
                ...pair,
                i - 1,
                i,
                'inlap',
                { lap: i, deficit: Math.abs(gap(i - 1, early, late)), observed: Math.abs(before) },
                { base: 'S2', baseTime: before < 0 ? opposite(baseTime) : baseTime }
              )
            );
          } else clash = true;
        }
        if (!before || Math.abs(before) > 4000) continue;
        let j = i + 1;
        for (; j <= i + STOP_WINDOW && clean(j, early, late); j++) {
          if (get(j, early).pit || get(j, late).pit) break;
        }
        const paired =
          j <= i + STOP_WINDOW && clean(j, early, late) && !get(j, early).pit && get(j, late).pit;
        const end = j + Number(entry);
        const settled =
          paired &&
          clean(end, early, late) &&
          (!entry || (!get(end, early).pit && !get(end, late).pit)) &&
          equal(end, early, late);
        if (distance > 1 && !settled) continue;
        const rawLap = paired ? j - 1 + Number(entry) : Math.min(j - 1, i + STOP_WINDOW);
        const raw = gap(rawLap, early, late);
        if (distance === 1 && rawLap >= i && Math.abs(raw) > 0) {
          out.push(
            makeEvent(
              c,
              'offset',
              'review',
              early,
              late,
              i - 1,
              rawLap,
              settled ? 'settled' : 'pending',
              { lap: i, rawFirst: raw, deficit: Math.abs(before) },
              { rawLap, post: settled ? end : 0, initial: before, early: 0 }
            )
          );
        }
        if (!settled) continue;
        const second = get(j, late);
        const under = before < 0;
        const [a, b] = under ? [early, late] : [late, early];
        const initial = -Math.abs(before),
          after = gap(end, a, b);
        if (!under && after <= 0) continue;
        const atExit = second.atOut || 0;
        const windowSignals = signals(
          early,
          late,
          first.atIn || boundary,
          Math.max(get(end, early).elapsed, get(end, late).elapsed)
        );
        const rejoin = atExit
          ? windowSignals.find((v) => v.a === a && inRange(v.at - atExit, -REJOIN_MS, REJOIN_MS))
          : null;
        // Wider-field gains are eligible only with a direct exchange at rejoin.
        if (distance > 1 && (!under || after <= 0 || !rejoin)) continue;
        const delayed = Math.max(first.stopMs || 0, second.stopMs || 0);
        if (delayed > 10000) clash = true;
        if (
          Math.abs(after) > 9999 ||
          Math.abs(after - initial) > 10000 ||
          first.pitMs > 45000 ||
          second.pitMs > 45000
        )
          clash = true;
        for (let t = i; t <= end; t++) {
          if (get(t, a).pass === b || get(t, b).pass === a) clash = true;
          if (t > i && t < j && gap(t - 1, a, b) * gap(t, a, b) <= 0) clash = true;
        }
        if (entry) {
          const exit = latestExit(second),
            limit = exit ? exit + REJOIN_MS : second.elapsed;
          const betweenStart = (latestExit(first) ?? Infinity) + REJOIN_MS;
          const betweenEnd = (earliestEntry(second) ?? 0) - 1500;
          if (windowSignals.some((v) => v.at > limit)) clash = true;
          if (windowSignals.some((v) => v.at > betweenStart && v.at < betweenEnd)) clash = true;
          for (const line of ['s1', 's2']) {
            const sector = get(end, b)[line] - get(end, a)[line];
            if (Number.isFinite(sector) && after * sector < 0) clash = true;
          }
        }
        const pairTime = baseTime ? (under ? baseTime : opposite(baseTime)) : null;
        const props = {
          base,
          slow: delayed >= 5000,
          ...(pairTime ? { baseTime: pairTime } : {}),
          early: under ? 0 : 1,
          rawLap,
          lateLap: j,
          spread: distance,
          post: end,
        };
        const inputs = {
          lap: i,
          stint: j - i,
          deficit: -initial,
          observed: after,
          rawFirst: under ? raw : -raw,
          stops: (under ? [first, second] : [second, first]).map((v) => stopDetail(c, v)),
        };
        if (clash) {
          out.push(
            makeEvent(
              c,
              'review',
              'review',
              a,
              b,
              i - 1,
              end,
              delayed > 10000 ? 'slow' : 'mixed',
              inputs,
              props
            )
          );
          continue;
        }
        const costA = get(under ? i : j, a).loss,
          costB = get(under ? j : i, b).loss;
        const lossKnown = costA != null && costB != null,
          pitAdv = lossKnown ? costB - costA : 0;
        const code =
          after > 0
            ? rejoin && rejoin.at > atExit + 2000
              ? 'exit'
              : 'ahead'
            : after < 0
              ? 'behind'
              : 'level';
        out.push(
          makeEvent(
            c,
            'pit',
            under ? 'under' : 'over',
            a,
            b,
            i - 1,
            end,
            code,
            { ...inputs, lossKnown, pitAdv, gain: after - initial - pitAdv },
            props
          )
        );
      }
    }
  }
}

function onTrack(c, out) {
  const { table, get, gap, regular, clean, equal, team, signals } = c;
  const moves = new Map(),
    runs = new Map();
  const flush = (run) => {
    if (run && run.end - run.start >= 2) {
      const { a, b, start, end, closest } = run;
      out.push(
        makeEvent(
          c,
          'duel',
          'chase',
          a,
          b,
          start,
          end,
          'close',
          { lap: start, initial: 12, closing: 7, deficit: -gap(start, a, b), observed: gap(end, a, b) },
          { closest }
        )
      );
    }
  };
  for (const [l, lap] of table) {
    const order = [...lap.keys()];
    const near = new Set();
    // A duel describes repeated proximity at the line, never a guessed side,
    // distance in metres or contact between the cars.
    for (let k = 1; k < order.length; k++) {
      const a = order[k],
        b = order[k - 1],
        id = a + '_' + b;
      if (!regular(l, a, b) || !equal(l, a, b)) continue;
      const d = -gap(l, a, b);
      if (d <= 0 || d > 1000) continue;
      near.add(id);
      let x = runs.get(id);
      if (x && x.end !== l - 1) {
        flush(x);
        x = null;
      }
      runs.set(id, { start: x?.start ?? l, end: l, closest: Math.min(x?.closest ?? Infinity, d), a, b });
    }
    for (const [id, run] of runs)
      if (!near.has(id)) {
        flush(run);
        runs.delete(id);
      }
    if (!table.has(l - 1)) continue;
    const previous = [...table.get(l - 1).keys()];
    // An adjacent pair at either end can be part of a multiple pass.
    for (let k = 1; k < previous.length; k++) {
      const a = previous[k];
      for (let m = k - 1; m >= Math.max(k - 4, 0); m--) {
        const b = previous[m],
          id = pairId(a, b);
        if (!clean(l - 1, a, b) || !regular(l, a, b)) continue;
        const x = get(l, a),
          y = get(l, b),
          u = get(l - 1, a),
          v = get(l - 1, b);
        const before = gap(l - 1, a, b),
          after = gap(l, a, b);
        if (before >= 0 || before < -4000 || Math.abs(after) > 12000) continue;
        const feed = signals(a, b, Math.max(u.elapsed, v.elapsed), Math.max(x.elapsed, y.elapsed));
        const explicit = x.pass === b && y.pass !== a;
        const forward = feed.some((e) => e.a === a);
        if (!equal(l - 1, a, b) || !equal(l, a, b)) {
          if (after > 0 && (k === m + 1 || c.together(l, a, b) || explicit || forward))
            out.push(
              makeEvent(
                c,
                'offset',
                'review',
                a,
                b,
                l - 1,
                l,
                'unequal',
                { lap: l, observed: after, deficit: -before },
                { turns: feed.length, direct: explicit || forward }
              )
            );
          continue;
        }
        if (!explicit && !forward && k > m + 1) continue;
        // A burst of contradictory transponder messages in a few milliseconds
        // is not two passes. Without an intervening timing line leave a lead
        // and reply on one lap in the review bin.
        if (after <= 0) {
          const first = feed.find((r) => r.a === a);
          const reply = first && feed.find((r) => r.a === b && r.at - first.at >= MIN_RETURN_MS);
          if (reply) {
            // A sector from before the first message (or after the reply)
            // cannot support the intermediate order. A tie cannot prove a return.
            const sector = ['s1', 's2'].find((k) => first.at < x[k] && x[k] < y[k] && y[k] < reply.at);
            const proven = !!sector && after < 0 && reply.at <= Math.min(x.elapsed, y.elapsed);
            const evidence = proven ? { sector, sectorTime: [x[sector], y[sector]] } : {};
            out.push(
              makeEvent(
                c,
                'exchange',
                proven ? 'pass' : 'review',
                a,
                b,
                l - 1,
                l,
                proven ? 'sector' : 'signal',
                { lap: l, deficit: -before, observed: after, frames: 192 },
                { net: false, turns: 2, signals: [first.at, reply.at], ...evidence }
              )
            );
          }
          continue;
        }
        let held = 0;
        for (let j = l + 1; j <= l + 2; j++) {
          if (!regular(j, a, b) || !equal(j, a, b) || gap(j, a, b) <= 0) break;
          held++;
        }
        const supported = explicit || forward;
        const valid = supported && y.pass !== a;
        const extra = { held, signals: feed.map((x) => x.at).slice(0, 8) };
        const risk =
          team(a, b) && !explicit
            ? 'team'
            : !valid
              ? 'order'
              : after - before > 8000
                ? 'abnormal'
                : held < 2 && !explicit
                  ? 'brief'
                  : 'sustained';
        const s = makeEvent(
          c,
          risk === 'sustained' ? 'pass' : 'review',
          risk === 'sustained' ? 'pass' : 'review',
          a,
          b,
          l - 1,
          l + held,
          risk,
          { lap: l, deficit: -before, observed: after, confirmed: explicit },
          extra
        );
        if (!moves.has(id)) moves.set(id, []);
        moves.get(id).push(s);
      }
    }
  }
  for (const run of runs.values()) flush(run);
  for (const seq of moves.values()) {
    for (let i = 0; i < seq.length; i++) {
      const first = seq[i],
        [a, b] = first.names;
      const eligible = (q) => ['sustained', 'brief'].includes(q?.trace.code);
      const series = [first];
      while (i + 1 < seq.length && series.length < 4) {
        const last = series.at(-1),
          next = seq[i + 1];
        if (
          !eligible(last) ||
          !eligible(next) ||
          last.names[0] === next.names[0] ||
          next.lap - last.lap > 2 ||
          !upTo(last.lap, next.lap, (l) => regular(l, a, b) && equal(l, a, b))
        )
          break;
        series.push(next);
        i++;
      }
      if (series.length === 1) {
        out.push(first);
        continue;
      }
      const last = series.at(-1),
        net = series.length % 2 === 1;
      out.push(
        makeEvent(
          c,
          'exchange',
          'pass',
          a,
          b,
          first.lap - 1,
          last.lap,
          'return',
          {
            lap: first.lap,
            observed: gap(last.lap, a, b),
            deficit: first.deficit,
            frames: 96 * series.length,
            confirmed: series.every((x) => x.confirmed),
          },
          { turns: series.length, net, held: last.trace.held, turnLaps: series.map((x) => x.lap) }
        )
      );
    }
  }
}

export function detectField(field, { complete = false } = {}) {
  const c = indexField(field),
    out = [];
  windows(c, out);
  onTrack(c, out);
  for (const s of out) if (s.trace.group === 'offset') s.trace.cycle = cycleContext(c, s);
  const last = field.laps,
    final = [...(c.table.get(last)?.keys() || [])];
  if (
    complete &&
    final.length >= 2 &&
    final.length === field.drivers.length &&
    c.regular(last, final[0], final[1])
  ) {
    const gap = -c.gap(last, final[1], final[0]);
    if (gap >= 0 && gap <= 120)
      out.push(
        makeEvent(c, 'finish', 'finish', final[0], final[1], last, last, 'line', {
          gap,
          confirmed: true,
        })
      );
  }
  return out.sort(
    (a, b) =>
      a.lap - b.lap ||
      a.trace.group.localeCompare(b.trace.group) ||
      a.names.join().localeCompare(b.names.join())
  );
}

// Projects restore only values used by the editor. Never interpret imported
// notes, file paths or HTML as executable content or UI labels.
export function restoreTrace(input, s) {
  if (input === undefined) return undefined;
  const t = input;
  ok(t && typeof t.race === 'string' && /^[A-Z0-9_-]{1,32}$/.test(t.race));
  ok(['pit', 'pass', 'exchange', 'duel', 'finish'].includes(t.group));
  const expected = {
    pit: ['under', 'over'],
    pass: ['pass'],
    exchange: ['pass'],
    duel: ['chase'],
    finish: ['finish'],
  };
  ok(expected[t.group].includes(s.kind) && s.source === 'scan');
  const codes = {
    pit: ['exit', 'ahead', 'behind', 'level'],
    pass: ['sustained'],
    exchange: ['sector', 'return'],
    duel: ['close'],
    finish: ['line'],
  };
  ok(codes[t.group].includes(t.code) && typeof s.confirmed === 'boolean');
  ok(int(t.from, 1, MAX_LAPS) && int(t.to, t.from, MAX_LAPS) && inRange(s.lap, t.from, t.to));
  ok(Array.isArray(t.proof) && t.proof.length === t.to - t.from + 1);
  const proof = t.proof.map((r, i) => {
    ok(Array.isArray(r) && r.length === 8 && r[0] === t.from + i);
    ok(
      r.every((v) => int(v, 0, 999999999)) &&
        r[1] > 0 &&
        r[2] > 0 &&
        r[3] <= 3 &&
        r[4] <= r[0] &&
        r[5] <= r[0] &&
        int(r[6], 1, 32) &&
        int(r[7], 1, 32)
    );
    ok(r[6] !== r[7] && (r[6] - r[7]) * (r[1] - r[2]) >= 0);
    if (i) {
      const prev = t.proof[i - 1];
      ok(r[1] > prev[1] && r[2] > prev[2]);
      ok(r[4] === prev[4] + (r[3] & 1) && r[5] === prev[5] + (r[3] >> 1));
    }
    return r.slice();
  });
  const saved = {
    race: t.race,
    code: t.code,
    group: t.group,
    from: t.from,
    to: t.to,
    yellow: t.yellow === true,
    proof,
  };
  const diff = ([, a, b]) => b - a;
  if (t.group === 'pit') {
    ok(!s.confirmed && ['line', 'S2'].includes(t.base) && t.post === t.to && t.from === s.lap - 1);
    ok(int(s.stint, 1, STOP_WINDOW) && int(s.deficit, 1, 4000));
    ok(t.lateLap === s.lap + s.stint && int(t.post, t.lateLap, t.lateLap + 1));
    ok(t.rawLap === t.post - 1 && t.early === Number(s.kind === 'over') && int(t.spread, 1, 6));
    ok(t.spread === Math.abs(proof[0][6] - proof[0][7]) && proof[0][4] === proof[0][5]);
    // Validate both visits in driver order, including the credited CSV case
    // in which the second stop is already reflected at the final crossing.
    for (const [lap, , , bits] of proof) {
      const mask = lap === s.lap ? 1 << t.early : lap === t.lateLap ? 1 << (1 - t.early) : 0;
      ok(bits === mask);
    }
    ok(diff(proof.at(-1)) === s.observed && diff(proof.at(-2)) === s.rawFirst);
    ok(s.gain + s.pitAdv - s.deficit === s.observed);
    ok(
      s.observed > 0
        ? ['ahead', 'exit'].includes(t.code)
        : t.code === (s.observed < 0 ? 'behind' : 'level')
    );
    ok(s.kind === 'under' || s.observed > 0);
    if (s.stops) ok(t.slow === s.stops.some((r) => r.box >= 5000));
    if (t.base === 'S2') {
      ok(diff(proof[0]) > 0);
      ok(
        Array.isArray(t.baseTime) &&
          t.baseTime.length === 2 &&
          t.baseTime.every((v, i) => int(v, proof[0][i + 1] + 1, proof[1][i + 1] - 1))
      );
      ok(t.baseTime[0] - t.baseTime[1] === s.deficit);
      saved.baseTime = t.baseTime.slice();
    } else ok(diff(proof[0]) === -s.deficit);
    for (const k of ['base', 'post', 'lateLap', 'rawLap', 'early', 'spread']) saved[k] = t[k];
    saved.slow = t.slow === true;
  } else if (t.group === 'duel') {
    ok(
      !s.confirmed &&
        s.lap === t.from &&
        diff(proof[0]) === -s.deficit &&
        diff(proof.at(-1)) === s.observed
    );
    ok(
      proof.length >= 3 &&
        proof.every(
          (r) => !r[3] && r[4] === r[5] && r[6] === r[7] + 1 && diff(r) < 0 && diff(r) >= -1000
        )
    );
    ok(t.closest === Math.min(...proof.map((r) => -diff(r))));
    saved.closest = t.closest;
  } else if (t.group === 'finish') {
    ok(t.to === t.from && s.gap === diff(proof[0]) && int(s.gap, 0, 120) && s.winner === 0);
    ok(!proof[0][3] && proof[0][6] === 1 && proof[0][7] === 2);
  } else {
    ok(
      s.move === 'clear' &&
        s.lap === t.from + 1 &&
        int(s.deficit, 1, 4000) &&
        diff(proof[0]) === -s.deficit
    );
    ok(proof.every((r, i) => r[4] === r[5] && (!i || !r[3])));
    if (t.code !== 'sector') {
      ok(int(t.held, 0, 2));
      saved.held = t.held;
    }
    if (t.signals != null) {
      const start = Math.max(proof[0][1], proof[0][2]),
        end = Math.max(proof[1][1], proof[1][2]);
      ok(
        Array.isArray(t.signals) &&
          t.signals.length <= 8 &&
          t.signals.every((x, i) => int(x, start + 1, end) && (!i || x >= t.signals[i - 1]))
      );
      saved.signals = t.signals.slice();
    }
    if (t.group === 'pass') {
      // A marked CSV pass can occur on the last lap. A feed-only pass must
      // retain the lead at two subsequent crossings and stays unconfirmed.
      ok(Array.isArray(t.signals) && s.confirmed === (t.signals.length === 0));
      ok(t.to === s.lap + t.held && (s.confirmed || t.held === 2));
      ok(s.observed === diff(proof[1]) && proof.slice(1).every((r) => diff(r) > 0));
    } else {
      ok(s.observed === diff(proof.at(-1)) && s.observed !== 0 && t.net === s.observed > 0);
      ok(int(t.turns, 2, 4) && t.net === (t.turns % 2 === 1));
      saved.turns = t.turns;
      saved.net = t.net;
      if (t.code === 'sector') {
        ok(!s.confirmed && t.turns === 2 && t.to === s.lap && t.signals?.length === 2);
        const [first, reply] = t.signals;
        ok(reply - first >= MIN_RETURN_MS && reply <= Math.min(proof[1][1], proof[1][2]));
        ok(['s1', 's2'].includes(t.sector) && Array.isArray(t.sectorTime) && t.sectorTime.length === 2);
        const [a, b] = t.sectorTime;
        ok(int(a, first + 1, reply - 1) && int(b, a + 1, reply - 1));
        saved.sector = t.sector;
        saved.sectorTime = [a, b];
      } else {
        const turns = t.turnLaps;
        ok(
          Array.isArray(turns) && turns.length === t.turns && turns[0] === s.lap && turns.at(-1) === t.to
        );
        ok(turns.every((lap, i) => !i || int(lap, turns[i - 1] + 1, turns[i - 1] + 2)));
        let ahead = false;
        for (const row of proof) {
          if (turns.includes(row[0])) ahead = !ahead;
          ok(ahead ? diff(row) > 0 : diff(row) < 0);
        }
        saved.turnLaps = turns.slice();
      }
    }
  }
  return saved;
}

// The order at a single crossing and the order over an entire pit cycle
// answer different questions. Report both without awarding a second pass.
function cycleContext(c, s) {
  const t = s.trace,
    [a, b] = s.names,
    at = t.rawLap ?? s.lap;
  const entry = c.field.basis === 'entry';
  const point = (lap) => {
    const x = c.get(lap, a),
      y = c.get(lap, b);
    const done = (r) => (entry && r.pit ? r.prior : r.stops);
    return { lap, delta: y.elapsed - x.elapsed, a: done(x), b: done(y) };
  };
  const find = (direction) => {
    for (let lap = at + direction; lap >= 1 && lap <= c.field.laps; lap += direction) {
      if (!c.clean(lap, a, b)) break;
      if (entry && (c.get(lap, a).pit || c.get(lap, b).pit)) continue;
      if (c.equal(lap, a, b)) return point(lap);
    }
    return null;
  };
  const before = find(-1),
    during = point(at),
    after = find(1);
  let verdict = 'open';
  if (before && after) {
    if (!before.delta || !after.delta) verdict = 'level';
    else if (before.delta * after.delta < 0) verdict = 'changed';
    else if (during.delta * after.delta < 0) verdict = 'temporary';
    else verdict = t.code === 'unequal' ? 'restored' : 'unchanged';
  }
  return { before, during, after, verdict, direct: t.direct === true };
}
