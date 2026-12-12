import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  studioRace,
  saveDraft,
  readDraft,
  factCheck,
  defaultLook,
  validateCopy,
} from '../src/desk.mjs';
import { writeStory } from '../src/model.mjs';
import { checksum, zipFiles } from '../src/archive.mjs';
const event = () => JSON.parse(readFileSync(new URL('../samples/race.json', import.meta.url)));
function example(lang = 'en') {
  const { race, analysis } = studioRace(event(), 1, true)[0];
  const story = analysis.stories[0];
  return {
    race,
    analysis,
    story,
    lang,
    theme: 'night',
    portrait: true,
    look: defaultLook,
    copy: writeStory(race, analysis, story, lang),
  };
}
test('the browser scanner and CLI agree on the winning pair and the one-lap gain', () => {
  const { race, story } = example();
  assert.equal(race.a, 'SOL');
  assert.equal(race.b, 'RIV');
  assert.equal(story.change, 1188);
  const candidates = studioRace(event(), 8);
  assert.equal(candidates.length, 3);
  assert.ok(candidates.every((p) => p.race.mode === 'estimate'));
});
test('invalid control rows, missing stops array, duplicate codes and unsafe citations are refused', () => {
  for (const patch of [
    { control: [null] },
    { pit: null },
    { codes: { 11: 'AB', 27: 'AB' } },
    { url: 'javascript:alert(3)' },
  ])
    assert.throws(() => studioRace({ ...event(), ...patch }, 1));
});
test('source amounts cannot be overwritten by a project file', () => {
  for (const lang of ['zh', 'en']) {
    const draft = JSON.parse(saveDraft(example(lang)));
    draft.text.delta = '3.718';
    const parsed = readDraft(draft, 'loaded');
    assert.equal(parsed.copy.delta, undefined);
    assert.deepEqual(parsed.copy.cues, draft.text.cues);
    assert.equal(parsed.race.mode, 'demo');
    assert.equal(parsed.lang, lang);
    draft.focus.count = 68;
    assert.throws(() => readDraft(draft, 'loaded'));
  }
});
test('draft input rejects an invalid car, lap order, URL or story', () => {
  for (const key of ['lap', 'url', 'kind', 'a', 'cue']) {
    const draft = JSON.parse(saveDraft(example()));
    if (key === 'lap') draft.event.rows[0].lap = 3;
    if (key === 'url') draft.event.url = 'data:text/plain,example';
    if (key === 'kind') draft.focus.kind = 'fabricated';
    if (key === 'a') draft.event.a = '../../a';
    if (key === 'cue') draft.text.cues[1] = '';
    assert.throws(() => readDraft(draft, 'loaded'));
  }
});
test('manual timing edits are compared to raw values in English and Chinese', () => {
  for (const lang of ['en', 'zh']) {
    const { copy, analysis, story } = example(lang);
    assert.deepEqual(factCheck(copy, analysis, story), []);
    copy.cues[1] = lang === 'en' ? 'An advantage of 8.333s' : '领先 8.333 秒';
    assert.deepEqual(factCheck(copy, analysis, story), ['8.333']);
    copy.title = 'A --> B';
    assert.throws(() => validateCopy(copy));
  }
});
test('the package directory is valid, with UTF-8 content and integrity checks', async () => {
  assert.equal(checksum(new TextEncoder().encode('123456789')), 0xcbf43926);
  const blob = await zipFiles({ 'notes.md': '赛后报告', 'sample.png': new Uint8Array([5, 6, 7]) });
  const buf = Buffer.from(await blob.arrayBuffer());
  const end = buf.length - 22;
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  assert.equal(buf.readUInt32LE(end), 0x06054b50);
  assert.equal(buf.readUInt16LE(end + 10), 2);
  assert.equal(buf.readUInt32LE(buf.readUInt32LE(end + 16)), 0x02014b50);
  assert.ok(buf.includes(Buffer.from('赛后报告')));
  await assert.rejects(() => zipFiles({ '../leak': blob }));
});

test('lap-deletion and shortened-window notices survive a scan and project import', () => {
  const input = event();
  input.pit.push({ session_key: 105, driver_number: 11, lap_number: 3 });
  input.control.push({ session_key: 105, lap_number: 10, message: 'CAR 27 LAP DELETED' });
  const cut = studioRace(input, 1)[0];
  assert.deepEqual(cut.race.warnings, ['deleted', 'short']);
  const v = example();
  Object.assign(v, cut, { story: cut.analysis.stories[cut.story] });
  const r = readDraft(JSON.parse(saveDraft(v)), 'again');
  assert.deepEqual(r.race.warnings, ['deleted', 'short']);
  assert.equal(r.race.mode, 'estimate');
});
test('project shares only its selected crossings and rejects oversized display windows', () => {
  const original = example(),
    points = original.analysis.points;
  const v = { ...original, race: { ...original.race, rows: [...points, { lap: 12, gap: 250 }] } };
  const raw = JSON.parse(saveDraft(v));
  assert.deepEqual(raw.event.rows, points);
  raw.event.rows = v.race.rows;
  raw.focus.count = 11;
  assert.throws(() => readDraft(raw, 'oversized'));
});
test('a multi-car penalty checks each listed car without treating a lap number as a car', () => {
  const input = event();
  input.control.push({
    session_key: 105,
    lap_number: 11,
    message: 'CARS 123, 103 AND 27 TIME PENALTY ON LAP 11',
  });
  const selected = studioRace(input, 1);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].race.a, 'KAI');
  input.control.at(-1).message = 'CARS 114 AND 270 TIME PENALTY ON LAP 11';
  assert.equal(studioRace(input, 2).length, 3);
});
test('ambiguous classifications, mixed sessions and interruptions with no lap are rejected', () => {
  for (const mutate of [
    (r) => {
      r.results[2].position = 1;
    },
    (r) => {
      r.laps[0].session_key = 2;
    },
    (r) => {
      r.results[1].gap_to_leader = -2;
    },
    (r) => {
      r.results[2].gap_to_leader = 0.1;
    },
    (r) => {
      r.control.push({ session_key: 105, message: 'RED FLAG' });
    },
  ]) {
    const raw = event();
    mutate(raw);
    assert.throws(() => studioRace(raw, 1));
  }
});
