import test from 'node:test';
import assert from 'node:assert/strict';
import {
  playhead,
  crossingPlan,
  crossingPCM,
  crossingWave,
  replayRate,
  replayLimit,
} from '../src/replay.mjs';
import { packVideo } from '../src/mp4.mjs';

test('the car with the lower elapsed time sounds first, exactly 48 samples per millisecond', () => {
  for (const ms of [-812, -376, -1, 0, 1, 179, 812, 12043, 60000]) {
    const p = crossingPlan(ms);
    assert.equal(p.hits[1] - p.hits[0], ms * 48);
    assert.equal(Math.min(...p.hits), 48000);
    assert.equal(p.leader, ms > 0 ? 0 : ms < 0 ? 1 : -1);
    assert.equal(p.fps, 48);
    assert.equal(p.samples, p.frames * 1000);
    assert(p.samples - Math.max(...p.hits) >= 84000);
    assert(p.samples - Math.max(...p.hits) < 86000);
  }
});

test('the clock rejects unbounded or fractional input before creating any samples', () => {
  for (const bad of [
    null,
    '812',
    0.2,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER,
    -replayLimit - 1,
    replayLimit + 1,
  ]) {
    assert.throws(() => crossingPlan(bad), RangeError);
  }
  assert.throws(() => crossingPlan(376, 29.97), RangeError);
  assert.equal(crossingPlan(-replayLimit).gap, -60000);
});

test('the illustration shows the recorded order, and a tie leaves both cars level', () => {
  for (const gap of [-15000, -376, -1, 0, 1, 179, 812, 24100]) {
    const p = crossingPlan(gap);
    for (const [i, h] of p.hits.entries()) {
      assert.equal(playhead(p, h / replayRate).nose[i], 0);
      assert(playhead(p, (h - 481) / replayRate).nose[i] < 0);
      assert(playhead(p, (h + 481) / replayRate).nose[i] > 0);
    }
    const final = playhead(p, p.frames / p.fps);
    assert.equal(final.value, Math.abs(gap));
    assert.equal(Math.sign(final.nose[0] - final.nose[1]), Math.sign(gap));
    assert(final.done);
    assert(!playhead(p, 0.5).started);
    assert(playhead(p, 1).started);
    assert(final.nose.every((x) => x >= 0 && x <= 0.38));
  }
});

test('rounding to a video frame never changes the recorded millisecond label', () => {
  for (const fps of [24, 48]) {
    for (const gap of [-376, 812, 1, -1, 0, 61, 873, 17777]) {
      const p = crossingPlan(gap, fps);
      const at = (i) => playhead(p, i / fps);
      const frame = Math.round((Math.max(...p.hits) / replayRate) * fps);
      assert(at(frame).done);
      assert.equal(at(frame).value, Math.abs(gap));
      assert.equal(at(frame - 1).done, false);
      assert.equal(p.samples * fps, p.frames * replayRate);
    }
  }
});

test('the WAV is 16-bit mono PCM with exact relative onsets and a quiet tail', () => {
  const p = crossingPlan(-376);
  const pcm = crossingPCM(p);
  const wave = Buffer.from(crossingWave(p));
  assert.equal(wave.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wave.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wave.readUInt32LE(4), wave.length - 8);
  assert.equal(wave.readUInt16LE(20), 1);
  assert.equal(wave.readUInt16LE(22), 1);
  assert.equal(wave.readUInt32LE(24), 48000);
  assert.equal(wave.readUInt16LE(34), 16);
  assert.equal(wave.readUInt32LE(40), p.samples * 2);
  assert.deepEqual(wave.subarray(44), Buffer.from(pcm));
  assert.deepEqual(p.hits, [66048, 48000]);
  for (const i of p.hits) {
    const before = wave.subarray(44 + (i - 150) * 2, 44 + i * 2);
    assert(before.every((x) => !x));
    assert(wave.subarray(44 + (i + 1) * 2, 44 + (i + 3) * 2).some((x) => x));
  }
  assert(wave.subarray(-2000).every((x) => !x));
});
test('opposite leads swap the tones, and a dead heat sums them without clipping', () => {
  const first = Buffer.from(crossingPCM(crossingPlan(500)));
  const second = Buffer.from(crossingPCM(crossingPlan(-500)));
  const tied = Buffer.from(crossingPCM(crossingPlan(0)));
  const offset = replayRate * 2;
  for (let n = 0; n < 14000; n += 7) {
    const i = offset + 2 * n;
    const a = first.readInt16LE(i),
      b = second.readInt16LE(i);
    assert.equal(first.readInt16LE(i + 48000), b);
    assert.equal(second.readInt16LE(i + 48000), a);
    assert(Math.abs(tied.readInt16LE(i) - a - b) <= 1);
    assert(Math.abs(tied.readInt16LE(i)) < 32767);
  }
});
const sampleFrames = [
  { key: true, index: 0, data: new Uint8Array([9, 8, 7]) },
  { key: false, index: 1, data: new Uint8Array([6, 5, 4, 3]) },
];
const avcc = new Uint8Array([1, 66, 0, 42]);
test('a replay MOV points to both AVC and uncompressed PCM, without encoder priming', async () => {
  const pcm = Uint8Array.from({ length: 4000 }, (_, i) => i % 251);
  const movie = packVideo(sampleFrames, avcc, 1920, 1080, 48, pcm);
  const got = Buffer.from(await movie.arrayBuffer());
  assert.equal(movie.type, 'video/quicktime');
  assert.equal(got.toString('ascii', 8, 12), 'qt  ');
  assert.equal(got.readUInt32BE(got.indexOf('mdat') - 4), 8 + 7 + pcm.byteLength);
  assert(got.indexOf('sowt') > got.indexOf('avc1'));
  const off1 = got.indexOf('stco'),
    off2 = got.indexOf('stco', off1 + 4);
  const start1 = got.readUInt32BE(off1 + 12),
    start2 = got.readUInt32BE(off2 + 12);
  assert.equal(start1, got.indexOf('mdat') + 4);
  assert.equal(start2, start1 + 7);
  assert.deepEqual(got.subarray(start2), Buffer.from(pcm));
  const table = got.lastIndexOf('stsz');
  assert.equal(got.readUInt32BE(table + 8), 2);
  assert.equal(got.readUInt32BE(table + 12), 2000);
  const time = got.lastIndexOf('mdhd');
  assert.equal(got.readUInt32BE(time + 16), 48000);
  assert.equal(got.readUInt32BE(time + 20), 2000);
});
test('MOV refuses a sample count that would drift, while the usual story stays a silent MP4', async () => {
  for (const bytes of [0, 3999, 4002, 4096]) {
    assert.throws(() => packVideo(sampleFrames, avcc, 1080, 1920, 48, new Uint8Array(bytes)), /PCM/);
  }
  const silent = packVideo(sampleFrames, avcc, 1080, 1920, 24);
  assert.equal(silent.type, 'video/mp4');
  assert(!Buffer.from(await silent.arrayBuffer()).includes('sowt'));
});

test('the 24 fps fallback and the default WAV have identical lengths and PCM', () => {
  for (const ms of [-59999, -701, -1, 0, 19, 812, 1001]) {
    const full = crossingPlan(ms),
      fallback = crossingPlan(ms, 24);
    assert.deepEqual(full.hits, fallback.hits);
    assert.equal(full.samples, fallback.samples, 'Different tails at ' + ms + ' ms');
    assert.equal(full.frames, 2 * fallback.frames);
    assert(Buffer.from(crossingPCM(full)).equals(Buffer.from(crossingPCM(fallback))));
  }
});
