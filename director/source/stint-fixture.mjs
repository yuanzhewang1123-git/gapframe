// A fictional two-stop race contrasts equal pace with different service.
// The last pairing changes order without a pass marker. It stays in review.
export function makeStintRace() {
  const entrants = [
    ['SOL', 'Ferrari', 'E8002D'],
    ['RIV', 'Mercedes', '2AD4BB'],
    ['FOX', 'McLaren', 'FB8E16'],
    ['SKY', 'Glacier', '69AAFF'],
    ['ION', 'Violet', 'BD92FC'],
    ['KAI', 'Ocean', '35CED6'],
    ['LUX', 'Slate', 'DDE4EF'],
    ['FIN', 'Pine', '42CF95'],
  ];
  const drivers = entrants.map(([code, team, color], i) => ({ code, number: i + 1, team, color }));
  const rows = [],
    exchanges = [];
  for (let l = 1; l <= 22; l++) {
    for (let n = 0; n < 4; n++) {
      const laps = n === 0 ? [6, 16] : [7, 17];
      const late = [7, 17];
      const reference =
        88000 * l + 14500 * n + late.reduce((t, v) => t + (l === v ? 2700 : l > v ? 21000 : 0), 0);
      const gaps = [
        l < 6
          ? 1200
          : l === 6
            ? 3900
            : l === 7
              ? 21200
              : l < 11
                ? -600
                : l < 15
                  ? 740
                  : l === 15
                    ? 1200
                    : l === 16
                      ? 3900
                      : l === 17
                        ? 22200
                        : 400,
        l <= 3 ? 540 : l === 4 ? -270 : l < 10 ? 620 : 1430,
        l < 4 ? 1800 : l <= 12 ? 980 - (l - 4) * 70 : -480,
        l < 20 ? 1450 : -820,
      ];
      for (let k = 0; k < 2; k++) {
        const car = drivers[2 * n + k].code,
          elapsed = reference + (k ? 0 : gaps[n]);
        const stops = k ? late : laps,
          pit = stops.includes(l);
        const row = {
          car,
          lap: l,
          pit,
          elapsed,
          flag: 'G',
          tyre: l <= stops[0] ? 'SOFT' : l <= stops[1] ? 'MEDIUM' : 'HARD',
        };
        if (pit) {
          const stopMs = n === 0 && !k && l === 16 ? 3300 : 2300;
          Object.assign(row, {
            pitMs: 22000 + stopMs,
            stopMs,
            stopSource: 'sample',
            atIn: elapsed - 2000,
            atOut: elapsed + 20000 + stopMs,
          });
        }
        rows.push(row);
      }
    }
  }
  for (const [a, b, lap] of [
    ['FOX', 'SKY', 4],
    ['SKY', 'FOX', 5],
    ['RIV', 'SOL', 11],
    ['ION', 'KAI', 13],
  ]) {
    exchanges.push({ a, b, at: rows.find((r) => r.lap === lap && r.car === a).elapsed - 52000 });
  }
  return JSON.stringify({
    format: 'gapframe-race-v1',
    race: 'DUSK',
    title: 'Dusk Circuit',
    drivers,
    laps: 22,
    rows,
    exchanges,
  });
}
