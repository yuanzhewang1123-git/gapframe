import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const file = fileURLToPath(import.meta.url);
const root = resolve(dirname(file), '..');
const pattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function nextVersion(current, change) {
  const i = ['major', 'minor', 'patch'].indexOf(change);
  if (i < 0 || !pattern.test(current)) throw Error('Use a stable version and major, minor or patch.');
  const numbers = current.split('.').map(Number);
  numbers[i]++;
  if (!numbers.every(Number.isSafeInteger)) throw Error('Version number too large.');
  return numbers.fill(0, i + 1).join('.');
}

export function prepareRelease(dir, change, note) {
  if (!note?.trim() || /[\r\n]/.test(note))
    throw Error('Provide a one-line change summary. See CHANGELOG.md.');
  const read = (path) => readFileSync(resolve(dir, path), 'utf8');
  const current = JSON.parse(read('package.json')).version;
  const version = nextVersion(current, change);
  const pending = new Map();
  for (const prefix of ['', 'director/']) {
    for (const name of ['package.json', 'package-lock.json']) {
      const path = prefix + name;
      const data = JSON.parse(read(path));
      const records = name === 'package.json' ? [data] : [data, data.packages['']];
      for (const record of records) {
        if (record.version !== current) throw Error('Check inconsistent version in ' + path);
        record.version = version;
      }
      pending.set(path, JSON.stringify(data, null, 2) + '\n');
    }
  }
  const link = (v) =>
    '[v' + v + '](https://github.com/yuanzhewang1123-git/gapframe/releases/tag/v' + v + ')';
  const readme = read('README.md');
  const history = read('CHANGELOG.md');
  const first = history.search(/^## v\d/m);
  if (!readme.includes(link(current)) || first < 0 || history.match(/^## v([\d.]+)/m)[1] !== current)
    throw Error('Check the current version in README.md and CHANGELOG.md.');
  pending.set('README.md', readme.replace(link(current), link(version)));
  const entry = '## v' + version + '\n\n' + note.trim() + '\n\n';
  pending.set('CHANGELOG.md', history.slice(0, first) + entry + history.slice(first));
  for (const [path, text] of pending) writeFileSync(resolve(dir, path), text);
  return version;
}

// Preparing a release only edits the checkout. The maintainer chooses which
// tested commit to tag and publish.
if (process.argv[1] && resolve(process.argv[1]) === file) {
  const version = prepareRelease(root, process.argv[2], process.argv.slice(3).join(' '));
  for (const [cwd, script] of [
    [resolve(root, 'director'), 'build.mjs'],
    [root, 'tools/build.mjs'],
  ]) {
    execFileSync(process.execPath, [script], { cwd, stdio: 'inherit' });
  }
  console.log('Prepared v' + version + '. Review the changes and run npm run check before publishing.');
}
