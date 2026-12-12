// Local, aggregate-only coverage audit. Supply one authorized race file per event.
import { readFileSync } from 'node:fs';
import { eligible, auditPair, shortlist } from '../src/quality.mjs';
import { analyze, writeStory, subtitle } from '../src/model.mjs';

const paths = process.argv.slice(2);
if (!paths.length) throw Error('Usage: node tools/measure.mjs samples/race.json [more events...]');
const events = new Set();
const counts = {
  events: 0,
  pairs: 0,
  passed: 0,
  flagged: 0,
  noWindow: 0,
  noFinish: 0,
  eventsWithPitches: 0,
  pitches: 0,
  leaders: 0,
  leadersWithTenLaps: 0,
  textChecks: 0,
};
for (const file of paths) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const cars = eligible(data.results);
  const id = data.results[0]?.session_key;
  if (!id || events.has(id)) throw Error('Missing or duplicate session key');
  events.add(id);
  const stories = shortlist(data);
  counts.events++;
  counts.pitches += stories.length;
  if (stories.length) counts.eventsWithPitches++;
  for (let i = 0; i < cars.length; i++)
    for (let j = i + 1; j < cars.length; j++) {
      const first = cars[i].driver_number,
        second = cars[j].driver_number;
      counts.pairs++;
      let sample;
      try {
        sample = auditPair({ ...data, first, second });
      } catch (error) {
        if (error.message.includes('penalty flagged')) counts.flagged++;
        else if (error.message.includes('No clean closing window')) counts.noWindow++;
        else if (error.message.includes('No end-of-session')) counts.noFinish++;
        else throw error;
        continue;
      }
      counts.passed++;
      const n = sample.rows.length - 1;
      if (cars[i].position === 1 && cars[j].position === 2) {
        counts.leaders++;
        if (n === 10) counts.leadersWithTenLaps++;
      }
      const interval = analyze(sample.rows, n);
      const pair = { a: 'C' + first, b: 'C' + second };
      for (const lang of ['en', 'zh'])
        for (const s of interval.stories) {
          const copy = writeStory(pair, interval, s, lang);
          const output = [copy.news, copy.formula, subtitle(copy.cues)];
          if (output.some((value) => !value || /undefined|NaN|Infinity/.test(value)))
            throw Error('Invalid draft');
          counts.textChecks++;
        }
    }
}
console.log(JSON.stringify(counts, null, 2));
