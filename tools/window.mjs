// Offline converter. Works on local, authorized JSON exports, no network access.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { makeWindow } from '../src/window.mjs';
export { makeWindow };

export function asCSV(rows) {
  return ['lap,gap_s', ...rows.map((r) => r.lap + ',' + (r.gap / 1000).toFixed(3))].join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [lpath, rpath, a, b, n, finish] = process.argv.slice(2);
  if (!finish)
    throw Error(
      'Usage: node tools/window.mjs laps.json results.json A B N actual_finish_gap_in_seconds'
    );
  const load = (p) => JSON.parse(readFileSync(p, 'utf8'));
  process.stdout.write(
    asCSV(makeWindow(load(lpath), load(rpath), Number(a), Number(b), Number(n), finish))
  );
}
