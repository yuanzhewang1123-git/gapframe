// Pure data contracts shared by the studio, the offline scanner and the tests.
import { analyze, referenceURL, sec, validateRows } from './model.mjs';
import { shortlist } from './quality.mjs';

export const looks = {
  signal: { night: ['#c6fa59', '#8eafff'], day: ['#21733d', '#2f55b9'] },
  sunset: { night: ['#ff9367', '#6deadb'], day: ['#bd4016', '#007771'] },
  orchid: { night: ['#d4a2ff', '#ffe278'], day: ['#8243b2', '#996400'] },
  arctic: { night: ['#51d9f4', '#ff84ae'], day: ['#00778c', '#b52256'] },
};
// Each design has two identifiers. Order is significant and does not change
// with the race order. The same colors are used in the overlay and the chart.
export const teams = {
  sf26: {
    zh: '法拉利 SF-26',
    en: 'Ferrari SF-26',
    name: ['红车', 'Red'],
    paint: '#ff2638',
    night: '#ff535b',
    day: '#bd1229',
  },
  w17: {
    zh: '梅赛德斯 W17',
    en: 'Mercedes W17',
    name: ['银车', 'Silver'],
    paint: '#00dcc7',
    night: '#60e9dc',
    day: '#006b61',
  },
  mcl40: {
    zh: '迈凯伦 MCL40',
    en: 'McLaren MCL40',
    name: ['橙车', 'Orange'],
    paint: '#ff8209',
    night: '#ffab41',
    day: '#a84c00',
  },
};
export const teamPairs = {};
for (const a of Object.keys(teams))
  for (const b of Object.keys(teams)) {
    if (a === b) continue;
    const key = a + '-' + b;
    teamPairs[key] = [a, b];
    looks[key] = { night: [teams[a].night, teams[b].night], day: [teams[a].day, teams[b].day] };
  }
export const featuredLook = 'sf26-w17';
export const defaultLook = { channel: 'Gapframe', palette: 'signal', captions: false };
export const cleanLine = (s, n) =>
  typeof s === 'string'
    ? s
        .normalize('NFC')
        .replace(/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/gu, ' ')
        .trim()
        .slice(0, n)
    : '';
const knownWarnings = (items) =>
  ['deleted', 'short'].filter((k) => Array.isArray(items) && items.includes(k));
const codePattern = /^[A-Z0-9]{2,4}$/;

export function studioRace(raw, index, demo = false) {
  const err = 'Invalid event JSON. See the sample. / 赛事文件格式不符，请对照示例。';
  const limits = { results: 80, laps: 15000, control: 5000, pit: 1600 };
  for (const [key, max] of Object.entries(limits)) {
    const items = raw?.[key];
    if (
      !Array.isArray(items) ||
      items.length > max ||
      items.some((t) => !t || typeof t !== 'object' || !Number.isSafeInteger(t.session_key))
    )
      throw Error(err);
  }
  const reference = raw.results[0]?.session_key;
  if (
    !Number.isSafeInteger(reference) ||
    reference < 1 ||
    Object.keys(limits).some((key) => raw[key].some((record) => record.session_key !== reference))
  )
    throw Error(err);
  const ids = raw.results.map((r) => r.driver_number);
  if (
    ids.length < 2 ||
    ids.some((n) => !Number.isInteger(n) || n < 1 || n > 999) ||
    new Set(ids).size !== ids.length
  )
    throw Error(err);
  if (raw.control.some((c) => typeof c.message !== 'string' || c.message.length > 1200))
    throw Error(err);
  if (raw.pit.some((p) => !Number.isInteger(p.driver_number) || !Number.isInteger(p.lap_number)))
    throw Error(err);
  const codes = ids.map((n) => String(raw.codes?.[n] ?? 'C' + n).toUpperCase());
  if (codes.some((c) => !codePattern.test(c)) || new Set(codes).size !== codes.length)
    throw Error('Use unique car codes of 2–4 characters. / 需使用不重复的 2 到 4 位车手代号。');
  const name = cleanLine(raw.title, 32) || 'Race ' + index;
  const source = cleanLine(raw.source, 38) || 'Local timing';
  const url = referenceURL(cleanLine(raw.url, 550));
  const entries = shortlist(raw);
  return entries.map(({ first, second, position, analysis, story, warnings }, i) => ({
    position,
    story,
    analysis,
    race: {
      a: codes[ids.indexOf(first)],
      b: codes[ids.indexOf(second)],
      key: demo ? 'sprint' + i : 'race' + index + '-' + i,
      zh: demo ? '港湾冲刺赛' : name,
      en: demo ? 'Harbor Sprint' : name,
      mode: demo ? 'demo' : 'estimate',
      source: demo ? 'Gapframe  /  Demo' : source,
      rows: analysis.points,
      url: demo ? '' : url,
      date: '',
      fromFeed: true,
      warnings: knownWarnings(warnings),
    },
  }));
}

