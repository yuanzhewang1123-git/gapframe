import test from 'node:test';
import assert from 'node:assert/strict';
import { pairedExample } from './service.mjs';
import { pitBeat, exchangeView } from './broadcast.mjs';
import { preset } from './events.mjs';

test('the verdict is withheld until rejoin and can end ahead, short or dead level', () => {
  const a = pairedExample(true),
    b = pairedExample(false);
  for (const t of [0, 0.12, 0.18, 0.23, 0.376, 0.4, 0.65, 0.71, 0.77, 0.82]) {
    assert.equal(pitBeat(a, t).verdict, null);
    assert.equal(pitBeat(b, t).verdict, null);
  }
  assert.equal(pitBeat(a, 0.94).verdict, 600);
  assert.equal(pitBeat(b, 0.94).verdict, -400);
  assert.equal(pitBeat({ ...a, gain: 1200 }, 0.94).verdict, 0);
});
test('unsettled raw readings get their own status and unlabeled clock values stay blank', () => {
  const s = {
    ...pairedExample(false),
    source: 'scan',
    rawFirst: -19800,
    trace: { group: 'pit', rawLap: 29, post: 30, lateLap: 29 },
  };
  const beat = pitBeat(s, 0.52);
  assert.equal(beat.provisional, -19800);
  assert.equal(pitBeat(s, 0.96).provisional, null);
  assert.equal(pitBeat(s, 0.96).lap, 30);
  assert.equal(pitBeat(preset('under', { source: 'scan' }), 0.25).box, null);
  assert.equal(pitBeat(preset('under', { source: 'scan' }), 0.45).provisional, null);
  assert.equal(pitBeat(preset('under', { source: 'script', lapGiven: false }), 0.83).lap, null);
});
test('a return pass switches cars and keeps the original order at the end of the sequence', () => {
  const s = preset('pass', {
    trace: { group: 'exchange', turns: 2, turnLaps: [11, 12] },
    colors: ['#553989', '#ff6677'],
    frames: 192,
  });
  const a = exchangeView(s, 0.24),
    b = exchangeView(s, 0.84);
  assert.equal(a.shot.lap, 11);
  assert.equal(b.shot.lap, 12);
  assert.deepEqual(a.shot.names, ['SOL', 'RIV']);
  assert.deepEqual(b.shot.names, ['RIV', 'SOL']);
  assert.deepEqual(b.shot.skins, ['w17', 'sf26']);
  assert.deepEqual(b.shot.colors, ['#ff6677', '#553989']);
  assert.equal(exchangeView(s, 1).p, 1);
  assert.deepEqual(s.names, ['SOL', 'RIV']);
});

import { cues, subtitleAt } from './director.mjs';
import { stages, stepAt } from './motion.mjs';
import { findingOutcome, proofSamples } from './findings.mjs';

test('automatic pit captions never call a winner during rejoin, even on short edits', () => {
  for (const frames of [24, 72, 96, 144, 216, 264, 336]) {
    const s = {
      ...pairedExample(false),
      frames,
      trace: { group: 'pit', post: 20, rawLap: 19, lateLap: 19, to: 20 },
    };
    for (const lang of ['zh', 'en']) {
      const lines = cues(s, lang);
      assert.equal(lines[0].start, 0);
      assert.equal(lines.at(-1).end, frames);
      assert(!/0\.400|20 圈|lap 20/.test(subtitleAt(s, 0.8, lang).text));
      assert.match(lines.at(-1).text, /0\.400/);
      assert.equal(pitBeat(s, lines.at(-1).start / (frames - 1)).verdict, -400);
    }
  }
});
test('same pair in opposite directions uses the final leader, the actual reply lap and one chapter per move', () => {
  const s = preset('pass', {
    names: ['FOX', 'SKY'],
    source: 'scan',
    lap: 4,
    frames: 240,
    trace: { group: 'exchange', turns: 2, turnLaps: [4, 5], net: false, from: 3, to: 7 },
  });
  const result = findingOutcome(s, 'zh');
  assert.equal(result.leader, 1);
  assert.match(result.title, /SKY/);
  assert.equal(result.value, 'L5');
  assert.match(stages(s)[0][1], /FOX/);
  assert.match(stages(s)[1][1], /SKY/);
  assert.equal(stepAt(s, 0.51), 1);
  assert.match(subtitleAt(s, 0.1).text, /FOX/);
  assert.doesNotMatch(subtitleAt(s, 0.1).text, /最终/);
  assert.match(subtitleAt(s, 0.93).text, /SKY/);
  const duel = { ...s, kind: 'chase', trace: { group: 'duel', from: 8, to: 11, closest: 142 } };
  assert.match(findingOutcome(duel, 'zh').title, /8.*11/);
  assert.equal(findingOutcome(duel, 'zh').value, '0.142 s');
});
test('a point before the pit line appears in order and uses the signed measured gap, not the previous lap', () => {
  const s = {
    lap: 3,
    deficit: 310,
    trace: {
      base: 'S2',
      baseTime: [169100, 169930],
      proof: [
        [2, 120310, 120000, 0],
        [3, 180700, 180000, 2],
      ],
    },
  };
  const samples = proofSamples(s);
  assert.deepEqual(
    samples.map((x) => x.label),
    ['L2', 'L3 S2', 'L3']
  );
  assert.deepEqual(
    samples.map((x) => x.delta),
    [-310, 830, -700]
  );
});

import { battleBeat } from './broadcast.mjs';
import { animState } from './motion.mjs';
test('the battle overlay steps through actual lap readings while the car remains behind', () => {
  const margins = [900, 510, 885, 950];
  const s = preset('chase', {
    trace: {
      group: 'duel',
      from: 7,
      to: 10,
      closest: 510,
      proof: margins.map((ms, i) => [7 + i, (i + 7) * 90000 + ms, (i + 7) * 90000, 0, 0, 0, 4, 3]),
    },
  });
  const read = [0, 0.26, 0.54, 0.83].map((p) => battleBeat(s, p));
  assert.deepEqual(
    read.map((x) => x.lap),
    [7, 8, 9, 10]
  );
  assert.deepEqual(
    read.map((x) => x.margin),
    margins
  );
  assert.equal(battleBeat(s, 1).margin, 950);
  assert.equal(battleBeat(s, 0.9).closest, 510);
  const visual = (p) => {
    const [a, b] = animState(s, p).cars;
    return b.x - a.x;
  };
  for (let f = 0; f < 100; f++) assert(visual(f / 100) > 5.6);
  assert(visual(1) > visual(0.4));
});
