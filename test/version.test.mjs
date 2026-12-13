import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nextVersion, prepareRelease } from '../tools/version.mjs';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const local = (name) => JSON.parse(read(name));
const version = local('package.json').version;
const label = 'v' + version;

test('a release increments the chosen component and resets smaller components', () => {
  assert.equal(nextVersion('2.9.19', 'patch'), '2.9.20');
  assert.equal(nextVersion('2.9.19', 'minor'), '2.10.0');
  assert.equal(nextVersion('2.9.19', 'major'), '3.0.0');
  for (const value of ['v1', '2.01.0', '3.4', '2.3.1-alpha', '1.2.3.4'])
    assert.throws(() => nextVersion(value, 'minor'));
  assert.throws(() => nextVersion(version, 'fix'));
});
test('both packages, lockfiles and release notes agree on the latest version', () => {
  for (const dir of ['', 'director/']) {
    assert.equal(local(dir + 'package.json').version, version);
    const lock = local(dir + 'package-lock.json');
    assert.equal(lock.version, version);
    assert.equal(lock.packages[''].version, version);
  }
  assert.equal(read('CHANGELOG.md').match(/^## (v[\d.]+)/m)?.[1], label);
  assert(read('README.md').includes('/releases/tag/' + label + ')'));
});
test('all application entry points show the same release and link to that exact tag', () => {
  for (const path of ['index.html', 'strategy.html', 'studio.html', 'director/index.html']) {
    const html = read(path);
    assert(html.includes('<meta name="gapframe-version" content="' + label + '"'), path);
    assert(html.includes('github.com/yuanzhewang1123-git/gapframe/releases/tag/' + label + '"'), path);
    assert(html.includes('>' + label + '</'), path);
    assert(!html.includes('__GF_VERSION__'), path);
  }
});
test('release preparation validates the whole set before editing and preserves older entries', (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'gapframe-release-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  mkdirSync(join(temp, 'director'));
  const from = (path) => readFileSync(join(temp, path), 'utf8');
  const files = [
    'package.json',
    'package-lock.json',
    'director/package.json',
    'director/package-lock.json',
  ];
  for (const name of [...files, 'README.md', 'CHANGELOG.md'])
    writeFileSync(join(temp, name), read(name));
  const broken = join(temp, 'director/package-lock.json');
  writeFileSync(broken, JSON.stringify({ ...local('director/package-lock.json'), version: '0.0.0' }));
  assert.throws(() => prepareRelease(temp, 'patch', 'Test only'), /inconsistent/);
  assert.equal(from('package.json'), read('package.json'));
  writeFileSync(broken, read('director/package-lock.json'));
  assert.throws(() => prepareRelease(temp, 'patch', ''), /summary/);
  const next = prepareRelease(temp, 'patch', 'Test only');
  assert.equal(next, nextVersion(version, 'patch'));
  for (const name of files) {
    const data = JSON.parse(from(name));
    assert.equal(data.version, next);
    if (name.includes('lock')) assert.equal(data.packages[''].version, next);
  }
  assert(from('CHANGELOG.md').includes('## v' + next + '\n\nTest only\n\n## ' + label));
  assert(from('README.md').includes('/releases/tag/v' + next + ')'));
});