export function factCheck(copy, analysis, story) {
  // Warn about times absent from the current chart. A match alone cannot prove a claim.
  const values = new Set(
    [story.change, ...analysis.points.map((p) => p.gap)].map((n) => Number(sec(n)))
  );
  const unknown = new Set();
  for (const line of [copy.title, copy.news, ...copy.cues]) {
    for (const m of line.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:seconds?\b|secs?\b|s\b|秒)/gi)) {
      if (!values.has(Number(m[1].replace(',', '.')))) unknown.add(m[1]);
    }
  }
  return [...unknown];
}

// Check explicit crossing references, not durations like "ten laps" or "10 圈".
export function unmatchedLaps(copy, analysis) {
  const laps = new Set(analysis.points.map((p) => p.lap)),
    outside = new Set();
  const references =
    /(?:\b(?:laps?\s+|L)(\d+)(?!\d|\.\d)(?:\s*(?:-|–|—|to)\s*(?:L)?(\d+))?\b|第\s*(\d+)(?:\s*(?:至|到|-|–|—)\s*(?:第\s*)?(\d+))?\s*圈)/gi;
  for (const line of [copy.title, copy.news, ...copy.cues]) {
    for (const match of line.matchAll(references)) {
      for (const digits of match.slice(1)) {
        if (digits !== undefined && !laps.has(Number(digits))) outside.add(Number(digits));
      }
    }
  }
  return [...outside];
}

export function validateCopy(raw) {
  const part = (text, max) => {
    const s = cleanLine(text, max + 1);
    if (!s || s.length > max || s.includes('-->'))
      throw Error(
        'Check empty or oversized fields and subtitle arrows. / 文稿不能为空、过长或含字幕时间箭头。'
      );
    return s;
  };
  if (!Array.isArray(raw?.cues) || raw.cues.length !== 3)
    throw Error('Expected 3 cues. / 需要三句口播。');
  return {
    title: part(raw.title, 58),
    news: part(raw.news, 520),
    cues: raw.cues.map((t) => part(t, 98)),
  };
}

export function saveDraft(view, editorVersion) {
  const { race: r, lang, copy, analysis, story, theme, portrait, look } = view;
  return (
    JSON.stringify(
      {
        format: 'gapframe-cut-v1',
        editorVersion,
        language: lang,
        event: {
          a: r.a,
          b: r.b,
          zh: r.zh,
          en: r.en,
          source: r.source,
          url: r.url || '',
          date: r.date || '',
          rows: analysis.points,
          warnings: knownWarnings(r.warnings),
          provenance: r.mode,
          fromFeed: !!r.fromFeed,
        },
        focus: { kind: story.kind, count: analysis.count },
        text: validateCopy(copy),
        style: {
          presentation: view.presentation === 'story' ? 'story' : 'chart',
          theme,
          portrait,
          channel: look.channel,
          palette: look.palette,
          captions: look.captions,
          ...(look.sound && view.presentation === 'story' ? { sound: true } : {}),
        },
      },
      null,
      2
    ) + '\n'
  );
}

export function readDraft(raw, key) {
  const err = 'Invalid cut file. / 项目文件格式无效。';
  if (raw?.format !== 'gapframe-cut-v1') throw Error(err);
  const { event: r, focus, language: lang, style } = raw;
  if (
    !r ||
    !style ||
    !focus ||
    focus.count > 10 ||
    !['zh', 'en'].includes(lang) ||
    typeof r.a !== 'string' ||
    typeof r.b !== 'string' ||
    !codePattern.test(r.a) ||
    !codePattern.test(r.b) ||
    r.a === r.b
  )
    throw Error(err);
  const rows = validateRows(r.rows).map(({ lap, gap }) => ({ lap, gap }));
  if (rows.length !== focus.count + 1) throw Error(err);
  const index = analyze(rows, focus.count).stories.findIndex((s) => s.kind === focus.kind);
  if (index < 0) throw Error(err);
  const race = {
    key,
    a: r.a,
    b: r.b,
    rows,
    warnings: knownWarnings(r.warnings),
    zh: cleanLine(r.zh, 32),
    en: cleanLine(r.en, 32),
    date: /^\d{4}\.\d{2}\.\d{2}$/.test(r.date) ? r.date : '',
    source: cleanLine(r.source, 38),
    url: referenceURL(cleanLine(r.url, 550)),
    fromFeed: !!r.fromFeed,
    mode:
      r.provenance === 'demo'
        ? 'demo'
        : r.fromFeed || r.provenance === 'estimate'
          ? 'estimate'
          : 'local',
  };
  if (!race.zh || !race.en || !race.source) throw Error(err);
  const look = {
    channel: cleanLine(style.channel, 22) || defaultLook.channel,
    palette:
      typeof style.palette === 'string' && Object.hasOwn(looks, style.palette)
        ? style.palette
        : 'signal',
    captions: style.captions === true,
    ...(style.sound === true && style.presentation === 'story' ? { sound: true } : {}),
  };
  return {
    race,
    story: index,
    count: focus.count,
    lang,
    presentation: style.presentation === 'story' ? 'story' : 'chart',
    portrait: style.portrait === true,
    theme: style.theme === 'day' ? 'day' : 'night',
    look,
    copy: validateCopy(raw.text),
  };
}
