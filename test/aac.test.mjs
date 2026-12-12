import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measurePriming } from '../src/aac.mjs';
import { packVideo } from '../src/mp4.mjs';

test('encoder delay is measured from the actual mix at independent positions', () => {
  let seed = 1731;
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 2147483648 - 1;
  const source = Int16Array.from({ length: 720000 }, () => Math.round(8000 * rand()));
  for (const delay of [0, 960, 1024, 2112, 3073, 4096]) {
    const restored = Float32Array.from({ length: source.length + delay }, (_, j) =>
      j < delay ? 0 : source[j - delay] / 32768 + 0.019 * rand()
    );
    assert.equal(measurePriming(source, restored), delay);
  }
});
test('silence, unrelated media and a moving offset fail the AAC synchronization check', () => {
  const silent = new Int16Array(720000),
    empty = new Float32Array(724096);
  assert.throws(() => measurePriming(silent, empty));
  let r = 0;
  const noise = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
  const x = Int16Array.from(silent, () => 16384 * noise());
  const y = Float32Array.from(empty, () => noise());
  assert.throws(() => measurePriming(x, y));
  const drifting = Float32Array.from(empty, (_, i) =>
    i < 717000 ? x[i < 350000 ? i : i - 120] / 32768 : 0
  );
  assert.throws(() => measurePriming(x, drifting));
});
const packet = (n) => new Uint8Array(13 + (n % 3)).fill(n);
const frame = { index: 0, key: true, data: Uint8Array.of(1, 2, 3) };
const desc = Uint8Array.of(17, 136),
  avc = Uint8Array.of(1, 66, 0, 40);
test('AAC MP4 maps its edit to 48 kHz and keeps the movie duration in video ticks', async () => {
  const chunks = [0, 1, 2, 3, 4].map(packet);
  const track = { delay: 2112, chunks, description: desc };
  const blob = packVideo([frame], avc, 1920, 1080, 24, null, track);
  assert.equal(blob.type, 'video/mp4');
  const data = Buffer.from(await blob.arrayBuffer());
  for (const name of ['mp4a', 'esds', 'edts', 'elst', 'sbgp', 'sgpd', 'roll', 'soun'])
    assert(data.includes(name), name);
  const elst = data.indexOf('elst');
  assert.equal(data.readUInt32BE(elst + 8), 1);
  assert.equal(data.readUInt32BE(elst + 12), 1);
  assert.equal(data.readUInt32BE(elst + 16), 2112);
  const timing = data.lastIndexOf('stts');
  assert.equal(data.readUInt32BE(timing + 12), 5);
  assert.equal(data.readUInt32BE(timing + 16), 1024);
  const mdhd = data.lastIndexOf('mdhd');
  assert.equal(data.readUInt32BE(mdhd + 16), 48000);
  assert.equal(data.readUInt32BE(mdhd + 20), 5120);
  const where = data.readUInt32BE(data.lastIndexOf('stco') + 12);
  assert.equal(where, data.indexOf('mdat') + 4 + 3);
  assert.deepEqual(data.subarray(where), Buffer.concat(chunks));
  assert.equal(data.readUInt32BE(data.indexOf('mdat') - 4), data.length - data.indexOf('mdat') + 4);
});
test('MP4 cannot silently accept missing, extra or incompatible AAC packets', () => {
  const valid = { chunks: [0, 1, 2, 3, 4].map(packet), delay: 2112, description: desc };
  for (const invalid of [
    { chunks: valid.chunks.slice(1) },
    { chunks: [...valid.chunks, packet(5)] },
    { description: Uint8Array.of(17, 144) },
    { delay: -1 },
    { delay: 2048.5 },
    { delay: 8256 },
    { chunks: [] },
  ])
    assert.throws(() => packVideo([frame], avc, 1920, 1080, 24, null, { ...valid, ...invalid }), /AAC/);
  assert.throws(() => packVideo([frame], avc, 1920, 1080, 24, new Uint8Array(4000), valid), /AAC/);
});
