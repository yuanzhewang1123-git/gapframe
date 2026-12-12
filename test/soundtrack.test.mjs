import { test } from 'node:test';
import assert from 'node:assert/strict';
import { storyClock, studioMix } from '../src/soundtrack.mjs';
import { crossingPCM, pcmWave, replayRate } from '../src/replay.mjs';
import { parseCSV, analyze } from '../src/model.mjs';
import { raceStory } from '../src/story.mjs';
import { readFileSync } from 'node:fs';
const at = (lap, gap) => ({ point: { lap, gap } });
const plan = (a, b) => storyClock([at(46, a), { value: 7777777 }, at(47, b)]);

test('the 15-second soundtrack measures the two illustrated crossings, never the intervening gain', () => {
  const data = plan(-376, 812);
  const [one, two] = data.shots;
  assert.equal(data.frames, 360);
  assert.equal(data.fps, 24);
  assert.equal(data.cover, 12.5);
  assert.deepEqual(one.hits, [102048, 84000]);
  assert.deepEqual(two.hits, [516000, 554976]);
  assert.equal(two.point.lap, 47);
  for (const s of data.shots) {
    for (let i = 0; i < 2; i++) assert.equal(s.hits[i], s.plan.hits[i] + s.offset * replayRate);
    assert.equal(s.plan.gap, s.point.gap);
  }
  const rows = parseCSV(readFileSync(new URL('../samples/bay.csv', import.meta.url), 'utf8'));
  const a = analyze(rows, 10);
  const near = a.stories.find((s) => s.kind === 'near');
  const copy = raceStory({ a: 'X', b: 'Y', en: 'Test', zh: '测试' }, a, near, 'en', 'signal');
  assert.deepEqual(
    storyClock(copy.beats).shots.map((s) => s.point),
    [rows[0], rows.at(-1)]
  );
});

test('a long reading is never compressed or truncated to fit a shot', () => {
  for (const gap of [2501, -2501, 60001, 990000]) {
    const { shots, cover } = plan(gap, -gap);
    assert.equal(cover, 12.5);
    for (const shot of shots) {
      assert.equal(shot.plan, null);
      assert.equal(Math.abs(shot.point.gap), Math.abs(gap));
      assert.deepEqual(shot.hits, []);
    }
  }
  for (const gap of [-2500, -1, 0, 1, 2500]) {
    const { shots, cover } = plan(gap, -gap);
    assert.equal(shots[0].hits[1] - shots[0].hits[0], gap * 48);
    assert.equal(shots[1].hits[1] - shots[1].hits[0], -gap * 48 || 0);
    assert(cover <= 14 && cover * 48000 >= Math.max(...shots[1].hits) + 24000);
  }
  assert.throws(() => plan(800.1, 1), RangeError);
});

test('full-cut WAV, tone stem and mix have the same 720000-sample timeline', () => {
  const data = plan(-376, 812);
  const { mix, tones, bed } = studioMix(data);
  for (const pcm of [mix, tones, bed]) {
    assert.equal(pcm.length, 2 * 15 * 48000);
    const wave = Buffer.from(pcmWave(pcm));
    assert.equal(wave.readUInt32LE(40), 1440000);
    assert.ok(wave.subarray(44).equals(Buffer.from(pcm)));
  }
  const stem = new Uint8Array(1440000);
  for (const shot of data.shots) stem.set(crossingPCM(shot.plan), shot.offset * 48000 * 2);
  assert(Buffer.from(stem).equals(Buffer.from(tones)));
  for (const point of data.shots.flatMap((s) => s.hits)) {
    assert.equal(tones[point * 2], 0);
    assert(tones.slice((point + 1) * 2, (point + 3) * 2).some(Boolean));
  }
  const a = new Int16Array(mix.buffer),
    b = new Int16Array(bed.buffer),
    c = new Int16Array(tones.buffer);
  let peak = 0,
    power = 0;
  for (let i = 0; i < a.length; i++) {
    assert.equal(a[i], b[i] + c[i]);
    peak = Math.max(peak, Math.abs(a[i]));
    power += a[i] * a[i];
  }
  assert(peak < 31500 && peak > 6000);
  assert(Math.sqrt(power / a.length) > 1300);
  assert.equal(a[0], 0);
  assert.equal(a.at(-1), 0);
});

test('a tie keeps both tones, while the music bed alone is used for two long gaps', () => {
  const tie = studioMix(plan(0, 0)),
    far = studioMix(plan(7800, -15100));
  assert(tie.tones.some(Boolean));
  assert(far.tones.every((x) => !x));
  assert(Buffer.from(far.mix).equals(Buffer.from(far.bed)));
  assert(Buffer.from(studioMix(plan(0, 0)).mix).equals(Buffer.from(tie.mix)));
});
