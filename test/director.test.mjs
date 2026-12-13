import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { makeStintRace } from '../director/source/stint-fixture.mjs';
import { parseField, detectField } from '../director/source/field.mjs';
import { clockSplit, pairedExample, stopsFor } from '../director/source/service.mjs';
import { fps, framesAt, strategic } from '../director/source/events.mjs';
import { formatCaptions } from '../director/source/director.mjs';
const asset = (file) => new URL('../' + file, import.meta.url);
const read = (file) => readFileSync(asset(file), 'utf8');
const example = (name) => JSON.parse(read('media/examples/' + name + '.gfd.json'));

test('public timing download is exactly the fictional in-browser session', () => {
  const raw = read('media/examples/Dusk.race.json');
  assert.deepEqual(JSON.parse(raw), JSON.parse(makeStintRace()));
  assert.equal(detectField(parseField(raw)).filter((s) => s.trace.group === 'pit').length, 2);
  assert.deepEqual(
    readdirSync(asset('media/examples/')).filter((n) => n.endsWith('.race.json')),
    ['Dusk.race.json']
  );
  assert.doesNotMatch(read('director/index.html'), /<script id="gf-session"/);
});
test('public projects have no imported races and match their film duration', () => {
  for (const [id, seconds] of [
    ['Undercut', 14],
    ['Undercut-Held', 14],
    ['Overcut', 14],
    ['Race-34s', 34],
    ['Race-15s', 15],
    ['Last-Lap-17s', 17],
  ]) {
    const project = example(id);
    assert.equal(project.format, 'gapframe-director-1');
    assert(
      project.list.every((s) => !s.imported && !s.trace),
      id
    );
    assert.equal(framesAt(project.list), fps * seconds, id);
    const film = readFileSync(asset('media/films/' + id + '.mp4'));
    assert.equal(film.toString('ascii', 4, 8), 'ftyp', id);
    assert(film.indexOf('moov') < film.indexOf('mdat'), id);
    if (id.startsWith('Race-'))
      assert.equal(read('media/films/' + id + '.srt'), formatCaptions(project.list, 'zh'));
  }
});
test('every published video frame has full duration, including the last', () => {
  const projects = new Set(readdirSync(asset('media/examples/')));
  for (const file of readdirSync(asset('media/films/')).filter((name) => name.endsWith('.mp4'))) {
    const film = readFileSync(asset('media/films/' + file));
    // The exports put the video track first, before audio, subtitles and media data.
    const header = film.indexOf('mdhd');
    const table = film.indexOf('stts');
    assert(header > 0 && header < table && table < film.indexOf('mdat'), file);
    assert.equal(film[header + 4], 0, file);
    const timescale = film.readUInt32BE(header + 16);
    assert(timescale > 0, file);
    let samples = 0;
    const runs = film.readUInt32BE(table + 8);
    for (let i = 0; i < runs; i++) {
      const start = table + 12 + i * 8;
      samples += film.readUInt32BE(start);
      assert.equal(film.readUInt32BE(start + 4) * fps, timescale, file + ' frame ' + samples);
    }
    assert(samples > 0, file);
    assert.equal(samples * timescale, film.readUInt32BE(header + 20) * fps, file);
    const id = file.slice(0, -4);
    if (projects.has(id + '.gfd.json')) assert.equal(samples, framesAt(example(id).list), file);
  }
});
test('synchronized edits differ by a second at the box and in the lane and only once in the outcome', () => {
  const [a, b] = ['Undercut', 'Undercut-Held'].map((id) => example(id).list[0]);
  assert.equal(a.lap, b.lap);
  assert.equal(a.stint, b.stint);
  assert.equal(a.gain, b.gain);
  assert.equal(a.deficit, b.deficit);
  assert.equal(clockSplit(a).rest, clockSplit(b).rest);
  assert.equal(clockSplit(b).lane, -1000);
  assert.equal(clockSplit(b).box, -1000);
  assert.equal(clockSplit(b).transit, 0);
  assert.deepEqual([strategic(a).after, strategic(b).after], [600, -400]);
  for (const shot of [a, b]) {
    assert.deepEqual(shot.stops, stopsFor(pairedExample(shot === a)));
  }
});
