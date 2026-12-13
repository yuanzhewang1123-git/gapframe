import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { cars, fps, framesAt, parseScript, readRace, scanRace } from './events.mjs';
import { makeRidge } from './fixtures.mjs';

test('packed cars share the front-wing geometry used by the timing model', () => {
  for (const name of Object.keys(cars)) {
    const buf = gunzipSync(readFileSync(new URL('./models/' + name + '.car.gz', import.meta.url)));
    const count = buf.readUInt32LE(0);
    const header = JSON.parse(buf.subarray(4, 4 + count).toString('utf8'));
    assert.equal(header.key, name);
    assert.equal(header.nose, 2.775);
    assert.equal(header.tail, -2.556);
    assert.equal(header.width, 2.04);
    const batches = header.batches;
    assert.equal(batches.length, 5);
    assert.deepEqual(batches[0].pivot, [0, 0, 0]);
    assert.equal(new Set(batches.slice(1).map((b) => b.pivot.join(','))).size, 4);
    let offset = 4 + count;
    for (const batch of batches) {
      assert.equal(batch.i % 3, 0);
      assert.equal(
        batch.groups.reduce((n, p) => n + p[1], 0),
        batch.i
      );
      assert(batch.groups.every(([paint, n]) => paint < header.paints.length && n > 0 && n % 3 === 0));
      offset += batch.v * 9;
      const width = batch.v >= 65536 ? 4 : 2;
      for (let j = 0; j < batch.i; j++) {
        const idx = buf.readUIntLE(offset, width);
        assert(idx < batch.v);
        offset += width;
      }
    }
    assert.equal(offset, buf.length);
  }
});
test('the two-race batch and the local showcase use the checked fixtures', () => {
  const get = (name) => readFileSync(new URL('./samples/' + name, import.meta.url), 'utf8');
  assert.equal(get('ridge.csv'), makeRidge());
  const events = scanRace(readRace(makeRidge()));
  assert.deepEqual(
    events.map((s) => [s.lap, s.kind]),
    [
      [9, 'under'],
      [16, 'pass'],
      [23, 'review'],
      [28, 'finish'],
    ]
  );
  assert.equal(events[0].pitAdv, 350);
  assert.equal(events[0].observed, 950);
  assert.equal(events[3].gap, 63);
  const shots = parseScript(get('last-lap.txt'));
  assert.deepEqual(
    shots.map((s) => s.kind),
    ['bend', 'pass', 'finish']
  );
  assert.equal(shots[1].move, 'clear');
  assert.equal(shots[2].gap, 38);
  assert.equal(shots[2].winner, 0);
  assert.equal(framesAt(shots), fps * 17);
});

test('the neutral imported-team chassis has independent wheel pivots and no sponsor paint layer', () => {
  const blob = gunzipSync(readFileSync(new URL('./models/neutral.car.gz', import.meta.url)));
  const head = JSON.parse(blob.subarray(4, 4 + blob.readUInt32LE(0)).toString());
  assert.equal(head.key, 'neutral');
  assert.equal(head.batches.length, 5);
  assert(head.paints.includes('Livery / editable'));
  assert(!head.paints.some((n) => /Brackley|Scuderia|Woking/.test(n)));
  assert.equal(head.nose, 2.775);
  assert(head.width > 2 && head.width <= 2.04);
});
