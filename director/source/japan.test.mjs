import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveFixture } from '../scripts/archive-fixture.mjs';
import { normalizeHistory } from './history.mjs';
import { offlineJapan, storyFor, storyAt, storyJump, storyCues, japanRace } from './japan.mjs';
import { fps } from './events.mjs';

const target = {
  year: 2024,
  session: 12345,
  lap: 5,
  pair: [
    ['ICE', 71],
    ['ASH', 72],
  ],
};
function context({ failed = true, unknown = false } = {}) {
  const { event, data } = archiveFixture({ failed });
  if (!unknown) data.pit[1].stop_duration = 2.6;
  data.pit[1].lane_duration = 22.21;
  return { event, ...normalizeHistory(event, data) };
}
test('The feature is tied to the requested identities and a verified same-cycle hold', () => {
  const c = context(),
    s = storyFor(c, target);
  assert.equal(s.frames, fps * 25);
  assert.deepEqual(s.archive.numbers, [71, 72]);
  assert.equal(s.trace.post, 7);
  assert.equal(s.trace.from, 4);
  assert.equal(s.imported, true);
  for (const invalid of [
    japanRace,
    { ...target, lap: 4 },
    {
      ...target,
      pair: [
        ['ICE', 71],
        ['ASH', 22],
      ],
    },
  ])
    assert.throws(() => storyFor(c, invalid), { code: 'story' });
  assert.throws(() => storyFor(context({ failed: false }), target), { code: 'story' });
  c.race.rows.find((r) => r.lap === 7).flag = 'SC';
  assert.throws(() => storyFor(c, target), { code: 'story' });
});
test('A focus change reverses the gap but never changes frame, race order or the pit that is on screen', () => {
  const s = storyFor(context(), target);
  const start = storyAt(s, 0, 0),
    last = storyAt(s, 599, 1);
  assert.equal(start.gap, -670);
  assert.equal(last.gap, 1000);
  assert.equal(start.lap, 4);
  assert.equal(last.lap, 7);
  assert.equal(start.focus.code, 'ICE');
  assert.equal(last.focus.code, 'ASH');
  assert.equal(start.focus.transit, 19700);
  assert.equal(last.focus.transit, 19610);
  assert.equal(start.boxEdge, 200);
  assert.equal(start.laneEdge, 110);
  assert.equal(last.boxEdge, -200);
  assert.equal(last.laneEdge, -110);
  assert.equal(last.closing, -330);
  const before = JSON.stringify(s);
  for (let frame = 0; frame < 600; frame++) {
    const a = storyAt(s, frame, 0),
      b = storyAt(s, frame, 1);
    assert.equal(a.phase, b.phase);
    assert.equal(a.p, b.p);
    assert.equal(a.lap, b.lap);
    assert.equal(a.active, b.active);
    assert.equal(a.frame, frame);
    if (a.gap !== null) assert.equal(a.gap, -b.gap);
  }
  assert.equal(JSON.stringify(s), before);
});
test('Both stops get distinct chapter targets and a temporary gap never becomes the result', () => {
  const s = storyFor(context(), target);
  const a = storyAt(s, storyJump(s, 1, 0), 0),
    b = storyAt(s, storyJump(s, 1, 1), 1);
  assert.equal(a.active, 0);
  assert.equal(b.active, 1);
  assert.equal(a.lap, 5);
  assert.equal(b.lap, 6);
  assert.equal(a.gap, null);
  assert.equal(b.gap, null);
  const provisional = storyAt(s, 288, 0);
  assert.equal(provisional.gap, s.rawFirst);
  assert.equal(provisional.temporary, true);
  assert.equal(provisional.lap, s.trace.rawLap);
  assert.equal(storyAt(s, storyJump(s, 2, 0), 0).temporary, false);
  assert.equal(storyAt(s, storyJump(s, 2, 0), 0).gap, -1000);
});
test('Missing measurements cannot appear as zero, a claimed time saving or two charges for service', () => {
  const c = context({ unknown: true }),
    s = storyFor(c, target);
  const x = storyAt(s, 415, 1);
  assert.equal(x.focus.box, null);
  assert.equal(x.focus.transit, null);
  assert.equal(x.laneEdge, -110);
  assert.equal(x.boxEdge, null);
  const cues = storyCues(s, 'en');
  assert(
    !cues.some(
      (r) => r.text.includes('0.000') || r.text.includes('2.6') || r.text.includes('faster service')
    )
  );
  assert(cues.some((r) => r.text.includes('unavailable')));
});
test('Each story subtitle follows the image, covers the full 25 s and labels the two gap references', () => {
  const s = storyFor(context(), target);
  for (const lang of ['en', 'zh']) {
    const cues = storyCues(s, lang);
    assert.equal(cues.length, 6);
    assert.equal(cues[0].from, 0);
    assert.equal(cues.at(-1).to, 600);
    for (const [i, c] of cues.entries()) {
      if (i) assert.equal(c.from, cues[i - 1].to);
      for (let f = c.from; f < c.to; f++) assert.equal(storyAt(s, f, 0).phase, i);
    }
    assert.match(cues[0].text, /0\.670/);
    assert.match(cues.at(-1).text, /1\.000/);
    assert.match(cues[2].text, lang === 'en' ? /temporary/i : /暂/);
    assert.match(cues[4].text, /0\.110/);
  }
});

test('Suzuka summary preserves the two verified gaps without inventing intermediate readings', () => {
  const s = offlineJapan();
  const first = storyAt(s, 0), last = storyAt(s, 599);
  assert.deepEqual([first.lap, first.gap, last.lap, last.gap], [19, -2520, 22, -1808]);
  assert.deepEqual([last.closing, last.laneEdge, last.boxEdge], [712, 185, 200]);
  assert.equal(storyAt(s, 288).gap, null);
  assert.equal(storyAt(s, 599, 1).gap, 1808);
  assert.equal(s.trace, undefined);
  for (const lang of ['en', 'zh']) {
    const cues = storyCues(s, lang);
    assert.equal(cues.length, 6);
    assert.equal(cues.at(-1).to, 600);
    assert.match(cues.at(-1).text, /0\.712.*1\.808/);
  }
});
