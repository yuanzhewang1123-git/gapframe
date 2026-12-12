// Analyze locally supplied results, lap times, stops and control messages.
// With no selection, list the candidates. With an index, emit its import CSV.
import { readFileSync } from 'node:fs';
import { writeStory } from '../src/model.mjs';
import { shortlist } from '../src/quality.mjs';
import { asCSV } from './window.mjs';

const [path, index] = process.argv.slice(2);
if (!path) throw Error('Usage: node tools/scan.mjs race.json [1|2|3]');
const data = JSON.parse(readFileSync(path, 'utf8'));
for (const name of ['laps', 'results', 'control', 'pit']) {
  if (!Array.isArray(data[name])) throw Error('Missing array ' + name);
}
const picks = shortlist(data);
if (!picks.length) throw Error('No adjacent pair passed the screening checks. Review the source data.');
if (index === undefined) {
  const code = (n) => data.codes?.[n] || 'C' + n;
  const list = picks.map(({ first, second, analysis, story }, i) => {
    const pair = { a: code(first), b: code(second) };
    const copy = writeStory(pair, analysis, analysis.stories[story], 'en');
    return {
      pick: i + 1,
      pair: pair.a + ' / ' + pair.b,
      interval: 'L' + analysis.start.lap + '–' + analysis.end.lap,
      pitch: copy.title,
    };
  });
  console.table(list);
  console.log(
    'These are leads based on the classification. Check line timing and decisions before use.'
  );
} else {
  if (!/^[123]$/.test(index) || !picks[Number(index) - 1]) throw Error('Select a listed candidate.');
  process.stdout.write(asCSV(picks[Number(index) - 1].analysis.points));
}
