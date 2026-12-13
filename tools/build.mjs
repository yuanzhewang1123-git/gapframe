import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCSV } from '../src/model.mjs';
import { studioRace, teams } from '../src/desk.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const release = 'v' + JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version;
const stamp = (text) => text.replaceAll('__GF_VERSION__', release);
const read = (part) => readFileSync(resolve(root, part), 'utf8');
const cases = [
  ['bay', '海湾夜赛', 'Bay Circuit', 'SOL', 'RIV', '2026.09.26'],
  ['ridge', '北岭大奖赛', 'North Ridge', 'KAI', 'AZU', '2026.06.21'],
  ['cape', '海角挑战赛', 'Cape Circuit', 'AVA', 'REN', '2026.05.17'],
].map(([key, zh, en, a, b, date]) => ({
  key,
  zh,
  en,
  a,
  b,
  date,
  mode: 'demo',
  source: 'Gapframe  /  Demo',
  rows: parseCSV(read('samples/' + key + '.csv')),
}));
const sample = JSON.parse(read('samples/race.json'));
if (!studioRace(sample, 1, true).length)
  throw Error('The synthetic race needs at least one eligible story.');
const jsLiteral = (d) => JSON.stringify(d).replaceAll('<', '\\u003c');
const paintKeys = ['', ...Object.keys(teams).map((k) => k + '-')].flatMap((prefix) =>
  ['top', 'hero', 'side'].map((k) => prefix + k)
);
const cars = Object.fromEntries(
  paintKeys.map((key) => {
    const data = readFileSync(resolve(root, 'src', key + '.webp'));
    if (data.subarray(8, 12).toString() !== 'WEBP') throw Error('Expected WebP artwork');
    return [key, 'data:image/webp;base64,' + data.toString('base64')];
  })
);
const js = [
  'model',
  'window',
  'quality',
  'desk',
  'archive',
  'story',
  'brand',
  'replay',
  'soundtrack',
  'aac',
  'cinema',
  'graphics',
  'mp4',
  'app',
]
  .map((part) => {
    const source = read('src/' + part + '.mjs');
    return source
      .replace(/^import\s+\{[^}]+\}\s+from ['"][^'"]+['"];$/gm, '')
      .replace(/^export /gm, '');
  })
  .join('\n')
  .replace(/\/\* CARS \*\/\s*\{\}/, () => jsLiteral(cars))
  .replace(/\/\* LIBRARY \*\/\s*\[\]/, () => jsLiteral(cases))
  .replace(/\/\* EVENT \*\/\s*\{\}/, () => jsLiteral(sample))
  .replace(/\/\* EXAMPLE \*\/\s*''/, () => jsLiteral(read('samples/bay.csv')));
const html = read('src/index.html')
  .replace('/* CSS */', () => read('src/style.css'))
  .replace('/* APP */', () => "'use strict';\n" + js);
if (
  /\/\* (APP|CARS|LIBRARY|EVENT|EXAMPLE|CSS) \*\//.test(html) ||
  !html.includes('const library = [{') ||
  /^import /m.test(html)
)
  throw Error('Incomplete inline bundle.');
// Check the final bundle after inlining the original artwork and timing fixtures.
new Function(js);
writeFileSync(resolve(root, 'studio.html'), stamp(html));
console.log('Built standalone studio.html with three pairs and one synthetic race.');
writeFileSync(resolve(root, 'index.html'), stamp(read('src/director.html')));
writeFileSync(resolve(root, 'strategy.html'), stamp(read('src/strategy.html')));
console.log('Built index.html for the Director showcase.');
