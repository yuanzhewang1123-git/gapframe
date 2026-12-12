import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { analyze, parseCSV, sec, subtitle } from '../src/model.mjs';
import {
  defaultLook,
  teamPairs,
  teams,
  looks,
  featuredLook,
  saveDraft,
  readDraft,
  validateCopy,
  factCheck,
  unmatchedLaps,
} from '../src/desk.mjs';
import { raceStory, liveries } from '../src/story.mjs';
import { packVideo } from '../src/mp4.mjs';

const race = {
  zh: '海湾夜赛',
  en: 'Bay Circuit',
  a: 'SOL',
  b: 'RIV',
  mode: 'demo',
  source: 'Gapframe / Demo',
};
const sample = parseCSV(readFileSync(new URL('../samples/bay.csv', import.meta.url), 'utf8'));
const rows = (gaps) => gaps.map((gap, i) => ({ gap, lap: i + 1 }));
function cut(input = sample, lang = 'zh', palette = featuredLook, kind) {
  const analysis = analyze(input, input.length - 1);
  const story = kind ? analysis.stories.find((s) => s.kind === kind) : analysis.stories[0];
  return {
    race,
    analysis,
    story,
    lang,
    portrait: false,
    presentation: 'story',
    theme: 'night',
    look: { ...defaultLook, palette },
    copy: raceStory(race, analysis, story, lang, palette),
  };
}

