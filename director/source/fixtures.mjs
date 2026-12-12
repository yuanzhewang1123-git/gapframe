// Fictional 28-lap event. The leader and pursuer stop two laps apart.
// One pair swaps through the stops, another on track, and the final pair has
// an unexplained position change that should never be animated automatically.
export function makeRidge() {
  const rows = ['session,lap,driver,elapsed_s,pit,pit_loss_s,flag,pass_on'];
  const ids = ['RAE', 'KAI', 'JON', 'VEG', 'NEO', 'FAE'];
  for (let lap = 1; lap <= 28; lap++) {
    const margin = lap < 9 ? -750 : lap < 23 ? 950 : Math.round(950 - ((lap - 23) * 887) / 5);
    for (let i = 0; i < ids.length; i++) {
      const pair = Math.floor(i / 2),
        second = !!(i % 2);
      const stop = pair === 0 ? (second ? 11 : 9) : 14;
      const loss = pair === 0 ? (second ? 20150 : 19800) : 20000;
      const base = lap * 93100 + Math.round(210 * Math.sin(lap * 0.57 + pair)) + pair * 24000;
      const gap =
        pair === 0
          ? margin - (lap >= 9 ? 350 : 0)
          : pair === 1
            ? lap < 16
              ? -590
              : 310
            : lap < 23
              ? -660
              : 230;
      const t = base + (lap >= stop ? loss : 0) + (second ? gap : 0);
      const pass = lap === 16 && ids[i] === 'JON' ? 'VEG' : '';
      rows.push(
        [
          'RIDGE',
          lap,
          ids[i],
          (t / 1000).toFixed(3),
          +(lap === stop),
          lap === stop ? (loss / 1000).toFixed(3) : '',
          'G',
          pass,
        ].join(',')
      );
    }
  }
  return rows.join('\n') + '\n';
}
