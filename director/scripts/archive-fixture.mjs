// Generated on demand for tests. No feed responses are checked in.
export const start = Date.parse('2024-05-01T12:03:00Z');
export const at = (ms) => new Date(start + ms).toISOString();
export function archiveFixture({ failed = false } = {}) {
  const event = {
    session_key: 12345,
    year: 2024,
    country_name: 'Harbor',
    circuit_short_name: 'Bay',
    session_name: 'Race',
    session_type: 'Race',
    is_cancelled: false,
    date_start: at(-180000),
    date_end: at(1000000),
  };
  const data = {
    session_result: [],
    drivers: [],
    laps: [],
    race_control: [
      { date: at(-1800), message: 'SESSION STARTED' },
      { date: at(570000), message: 'CHEQUERED FLAG', flag: 'CHEQUERED' },
    ],
    stints: [],
    pit: [],
    overtakes: [
      { date: at(150000), overtaking_driver_number: 33, overtaken_driver_number: 44, position: 1 },
      { date: at(321700), overtaking_driver_number: 72, overtaken_driver_number: 71, position: 3 },
    ],
  };
  for (const [number, code, offsets, pit] of [
    [33, 'GUL', [520, 600, 0, 0, 0, 0, 0, 0, 0]],
    [44, 'FOX', [0, 0, 500, 600, 800, 1200, 1500, 1800, 2100]],
    [71, 'ICE', [5400, 5440, 5460, 5470, 14700, 26300, 26200, 26500, 26700], 5],
    [
      72,
      'ASH',
      [
        4800,
        4800,
        4800,
        4800,
        5000,
        14900,
        failed ? 25200 : 27100,
        failed ? 25300 : 27400,
        failed ? 25400 : 27600,
      ],
      6,
    ],
  ]) {
    const finish = 540000 + offsets.at(-1);
    data.drivers.push({
      driver_number: number,
      name_acronym: code,
      team_name: code + ' Racing',
      team_colour: number % 2 ? 'f29432' : '4CD0E2',
    });
    data.session_result.push({
      driver_number: number,
      position: 1,
      dnf: false,
      dns: false,
      dsq: false,
      number_of_laps: offsets.length,
      duration: finish / 1000,
      gap_to_leader: (finish - 540000) / 1000,
    });
    let prev = 0;
    offsets.forEach((x, i) => {
      const lap = i + 1,
        elapsed = lap * 60000 + x;
      const duration = elapsed - prev + (i ? 0 : 400 + number);
      const s1 = lap === pit + 1 ? duration / 1000 - 40 : 20;
      data.laps.push({
        driver_number: number,
        lap_number: lap,
        date_start: at(prev),
        lap_duration: duration / 1000,
        is_pit_out_lap: lap === pit + 1,
        duration_sector_1: s1,
        duration_sector_2: 20,
        duration_sector_3: duration / 1000 - 20 - s1,
      });
      if (pit === lap) {
        data.pit.push({
          driver_number: number,
          lap_number: lap,
          lane_duration: 22.1,
          stop_duration: number === 71 ? 2.4 : null,
          date: at(elapsed + 11000),
        });
        data.stints.push(
          { driver_number: number, lap_start: 1, lap_end: lap, compound: 'MEDIUM' },
          { driver_number: number, lap_start: lap + 1, lap_end: 9, compound: 'HARD' }
        );
      }
      prev = elapsed;
    });
  }
  data.session_result
    .sort((a, b) => a.duration - b.duration)
    .forEach((row, i) => (row.position = i + 1));
  for (const list of Object.values(data)) for (const row of list) row.session_key = event.session_key;
  return { event, data };
}