test('the opening, lap gain and closing margin use three distinct quantities', () => {
  const { copy } = cut();
  assert.equal(copy.title, '只用一圈，红车反超');
  assert.deepEqual(
    copy.beats.map((p) => [p.point.lap, p.value, p.focus]),
    [
      [46, -376, 1],
      [47, 1188, 0],
      [47, 812, 0],
    ]
  );
  assert.match(copy.cues[0], /银车领先红车 0\.376 秒/);
  assert.match(copy.cues[1], /红车比银车快了 1\.188 秒/);
  assert.match(copy.cues[2], /领先 0\.812 秒/);
  assert.doesNotMatch(copy.cues.join(' '), /SOL|RIV|SF-26|W17|冠军|获胜/);
  assert.match(copy.news, /红车（SOL）与银车（RIV）/);
});
test('swapping the two competitors changes the spotlight, never the measured time', () => {
  const inverse = sample.map((d) => ({ ...d, gap: -d.gap }));
  const { copy } = cut(inverse, 'en', 'sf26-mcl40');
  assert.equal(copy.focus, 1);
  assert.deepEqual(
    copy.beats.map((b) => b.focus),
    [0, 1, 1]
  );
  assert.match(copy.title, /Orange ahead/);
  assert.match(copy.cues[1], /Orange was 1\.188s faster than Red/);
  assert.match(copy.cues[2], /0\.812s/);
});
test('closing a deficit is distinct from going ahead', () => {
  const { copy } = cut(rows([8447, 7000, 771]));
  assert.equal(copy.flip, false);
  assert.equal(copy.title, '银车追近了');
  assert.deepEqual(
    copy.beats.map((b) => b.focus),
    [0, 1, 0]
  );
  assert.match(copy.cues[1], /银车比红车一共快了 7\.676 秒/);
  assert.match(copy.cues[2], /红车领先银车 0\.771 秒/);
  assert.doesNotMatch(copy.news, /反超/);
});
test('an equal time at a crossing does not award a lead, even on the closest-lap poster', () => {
  const input = rows([-1, 0, 1, 0]);
  for (const kind of ['span', 'near']) {
    const { copy } = cut(input, 'en', 'signal', kind);
    assert.equal(copy.beats[2].focus, -1);
    assert.equal(copy.flip, false);
    assert.match(copy.cues[2], /level/);
    assert.doesNotMatch(copy.title, /ahead|wins/i);
  }
  const tie = cut(rows([0, 0, 0]));
  assert.deepEqual(
    tie.copy.beats.map((b) => b.focus),
    [-1, -1, -1]
  );
  assert.match(tie.copy.cues[1], /两车用时相同/);
});
test('closest crossing keeps its own lap between the window endpoints', () => {
  const { copy } = cut(rows([-1420, -53, 180, 510]), 'en', 'mcl40-w17', 'near');
  assert.deepEqual(
    copy.beats.map((b) => b.point.lap),
    [1, 2, 4]
  );
  assert.equal(copy.beats[1].value, -53);
  assert.match(copy.cues[1], /0\.053s.*lap 2/);
  assert.match(copy.cues[2], /Orange led Silver by 0\.510s/);
});
test('all six ordered team combinations and four original palettes are coherent', () => {
  assert.equal(Object.keys(teamPairs).length, 6);
  assert.deepEqual(Object.keys(liveries).sort(), Object.keys(looks).sort());
  for (const [key, pair] of Object.entries(teamPairs)) {
    assert.notEqual(...pair);
    const { copy } = cut(sample, 'en', key);
    assert.deepEqual(
      copy.names,
      pair.map((k) => teams[k].name[1])
    );
    assert.ok(copy.cues[1].startsWith(copy.names[0] + ' was '));
    assert.equal(looks[key].night[1], teams[pair[1]].night);
    assert.doesNotMatch(copy.news, /Ferrari|Mercedes|McLaren/);
  }
});
test('every audience angle has valid subtitles in both languages with no invented margin', () => {
  for (const input of [
    sample,
    rows([-1, 0, 1]),
    rows([-12, -12, -12]),
    rows([931, -901, 931]),
    rows([99999999, -99999999, 0]),
    rows([0, 0, 0]),
  ]) {
    for (const lang of ['zh', 'en'])
      for (const palette of Object.keys(liveries)) {
        const a = analyze(input, input.length - 1);
        for (const s of a.stories) {
          const c = raceStory(race, a, s, lang, palette);
          const text = JSON.stringify(validateCopy(c));
          assert.doesNotMatch(text, /undefined|NaN|finished first|winner|夺冠|夺得冠军/);
          assert.deepEqual(factCheck(c, a, s), []);
          assert.deepEqual(unmatchedLaps(c, a), []);
          assert.ok(c.cues[1].includes(sec(s.change)) || s.change === 0);
          const srt = subtitle(c.cues);
          assert.equal((srt.match(/ --> /g) || []).length, 3);
          assert.match(srt, /00:00:10,000 --> 00:00:15,000/);
        }
      }
  }
});
test('project round trip records the presentation and paint, recomputes every shot, and accepts v1 cuts', () => {
  const v = cut(sample, 'en', 'mcl40-sf26'),
    saved = JSON.parse(saveDraft(v));
  assert.equal(saved.style.presentation, 'story');
  assert.doesNotMatch(JSON.stringify(saved), /image\/webp|base64|beats|paint/);
  saved.text.beats = [{ value: 10000 }];
  const reopened = readDraft(saved, 'reopened');
  assert.equal(reopened.presentation, 'story');
  assert.equal(reopened.look.palette, 'mcl40-sf26');
  assert.deepEqual(reopened.copy.cues, v.copy.cues);
  assert.equal(reopened.copy.beats, undefined);
  delete saved.style.presentation;
  assert.equal(readDraft(saved, 'legacy').presentation, 'chart');
  saved.style.palette = '__proto__';
  saved.style.presentation = 'unknown';
  const invalid = readDraft(saved, 'legacy');
  assert.equal(invalid.presentation, 'chart');
  assert.equal(invalid.look.palette, 'signal');
});
test('the movie index precedes its samples and the chunk points to the first encoded byte', async () => {
  const frames = [0, 1, 2].map((index) => ({
    index,
    key: index === 0,
    data: new Uint8Array([41 + index, 87]),
  }));
  const clip = packVideo(frames, new Uint8Array([1, 2, 3, 4]).buffer, 1080, 1920, 24);
  const buffer = Buffer.from(await clip.arrayBuffer());
  const pos = buffer.indexOf('stco') + 12;
  assert.ok(buffer.indexOf('moov') < buffer.indexOf('mdat'));
  assert.equal(buffer.readUInt32BE(pos), buffer.indexOf('mdat') + 4);
  assert.deepEqual([...buffer.subarray(buffer.readUInt32BE(pos))], [41, 87, 42, 87, 43, 87]);
});
test('a headline pasted from another race warns on lap 47 but ten laps is a duration', () => {
  const { copy, analysis } = cut(rows([610, 410, -301]), 'en');
  const stale = {
    ...copy,
    title: 'Red pulls ahead on lap 47',
    news: 'In 10 laps, at L99 and 第 48 圈. 第 2 圈. L2.',
  };
  assert.deepEqual(unmatchedLaps(stale, analysis), [47, 99, 48]);
  assert.deepEqual(
    unmatchedLaps({ ...copy, title: '10 laps later · 10 圈过后 · laps 2–3' }, analysis),
    []
  );
  assert.deepEqual(unmatchedLaps({ ...copy, title: 'Laps 2–12 · 第 1 至 9 圈' }, analysis), [12, 9]);
});
