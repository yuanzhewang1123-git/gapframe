import { strategic } from './events.mjs';
import { serviceTiming, stopsFor } from './service.mjs';

export function pitBeat(s, p) {
  const r = strategic(s);
  const stage = p < 0.14 ? 0 : p < 0.39 ? 1 : p < 0.58 ? 2 : p < 0.77 ? 3 : p < 0.88 ? 4 : 5;
  const lap =
    s.source === 'script' && !s.lapGiven
      ? null
      : stage === 0 && s.trace?.base === 'line'
        ? s.trace.from
        : stage === 5 && s.trace?.post
          ? s.trace.post
          : stage === 2 && s.trace?.rawLap
            ? s.trace.rawLap
            : s.lap + (stage >= 3 ? s.stint : 0);
  const { car, t, boxNow } = serviceTiming(s, p),
    stop = stopsFor(s)[car];
  return {
    stage,
    lap,
    car,
    t,
    box: boxNow,
    lane: stop.lane,
    verdict: stage === 5 ? r.after : null,
    provisional: stage === 2 && Number.isFinite(s.rawFirst) ? s.rawFirst : null,
  };
}
export function exchangeView(s, p) {
  if (s.trace?.group !== 'exchange') return { shot: s, p };
  const n = s.trace.turns,
    part = Math.min(Math.floor(p * n), n - 1);
  const shot = { ...s, frames: Math.round(s.frames / n), lap: s.trace.turnLaps?.[part] ?? s.lap };
  if (part % 2) {
    for (const k of ['names', 'skins', 'colors', 'neutral']) if (s[k]) shot[k] = [s[k][1], s[k][0]];
    shot.side = -s.side;
  }
  return { shot, p: p * n - part, part };
}

// Use discrete values for the clock. Only the illustrative spacing blends
// between crossings, centred on the displayed pair of readings.
export function battleBeat(s, p) {
  if (s.trace?.group !== 'duel' || !s.trace.proof?.length) return null;
  const rows = s.trace.proof,
    n = rows.length;
  const at = Math.min(n - 1, Math.max(0, Math.floor(p * n)));
  const gap = (i) => rows[i][1] - rows[i][2];
  const x = Math.min(n - 1, Math.max(0, p * n - 0.5));
  const i = Math.floor(x),
    q = x - i;
  const eased = q * q * (3 - 2 * q);
  const spacing = gap(i) + (gap(Math.min(i + 1, n - 1)) - gap(i)) * eased;
  return { at, lap: rows[at][0], margin: gap(at), closest: s.trace.closest, spacing };
}
