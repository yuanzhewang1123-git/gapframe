// A compressed, fictional sprint with an eight-second pre-roll. The source
// camera and the analysis consume separate, explicit timing and picture cues.
export function practiceRace() {
  const cars = [
    ['FOX', 'McLaren', 'FB8E16', [12540, 23730, 36620, 49400, 61700, 74000, 85600, 97300]],
    ['SKY', 'Glacier', '69AAFF', [12000, 24000, 36000, 48000, 60000, 72000, 84000, 96000]],
    ['RIV', 'Mercedes', '2AD4BB', [14000, 26000, 37600, 50100, 67000, 79000, 91000, 103000]],
    ['SOL', 'Ferrari', 'E8002D', [15200, 27200, 38500, 55000, 66400, 77800, 89500, 101300]],
    ['ION', 'Violet', 'AD92FC', [22600, 34150, 44800, 56320, 68600, 78900, 90700, 102800]],
    ['KAI', 'Ocean', '34D2B0', [21000, 33000, 44000, 56000, 68000, 80000, 92000, 104000]],
  ];
  const drivers = cars.map(([code, team, color], i) => ({ code, team, color, number: i + 1 }));
  const rows = cars.flatMap(([car, , , times]) =>
    times.map((elapsed, i) => {
      const lap = i + 1;
      const stop = car === 'SOL' ? 3 : car === 'RIV' ? 4 : 0;
      const row = {
        car,
        lap,
        elapsed,
        pit: lap === stop,
        flag: 'G',
        tyre: stop && lap > stop ? 'HARD' : 'MEDIUM',
      };
      if (row.pit) {
        const atIn = car === 'SOL' ? 36000 : 49000;
        const stopMs = car === 'SOL' ? 2100 : 2700;
        Object.assign(row, {
          stopMs,
          stopSource: 'sample',
          pitMs: 5900 + stopMs,
          atIn,
          atOut: atIn + 5900 + stopMs,
        });
      }
      return row;
    })
  );
  const exchanges = [
    { a: 'FOX', b: 'SKY', at: 14000 },
    { a: 'SKY', b: 'FOX', at: 25000 },
    { a: 'ION', b: 'KAI', at: 77000 },
  ];
  return JSON.stringify({
    format: 'gapframe-race-v1',
    race: 'SPRINT',
    title: 'Sprint · 01',
    drivers,
    laps: 8,
    rows,
    exchanges,
  });
}
