import test from 'node:test';
import assert from 'node:assert/strict';
import * as media from './recording.mjs';

test('preserve a wide recording in portrait by default, and only centre crop on request', () => {
  assert.deepEqual(media.imagePlacement(1920, 1080, 1080, 1920, 'fit'), [0, 656, 1080, 608]);
  assert.deepEqual(media.imagePlacement(1920, 1080, 1080, 1920, 'fill'), [-1167, 0, 3414, 1920]);
  assert.deepEqual(media.imagePlacement(1280, 720, 1920, 1080, 'fit'), [0, 0, 1920, 1080]);
});
test('mix both channels, resample by source timestamp and leave a hole for missing packets', () => {
  // One millisecond, 24 kHz stereo. At 48 kHz the ramp must occupy 48 samples.
  const data = new Float32Array(144),
    left = Float32Array.from({ length: 24 }, (_, i) => i / 32);
  const right = new Float32Array(24);
  media.placeAudio(data, 0, 144, 12.25, {
    timestamp: 12.251,
    buffer: {
      sampleRate: 24000,
      length: 24,
      numberOfChannels: 2,
      getChannelData: (i) => (i ? right : left),
    },
  });
  assert.equal(data[47], 0);
  assert.equal(data[48], 0);
  assert.ok(Math.abs(data[49] - 1 / 128) < 1e-6);
  assert.ok(Math.abs(data[94] - 23 / 64) < 1e-6);
  assert.equal(data[96], 0);
});
test('a block that starts before the trim cannot leak over the following animation', () => {
  const data = new Float32Array(20).fill(-1);
  media.placeAudio(data, 3, 5, 2 / 48000, {
    timestamp: 0,
    buffer: {
      sampleRate: 48000,
      length: 10,
      numberOfChannels: 1,
      getChannelData: () => Float32Array.from({ length: 10 }, (_, i) => i / 16),
    },
  });
  assert.deepEqual([...data.slice(2, 9)], [-1, 2 / 16, 3 / 16, 4 / 16, 5 / 16, 6 / 16, -1]);
});
test('detect a five step red light sequence, reject a logo or a cut from a solid red image', () => {
  const W = 160,
    H = 90;
  function lamps(n) {
    const data = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < n; i++)
      for (let y = 10; y < 16; y++) for (let x = 42; x < 48; x++) data[(y * W + x + i * 16) * 4] = 240;
    return media.lightsInFrame(data, W, H);
  }
  assert.equal(lamps(5), 5);
  assert.equal(lamps(3), 3);
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < data.length; i += 4) data[i] = 240;
  assert.equal(media.lightsInFrame(data, W, H), 0);
  const sequence = Array.from({ length: 38 }, (_, i) => [
    i * 250,
    lamps(i < 6 || i > 30 ? 0 : Math.min(5, 1 + Math.floor((i - 6) / 4))),
  ]);
  assert.equal(media.lightsOut(sequence), 7750);
  assert.equal(media.lightsOut(sequence.map(([ms, n]) => [ms, n ? 5 : 0])), null);
  assert.equal(media.lightsOut(sequence.slice(0, 28)), null);
});
test('do not treat arbitrary MP4 creation dates as a race start clock', () => {
  const origin = Date.parse('2024-05-01T13:00:00Z');
  assert.equal(media.suggestOffset(origin, origin - 60000, 7000000, 6000000), 60000);
  assert.equal(media.suggestOffset(origin, origin + 300000, 70000, 6000000), -300000);
  assert.equal(media.suggestOffset(origin, 0, 70000, 6000000), null);
  assert.equal(media.suggestOffset(origin, origin - 80000, 70000, 6000000), null);
  assert.equal(media.suggestOffset(origin, origin + 7000000, 70000, 6000000), null);
});

test('use a compatible recording clock when a container has only creationTime, and ignore export dates', () => {
  const origin = Date.parse('2024-05-01T12:03:00Z');
  const creationTime = new Date(origin - 170500);
  const suggested = (tags) => media.suggestOffset(origin, media.recordingTimes(tags), 6500000, 5700000);
  assert.equal(suggested({ creationTime }), 170500);
  assert.equal(suggested({ creationTime: new Date(origin + 86400000), date: creationTime }), 170500);
  assert.equal(suggested({ date: new Date(origin - 86400000), creationTime }), 170500);
  assert.equal(suggested({ creationTime: new Date(NaN), date: null }), null);
  assert.equal(suggested({ date: '2024-05-01' }), null);
  assert.equal(suggested({ creationTime: new Date(origin + 90000) }), -90000);
});
