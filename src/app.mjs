import { sec, signed, analyze, writeStory, parseCSV, subtitle, referenceURL } from './model.mjs';
import {
  defaultLook,
  teams,
  teamPairs,
  featuredLook,
  looks,
  studioRace,
  validateCopy,
  factCheck,
  unmatchedLaps,
  saveDraft,
  readDraft,
  cleanLine,
} from './desk.mjs';
import { raceStory } from './story.mjs';
import { loadCars, carPreview } from './cinema.mjs';
import { zipFiles } from './archive.mjs';
import { frame, sizeFor, plotBounds, lowerThird } from './graphics.mjs';
import { encodeClip } from './mp4.mjs';

const library = /* LIBRARY */ [];
const exampleEvent = /* EVENT */ {};
const exampleCSV = /* EXAMPLE */ '';
const $ = (id) => document.getElementById(id);
const el = (tag, txt, cls) => {
  const e = document.createElement(tag);
  if (txt !== undefined) e.textContent = txt;
  if (cls) e.className = cls;
  return e;
};
const paths = {
  car: 'M2 14h2l2-4 6-1 4 3 5 1 1 3h-3M9 16h6M2 14v2h3M9 16a2 2 0 1 1-4 0 2 2 0 1 1 4 0M19 16a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  graph: 'M3 3v18h18M6 14l5-5 4 4 6-8',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2.3Q12 12.4 12 14m0 3v.2',
  scan: 'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M5 15l5-5 4 4 5-6',
  movie: 'M2 5h20v15H2zM3 10h18M7 5l-3 5M14 5l-3 5M21 5l-3 5',
  box: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M8 4l9 5',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  save: 'M3 3h14l4 4v14H3zM7 3v6h9V3M7 21v-8h10v8',
  story: 'M3 4h18v16H3zM7 8h6v4H7zM16 8h1M16 12h1M7 16h10',
  brush: 'M4 5h16v6H4zM20 8h2v6H12v3M10 17h4v5h-4z',
  pen: 'M4 16l13-13 4 4-13 13-5 1zM14 6l4 4',
  chevron: 'M5 9l7 7 7-7',
  upload: 'M12 16V3m-6 6 6-6 6 6M3 15v5h18v-5',
  download: 'M12 3v12m-6-6 6 6 6-6M3 15v5h18v-5',
  inspect: 'M16 16l5 5M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M7 10l2.5 2.5L14 8',
  wide: 'M2 5h20v14H2z',
  tall: 'M5 2h14v20H5z',
  file: 'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h6',
  copy: 'M8 8h13v13H8zM4 16H3V3h13v1',
  check: 'M4 12l5 5L20 6',
  captions: 'M2 4h20v16H2zM6 11h5m3 0h4M6 15h3m3 0h6',
  image: 'M3 3h18v18H3zM3 17l5-5 3 3 4-5 6 7M9 7a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  close: 'M5 5l14 14M5 19 19 5',
  play: 'M6 3v18l14-9z',
  pause: 'M6 4h4v16H6zm8 0h4v16h-4z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1 1m14 14 1 1M4 20l1-1M19 5l1-1',
  moon: 'M21 14a9 9 0 0 1-11-11A9.5 9.5 0 1 0 21 14z',
};
function icon(name) {
  const holder = el('i');
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg'),
    path = document.createElementNS(ns, 'path');
  const filled = ['play', 'pause'].includes(name);
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24',
    width: 18,
    height: 18,
    fill: filled ? 'currentColor' : 'none',
    stroke: 'currentColor',
    'stroke-width': filled ? 1 : 1.8,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  }))
    svg.setAttribute(k, v);
  path.setAttribute('d', paths[name]);
  svg.append(path);
  holder.append(svg);
  return holder;
}
document.querySelectorAll('[data-icon]').forEach((i) => i.replaceWith(icon(i.dataset.icon)));
const labels = Array.from(document.querySelectorAll('[data-en]'), (i) => [i, i.textContent.trim()]);
const query = new URLSearchParams(location.search);
const state = {
  lang: query.get('lang') === 'zh' ? 'zh' : 'en',
  presentation: query.get('style') === 'chart' ? 'chart' : 'story',
  event: 0,
  count: 10,
  through: 0,
  requested: 10,
  story: 0,
  portrait: query.get('view') === 'portrait',
  theme: query.get('theme') === 'day' ? 'day' : 'night',
  mode: 'voice',
  time: 15,
};
const tr = (zh, en) => (state.lang === 'zh' ? zh : en);
const race = () => library[state.event];
const edits = new Map();
let look = { ...defaultLook };
if (state.presentation === 'story') look.palette = featuredLook;
if (Object.hasOwn(looks, query.get('palette'))) look.palette = query.get('palette');
let logoImage = null;
let view,
  raf = 0,
  toastId;
const canvas = $('chart'),
  ctx = canvas.getContext('2d', { alpha: false });
function toast(message) {
  $('toast').hidden = false;
  $('toast').textContent = message;
  clearTimeout(toastId);
  toastId = setTimeout(() => ($('toast').hidden = true), 4400);
}
function save(name, content, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const a = el('a');
  a.download = name;
  a.href = url;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function filename(v = view) {
  const { race: r, analysis: a, copy, lang, portrait } = v;
  return [
    r.mode === 'demo' ? 'gapframe-demo' : 'gapframe',
    r.key,
    r.a,
    r.b,
    'L' + a.start.lap + '-' + a.end.lap,
    copy.kind,
    v.presentation,
    lang,
    portrait ? '9x16' : '16x9',
  ].join('-');
}
function pressed(id, yes) {
  $(id).setAttribute('aria-pressed', String(yes));
}
function statusText(r) {
  if (r.mode === 'demo') return tr('虚构赛事  /  模拟数据', 'Fictional event  /  Sample');
  if (r.mode === 'estimate') return tr('赛果反推  /  需核验', 'Estimate  /  Unverified');
  return tr('本地导入  /  需核验', 'Imported  /  Unverified');
}
function referenceInfo(r) {
  return r.url ? [[tr('原始出处', 'Original source'), r.url]] : [];
}
function notes(r) {
  const common = tr(
    '圈末顺序不能说明超车地点或原因。发布前请核对进站、处罚和比赛画面。',
    'The order at the line cannot establish where or why a pass occurred. Check stops, penalties and footage before publication.'
  );
  const flags = [
    r.mode === 'demo'
      ? tr(
          '车手、赛事和数值均为虚构，供演示使用。',
          'Fictional drivers, event and data for demonstration.'
        )
      : r.mode === 'estimate'
        ? tr(
            '按赛果差距反推，须核对终点时间与原始过线记录。',
            'Estimated from results. Verify the finish margin against timing records.'
          )
        : tr('请核实数据来源与使用权限。', 'Check the source and permissions.'),
    r.warnings?.includes('short')
      ? tr('可用的末段窗口不足 10 圈。', 'A shorter closing window was used.')
      : '',
    r.warnings?.includes('deleted')
      ? tr('有删除圈速的记录，需复查。', 'A lap deletion needs review.')
      : '',
    common,
  ];
  return flags.filter(Boolean).join(tr('', ' '));
}
function method(r) {
  const sign = tr(
    '差值 = ' +
      r.b +
      ' 过线用时 − ' +
      r.a +
      ' 过线用时。正值表示 ' +
      r.a +
      ' 领先，负值表示 ' +
      r.b +
      ' 领先。连线只表示趋势。',
    'Gap = ' +
      r.b +
      ' elapsed time minus ' +
      r.a +
      ' elapsed time. Positive favors ' +
      r.a +
      ', negative favors ' +
      r.b +
      '. Lines show the trend between crossings. '
  );
  return (
    sign +
    (r.fromFeed
      ? tr(
          '以两车赛果差距为终点，逐圈减去两车单圈用时之差。赛后处罚可能使估算失准。',
          'Starting at the classified finish gap, subtract each difference in lap times in reverse. Time penalties can distort this estimate.'
        )
      : tr(
          '只比较连续圈末，不补齐缺失记录。',
          'Only consecutive crossings are compared. Missing values are rejected.'
        ))
  );
}
function copyKey(r, a, s) {
  return [
    r.key,
    state.lang,
    a.count,
    a.end.lap,
    s.kind,
    state.presentation,
    state.presentation === 'story' ? look.palette : '',
  ].join('/');
}
function makeCopy(r, a, s) {
  const copy =
    state.presentation === 'story'
      ? raceStory(r, a, s, state.lang, look.palette)
      : writeStory(r, a, s, state.lang);
  if (r.mode === 'estimate') {
    const prefix = tr('据赛果反推，', 'Estimated from results. ');
    copy.cues[0] = prefix + copy.cues[0];
    copy.news = prefix + copy.news;
  }
  return { ...copy, ...edits.get(copyKey(r, a, s)) };
}
function reviewCopy(id, copy) {
  const missing = factCheck(copy, view.analysis, view.story);
  const box = $(id);
  const outside = unmatchedLaps(copy, view.analysis);
  const warnings = [];
  if (missing.length)
    warnings.push(
      tr('以下秒数未出现在所选数据中，请核对。', 'Check these times against the selected readings.') +
        ' ' +
        missing.map((n) => n + 's').join(' · ')
    );
  if (outside.length)
    warnings.push(
      tr('以下圈号超出当前区间，请核对。', 'These lap numbers are outside the selected window.') +
        ' ' +
        outside.map((n) => 'L' + n).join(' · ')
    );
  box.hidden = !warnings.length;
  box.textContent = warnings.join(' ');
  return box.textContent;
}
function draw() {
  frame(ctx, view, state.time);
  $('counter').textContent = '00:' + String(Math.floor(state.time)).padStart(2, '0');
  $('scrub').value = state.time;
  document
    .querySelectorAll('.cue')
    .forEach((n, i) =>
      n.classList.toggle('current', state.time < 15 && Math.floor(state.time / 5) === i)
    );
}
function stop() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  $('play').replaceChildren(icon('play'));
  $('play').title = tr('播放 15 秒预览', 'Play 15-second preview');
}
function play(t) {
  stop();
  state.time = t;
  $('tooltip').hidden = true;
  const start = performance.now() - 1000 * t;
  $('play').replaceChildren(icon('pause'));
  $('play').title = tr('暂停', 'Pause');
  const tick = (now) => {
    state.time = Math.min(15, Math.max(0, (now - start) / 1000));
    draw();
    if (state.time < 15) raf = requestAnimationFrame(tick);
    else stop();
  };
  raf = requestAnimationFrame(tick);
}
function renderLines() {
  const { copy } = view;
  const voice = state.mode === 'voice';
  pressed('voice', voice);
  pressed('article', !voice);
  $('lines').replaceChildren();
  if (voice)
    copy.cues.forEach((text, i) => {
      const b = el('button', undefined, 'cue');
      b.title = tr('从这一句开始预览', 'Play from this cue');
      b.append(el('time', '00:' + String(i * 5).padStart(2, '0')), el('span', text));
      b.onclick = () => play(i * 5);
      $('lines').append(b);
    });
  else $('lines').append(el('p', copy.news));
}
function renderCheck() {
  const { race: r, analysis: a, story: s, copy } = view;
  $('inputs').textContent = copy.deck;
  $('formula').textContent = copy.formula;
  const basis = tr(
    '正值代表 ' + r.a + ' 领先，负值代表 ' + r.b + ' 领先。',
    'Positive means ' + r.a + ' leads. Negative means ' + r.b + ' leads. '
  );
  $('explain').textContent =
    basis +
    (s.kind === 'near'
      ? tr(
          '比较 ' + a.points.length + ' 个圈末差距的绝对值。',
          'Comparing ' + a.points.length + ' absolute gaps.'
        )
      : tr('净变化 = 区间终点差值 − 起点差值。', 'Net movement = closing gap minus opening gap.'));
  $('note').textContent = notes(r);
  $('method').textContent = method(r);
  $('links').replaceChildren();
  for (const [label, url] of referenceInfo(r)) {
    const link = el('a', label + ' ↗');
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.href = url;
    $('links').append(link);
  }
  $('links').append(el('span', r.source, 'small muted'));
  $('column').textContent = r.b + ' − ' + r.a + ' (s)';
  $('records').replaceChildren();
  a.points.forEach((q, i) => {
    const trRow = el('tr');
    if (q === s.from || q === s.to) trRow.className = 'selected';
    const lead = q.gap > 0 ? r.a : q.gap < 0 ? r.b : '=';
    const change = i ? signed(q.gap - a.points[i - 1].gap) + ' s' : '—';
    for (const txt of ['L' + q.lap, signed(q.gap), lead, change]) trRow.append(el('td', txt));
    $('records').append(trRow);
  });
}
function render() {
  stop();
  state.time = 15;
  $('tooltip').hidden = true;
  const r = race();
  const { lang, count, portrait, theme } = state;
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  labels.forEach(([e, zh]) => {
    e.textContent = tr(zh, e.dataset.en);
  });
  document.title = 'Gapframe — ' + r[lang];
  $('date').textContent = r.date || (r.fromFeed ? tr('赛事扫描', 'RACE SCAN') : 'CSV');
  $('mode').textContent = statusText(r);
  $('event').textContent = r[lang];
  $('races').replaceChildren(
    ...library.map(
      (item, i) =>
        new Option(
          [item.date, item[lang], item.a + ' / ' + item.b].filter(Boolean).join('   ·   '),
          String(i)
        )
    )
  );
  $('races').value = String(state.event);
  $('pair').replaceChildren(
    el('span', r.a, 'driver'),
    el('span', 'VS', 'vs'),
    el('span', r.b, 'driver b')
  );
  $('intervals').replaceChildren();
  const n = state.through - 1;
  const sizes = [...new Set([3, 5, 10, Math.min(n, 10)].filter((i) => i <= n))].sort((a, b) => a - b);
  for (const c of sizes) {
    const b = el('button', c + tr(' 圈', ' laps'));
    b.setAttribute('aria-pressed', String(c === count));
    b.onclick = () => {
      state.requested = c;
      state.count = c;
      state.story = 0;
      render();
      $('intervals').children[sizes.indexOf(c)].focus({ preventScroll: true });
    };
    $('intervals').append(b);
  }
  const a = analyze(r.rows.slice(0, state.through), count);
  $('lapInfo').textContent = 'L' + a.start.lap + ' – L' + a.end.lap;
  $('endLap').title = tr('更改结束圈', 'Change end lap');
  $('endLap').replaceChildren(
    ...r.rows
      .slice(2)
      .map((q, i) => new Option(tr('至第 ' + q.lap + ' 圈', 'Through lap ' + q.lap), String(i + 3)))
      .reverse()
  );
  $('endLap').value = String(state.through);
  $('stories').replaceChildren();
  const allCopy = a.stories.map((s, i) => {
    const copy = makeCopy(r, a, s);
    const b = el('button', undefined, 'story');
    b.setAttribute('aria-pressed', String(i === state.story));
    const mark = icon('check');
    mark.classList.add('pick');
    b.append(el('b', copy.title), el('small', copy.deck), mark);
    b.onclick = () => {
      state.story = i;
      render();
      $('stories').children[i].focus({ preventScroll: true });
    };
    $('stories').append(b);
    return copy;
  });
  view = {
    race: r,
    analysis: a,
    story: a.stories[state.story],
    presentation: state.presentation,
    copy: allCopy[state.story],
    lang,
    portrait,
    theme,
    look,
    logo: logoImage,
  };
  renderStyle();
  reviewCopy('draftStatus', view.copy);
  renderLines();
  renderCheck();
  const [w, h] = sizeFor(portrait);
  $('preview').classList.toggle('portrait', portrait);
  canvas.width = w;
  canvas.height = h;
  canvas.setAttribute('aria-label', view.copy.news);
  const illustrated = view.presentation === 'story';
  pressed('cinematic', illustrated);
  pressed('technical', !illustrated);
  $('preview').classList.toggle('illustrated', illustrated);
  pressed('wide', !portrait);
  pressed('tall', portrait);
  $('theme').replaceChildren(icon(theme === 'night' ? 'sun' : 'moon'));
  $('theme').title = tr('切换配色', 'Switch theme');
  $('format').textContent = w + ' × ' + h + tr(' · 15 秒无声', ' · 15s silent');
  draw();
}
function select(index, angle = 0) {
  state.event = index;
  state.requested = 10;
  state.through = race().rows.length;
  state.count = Math.min(10, state.through - 1);
  state.story = angle;
  render();
}

function inspectPoint(e) {
  const tip = $('tooltip');
  tip.hidden = true;
  if (raf || state.presentation === 'story') return;
  const box = canvas.getBoundingClientRect(),
    container = $('preview').getBoundingClientRect();
  const x = ((e.clientX - box.left) * canvas.width) / box.width,
    y = ((e.clientY - box.top) * canvas.height) / box.height;
  const { L, R, T, B } = plotBounds(view.portrait);
  if (x < L - 30 || x > R + 30 || y < T - 30 || y > B + 80) return;
  const { analysis, copy, race: r } = view;
  const i = Math.max(0, Math.min(analysis.count, Math.round(((x - L) / (R - L)) * analysis.count)));
  const q = analysis.points[i];
  let txt = 'L' + q.lap + '  ·  ' + copy.status(q);
  if (i > 0) {
    const diff = q.gap - analysis.points[i - 1].gap;
    const car = diff > 0 ? r.a : r.b;
    txt +=
      '\n' +
      (diff === 0
        ? tr('本圈用时相同', 'Equal lap times')
        : tr(
            '本圈 ' + car + ' 快 ' + sec(diff) + ' 秒',
            car + ' was ' + sec(diff) + 's faster on this lap'
          ));
  }
  tip.textContent = txt;
  tip.hidden = false;
  tip.style.left =
    Math.max(
      8,
      Math.min(container.width - tip.offsetWidth - 8, e.clientX - container.left - tip.offsetWidth / 2)
    ) + 'px';
  tip.style.top = Math.max(8, e.clientY - container.top - tip.offsetHeight - 18) + 'px';
}
canvas.onpointermove = inspectPoint;
canvas.onclick = (e) => (state.presentation === 'story' ? $('play').click() : inspectPoint(e));
for (const [id, style] of [
  ['cinematic', 'story'],
  ['technical', 'chart'],
]) {
  $(id).onclick = () => {
    state.presentation = style;
    render();
  };
}
canvas.onpointerleave = () => ($('tooltip').hidden = true);
$('endLap').onchange = () => {
  state.through = Number($('endLap').value);
  state.count = Math.min(state.requested, state.through - 1);
  state.story = 0;
  render();
};
$('races').onchange = (e) => select(Number(e.target.value));
$('theme').onclick = () => {
  state.theme = state.theme === 'night' ? 'day' : 'night';
  render();
};
$('lang').onclick = () => {
  state.lang = state.lang === 'zh' ? 'en' : 'zh';
  render();
};
$('wide').onclick = () => {
  state.portrait = false;
  render();
};
$('tall').onclick = () => {
  state.portrait = true;
  render();
};
$('voice').onclick = () => {
  state.mode = 'voice';
  renderLines();
};
$('article').onclick = () => {
  state.mode = 'article';
  renderLines();
};
$('play').onclick = () => (raf ? stop() : play(state.time >= 15 ? 0 : state.time));
$('scrub').oninput = (e) => {
  stop();
  state.time = Number(e.target.value);
  draw();
};
$('copy').onclick = async () => {
  const text = state.mode === 'voice' ? view.copy.cues.join('\n') : view.copy.news;
  try {
    await navigator.clipboard.writeText(text);
    toast(tr('已复制', 'Copied'));
  } catch {
    const box = el('textarea');
    box.value = text;
    document.body.append(box);
    box.select();
    const okay = document.execCommand('copy');
    box.remove();
    if (!okay) save(filename() + '.txt', text);
    toast(okay ? tr('已复制', 'Copied') : tr('已改为下载文稿', 'Saved a text file instead'));
  }
};
// Save only the active story. Every media export uses this same immutable cut.
const escapeMd = (s) => s.replace(/[\\\x60*_<>[\]()#!|~$]/g, '\\$&');
function notesFile(v) {
  const { race: r, analysis: a, copy, story } = v;
  const flags = factCheck(copy, a, story);
  const outside = unmatchedLaps(copy, a);
  const lines = [
    '# ' + escapeMd(r[v.lang]) + ' · ' + escapeMd(copy.title),
    '',
    [statusText(r), r.date, 'L' + a.start.lap + '–' + a.end.lap].filter(Boolean).join(' · '),
    '',
    '## ' + tr('新闻导语', 'News lead'),
    '',
    escapeMd(copy.news),
    '',
    '## ' + tr('15 秒口播', 'Voiceover · 15s'),
    '',
    ...copy.cues.map((l, i) => '- ' + i * 5 + '–' + (i + 1) * 5 + 's  ' + escapeMd(l)),
    '',
    '## ' + tr('计算与限制', 'Calculation and limits'),
    '',
    copy.deck,
    '',
    copy.formula,
    '',
    method(r),
    '',
    ...(v.presentation === 'story'
      ? [
          tr(
            '车距仅示意过线顺序，不能换算为实际距离。',
            'Car spacing illustrates the order of the two crossings. It does not measure physical distance.'
          ),
          ...(teamPairs[v.look.palette]
            ? [
                tr(
                  '涂装为独立绘制的示意，不能据此判断参赛车队。',
                  'Liveries are independent illustrations. They do not identify the participating teams.'
                ),
                ...teamPairs[v.look.palette].map(
                  (team, i) => (i ? r.b : r.a) + ' · ' + teams[team][v.lang]
                ),
              ]
            : []),
          '',
        ]
      : []),
    notes(r),
    '',
    ...(flags.length
      ? [tr('待核对的秒数', 'Unmatched times') + ' · ' + flags.map((n) => n + 's').join(', '), '']
      : []),
    ...(outside.length
      ? [
          tr('区间外的圈号', 'Laps outside this window') +
            ' · ' +
            outside.map((n) => 'L' + n).join(', '),
          '',
        ]
      : []),
    '## ' + tr('所选过线差', 'Selected crossings'),
    '',
    '| ' +
      tr('圈末', 'Lap end') +
      ' | ' +
      r.b +
      ' − ' +
      r.a +
      ' (s) | ' +
      tr('两车中领先者', 'Ahead in pair') +
      ' |',
    '| --: | --: | :-- |',
    ...a.points.map(
      (p) =>
        '| L' + p.lap + ' | ' + signed(p.gap) + ' | ' + (p.gap > 0 ? r.a : p.gap < 0 ? r.b : '=') + ' |'
    ),
    '',
    '## ' + tr('来源', 'Source'),
    '',
    escapeMd(r.source),
    ...referenceInfo(r).map(([label, url]) => '- [' + label + '](' + url + ')'),
    '',
    v.look.channel === defaultLook.channel ? 'Gapframe' : escapeMd(v.look.channel) + ' · Gapframe',
  ];
  return lines.join('\n') + '\n';
}
$('brief').onclick = () => save(filename() + '.md', notesFile(view), 'text/markdown;charset=utf-8');
$('srt').onclick = () =>
  save(filename() + '.srt', subtitle(view.copy.cues), 'application/x-subrip;charset=utf-8');
$('saveDraft').onclick = () => {
  try {
    save(filename() + '.gapframe.json', saveDraft(view), 'application/json');
    toast(
      tr(
        '已保存当前选题、文稿和配色。重新打开时需再次选择标识图片。',
        'Current story, copy and colors saved. Reopen the project and reselect the logo.'
      )
    );
  } catch (e) {
    toast(e.message);
  }
};
function closeAll() {
  for (const dlg of document.querySelectorAll('dialog[open]')) dlg.close();
}
function modal(id) {
  stop();
  closeAll();
  $(id).showModal();
}
document
  .querySelectorAll('[data-close]')
  .forEach((b) => (b.onclick = () => $(b.dataset.close).close()));
$('help').onclick = () => modal('guide');
function downloadCanvas(target) {
  return new Promise((resolve, reject) =>
    target.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error(tr('图片导出失败', 'Image export failed')))),
      'image/png'
    )
  );
}
function paint(v, layer = false, target = el('canvas')) {
  [target.width, target.height] = sizeFor(v.portrait);
  const g = target.getContext('2d', { alpha: layer });
  if (layer) lowerThird(g, v);
  else frame(g, v);
  return target;
}
async function imageExport(layer) {
  const v = view;
  try {
    const output = await downloadCanvas(paint(v, layer));
    save(filename(v) + (layer ? '-overlay.png' : '.png'), output);
    if (layer) $('layerPreview').close();
  } catch (e) {
    closeAll();
    toast(e.message);
  }
}
$('png').onclick = () => imageExport(false);
$('overlay').onclick = $('styleOverlay').onclick = () => {
  paint(view, true, $('overlayCanvas'));
  $('layerSpec').textContent = sizeFor(view.portrait).join(' × ') + ' · PNG';
  modal('layerPreview');
};
$('getLayer').onclick = () => imageExport(true);
$('pack').onclick = () => {
  $('kitTitle').textContent = view.copy.title + '   ·   ' + sizeFor(view.portrait).join(' × ');
  const supported = Boolean(window.VideoEncoder && window.VideoFrame);
  $('withVideo').disabled = !supported;
  if (!supported) $('withVideo').checked = false;
  reviewCopy('kitWarn', view.copy);
  if (!supported) {
    $('kitWarn').hidden = false;
    $('kitWarn').textContent +=
      ' ' +
      tr(
        '此浏览器无法生成视频，其余素材可正常导出。',
        'Video unavailable in this browser. You can still export all other assets.'
      );
  }
  modal('kit');
};
let cancelled = false;
function abortExport() {
  cancelled = true;
}
$('encoding').oncancel = (e) => {
  e.preventDefault();
  abortExport();
};
$('cancel').onclick = abortExport;
async function exportCut(kit) {
  const v = view,
    video = !kit || $('withVideo').checked;
  cancelled = false;
  $('progress').value = 0;
  $('progressTitle').textContent = video
    ? tr('正在本机生成视频', 'Encoding video locally')
    : tr('正在打包素材', 'Preparing media kit');
  $('progressInfo').textContent = video
    ? tr('15 秒 · H.264 · 无音轨', '15 seconds · H.264 · No audio')
    : 'PNG · SRT · MD';
  modal('encoding');
  const progress = (f) => {
    if (cancelled) throw Error(tr('已取消导出', 'Export cancelled'));
    $('progress').value = f;
  };
  try {
    const clip = video
      ? await encodeClip(...sizeFor(v.portrait), (g, t) => frame(g, v, t), progress)
      : null;
    progress(video ? 0.98 : 0.12);
    if (kit) {
      const files = {
        [v.presentation === 'story' ? 'poster.png' : 'chart.png']: await downloadCanvas(paint(v)),
        'overlay.png': await downloadCanvas(paint(v, true)),
        'captions.srt': subtitle(v.copy.cues),
        'notes.md': notesFile(v),
      };
      if (clip) files['clip.mp4'] = clip;
      const bundle = await zipFiles(files);
      progress(1);
      save(filename(v) + '.zip', bundle);
    } else {
      progress(1);
      save(filename(v) + '.mp4', clip);
    }
    toast(kit ? tr('素材包已生成', 'Media kit ready') : tr('MP4 已生成', 'MP4 ready'));
  } catch (e) {
    toast(e.message);
  } finally {
    $('encoding').close();
  }
}
$('mp4').onclick = () => exportCut(false);
$('getPack').onclick = () => exportCut(true);

// Per-angle copy is independent across languages, lap windows and events.
function editValues() {
  return {
    title: $('headline').value,
    news: $('lead').value,
    cues: [0, 1, 2].map((i) => $('line' + i).value),
  };
}
$('edit').onclick = () => {
  $('editBasis').textContent = view.copy.deck;
  $('headline').value = view.copy.title;
  $('lead').value = view.copy.news;
  view.copy.cues.forEach((cue, i) => ($('line' + i).value = cue));
  reviewCopy('editWarning', view.copy);
  modal('editText');
};
$('editForm').oninput = () => reviewCopy('editWarning', editValues());
$('editForm').onsubmit = (e) => {
  e.preventDefault();
  try {
    edits.set(copyKey(view.race, view.analysis, view.story), validateCopy(editValues()));
    $('editText').close();
    render();
  } catch (error) {
    $('editWarning').hidden = false;
    $('editWarning').textContent = error.message;
  }
};
$('resetCopy').onclick = () => {
  edits.delete(copyKey(view.race, view.analysis, view.story));
  $('editText').close();
  render();
};

// Local brand assets are rasterized in memory and never embedded in project JSON.
function setPanel(style) {
  $('stylePanel').hidden = !style;
  $('storyPanel').hidden = style;
  pressed('storyTab', !style);
  pressed('designTab', style);
}
$('storyTab').onclick = () => setPanel(false);
$('designTab').onclick = () => setPanel(true);
function renderStyle() {
  const names = {
    signal: tr('信号', 'Signal'),
    sunset: tr('落日', 'Sunset'),
    orchid: tr('兰花', 'Orchid'),
    arctic: tr('极光', 'Aurora'),
  };
  const colors = looks[look.palette][state.theme];
  const pair = teamPairs[look.palette];
  for (const i of [0, 1]) {
    const id = i ? 'B' : 'A',
      code = i ? view.race.b : view.race.a;
    const select = $('team' + id);
    $('code' + id).textContent = code;
    select.replaceChildren(
      new Option(tr('自选配色', 'Custom palette'), ''),
      ...Object.keys(teams).map((k) => new Option(teams[k][state.lang], k))
    );
    select.value = pair?.[i] || '';
    const img = $('thumb' + id);
    img.hidden = !pair;
    if (pair) img.src = carPreview(pair[i]);
    else img.removeAttribute('src');
    select.onchange = () => {
      const k = select.value;
      if (!k) {
        look = { ...look, palette: 'signal' };
      } else {
        const other = pair?.[1 - i];
        const next =
          other && other !== k ? other : pair?.[i] || Object.keys(teams).find((n) => n !== k);
        look = { ...look, palette: (i ? [next, k] : [k, next]).join('-') };
      }
      render();
      select.focus({ preventScroll: true });
    };
  }
  $('swapCars').disabled = !pair;
  $('pair').style.setProperty('--a', colors[0]);
  $('pair').style.setProperty('--b', colors[1]);
  if (document.activeElement !== $('channel')) $('channel').value = look.channel;
  $('logoStatus').textContent = logoImage ? tr('已载入', 'Loaded') : 'PNG / JPG / WebP';
  $('dropLogo').hidden = !logoImage;
  $('burn').checked = look.captions;
  $('palettes').replaceChildren(
    ...Object.entries(looks)
      .filter(([key]) => !teamPairs[key])
      .map(([key, colors]) => {
        const b = el('button');
        b.dataset.palette = key;
        b.setAttribute('aria-pressed', String(key === look.palette));
        const swatch = el('i', undefined, 'swatch');
        for (const color of colors[state.theme]) {
          const chip = el('span');
          chip.style.background = color;
          swatch.append(chip);
        }
        b.append(swatch, el('span', names[key]));
        b.onclick = () => {
          look = { ...look, palette: key };
          render();
          $('palettes').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
        };
        return b;
      })
  );
}
$('swapCars').onclick = () => {
  const cars = teamPairs[look.palette];
  if (!cars) return;
  look = { ...look, palette: [...cars].reverse().join('-') };
  render();
};
$('channel').oninput = () => {
  stop();
  look = { ...look, channel: cleanLine($('channel').value, 22) || defaultLook.channel };
  view.look = look;
  draw();
};
$('channel').onblur = () => ($('channel').value = look.channel);
let logoVersion = 0;
function clearLogo() {
  ++logoVersion;
  logoImage?.close();
  logoImage = null;
  $('logo').value = '';
}
$('resetLook').onclick = () => {
  clearLogo();
  look = { ...defaultLook, palette: state.presentation === 'story' ? featuredLook : 'signal' };
  render();
};
$('dropLogo').onclick = () => {
  clearLogo();
  render();
};
$('logo').onchange = async () => {
  const file = $('logo').files[0];
  if (!file) return;
  const version = ++logoVersion;
  try {
    if (!/^image\/(?:png|jpeg|webp)$/.test(file.type) || file.size > 2 * 1024 * 1024) throw Error();
    const bitmap = await createImageBitmap(file);
    if (version !== logoVersion) {
      bitmap.close();
      return;
    }
    if (!bitmap.width || !bitmap.height || bitmap.width > 4096 || bitmap.height > 4096) {
      bitmap.close();
      throw Error();
    }
    logoImage?.close();
    logoImage = bitmap;
    render();
  } catch {
    toast(
      tr(
        '请选择 2 MB 以内、长宽不超过 4096 的 PNG、JPG 或 WebP。',
        'Choose PNG, JPG or WebP up to 2 MB and 4096 pixels per side.'
      )
    );
  } finally {
    $('logo').value = '';
  }
};
$('burn').onchange = () => {
  look = { ...look, captions: $('burn').checked };
  render();
  if (look.captions) {
    state.time = 7;
    draw();
  }
};

// Scan a normalized race file in memory. Retain only the shortlisted pairs.
let latestScan = null;
function showPitches(entries, synthetic = false) {
  const first = entries[0].race;
  const venue = first[state.lang];
  $('finderDesc').textContent =
    venue +
    ' · ' +
    (synthetic ? tr('模拟比赛', 'Fictional race') : tr('按赛果反推', 'Estimated gaps')) +
    ' · ' +
    tr(
      '比较同圈完赛且名次相邻的车手，优先看领跑组、顺序反转与最小差距。',
      'Adjacent finishers on the same lap, ranked for the lead battle, changes of order and close gaps.'
    );
  $('pitches').replaceChildren(
    ...entries.map(({ race: r, position, analysis: a, story: i }) => {
      const s = a.stories[i],
        copy = makeCopy(r, a, s);
      const b = el('button', undefined, 'pitch');
      const row = el('div', undefined, 'pitchRow');
      row.append(
        el('span', 'P' + position + ' / P' + (position + 1) + '   ·   ' + r.a + ' – ' + r.b),
        el('span', copy.tag)
      );
      b.append(row, el('strong', copy.title), el('small', copy.deck), icon('chevron'));
      b.onclick = () => {
        let idx = library.findIndex((t) => t.key === r.key);
        if (idx < 0) idx = library.push(r) - 1;
        $('finder').close();
        setPanel(false);
        select(idx, i);
      };
      return b;
    })
  );
  $('exampleRace').hidden = !synthetic;
  $('newSample').hidden = synthetic;
  modal('finder');
}
function showExample() {
  showPitches(studioRace(exampleEvent, 0, true), true);
}
$('openFinder').onclick = () => (latestScan ? showPitches(latestScan) : showExample());
$('tryRace').onclick = $('newSample').onclick = showExample;
const downloadRace = () =>
  save('gapframe-race.json', JSON.stringify(exampleEvent, null, 2) + '\n', 'application/json');
$('exampleRace').onclick = downloadRace;
$('importRace').onclick = () => openImport('race');

let kind = 'csv',
  scanNumber = 0;
function fileType(value) {
  kind = value;
  const csv = kind === 'csv',
    event = kind === 'race';
  $('csvMeta').hidden = !csv;
  $('csvMeta')
    .querySelectorAll('input')
    .forEach((node) => (node.disabled = !csv));
  $('otherHelp').hidden = csv;
  $('otherHelp').textContent = event
    ? tr(
        '请选择包含赛果、单圈用时、进站和赛会消息的 JSON。只导入已获授权的数据，估算结果需自行核对。',
        'Use a permitted JSON with results, lap times, pit stops and race control. Check all estimated gaps against your timing source.'
      )
    : tr(
        '重新打开已保存的 Gapframe 项目。载入后，请在画面设计中重新选择标识图片。',
        'Reopen a saved Gapframe project. Choose your logo again in Design after loading.'
      );
  $('fileLabel').textContent = csv
    ? 'CSV · lap,gap_s'
    : event
      ? 'JSON · results, laps, pit, control'
      : '*.gapframe.json';
  $('csv').accept = csv ? '.csv,text/csv' : '.json,application/json';
  $('csv').value = '';
  $('error').textContent = '';
  $('limit').textContent = csv ? '3–201 ' + tr('行', 'rows') + ' · 64 KB' : event ? '8 MB' : '128 KB';
  $('sample').hidden = kind === 'cut';
  $('load').textContent = event ? tr('扫描赛事', 'Scan race') : tr('打开', 'Open');
  pressed('kindCSV', csv);
  pressed('kindRace', event);
  pressed('kindCut', kind === 'cut');
}
function openImport(value = 'csv') {
  $('importForm').reset();
  $('inputName').value = tr('自选赛事', 'My event');
  $('source').value = tr('自有计时表', 'Local timing');
  fileType(value);
  modal('import');
}
$('openImport').onclick = () => openImport();
$('kindCSV').onclick = () => fileType('csv');
$('kindRace').onclick = () => fileType('race');
$('kindCut').onclick = () => fileType('cut');
$('close').onclick = () => $('import').close();
$('sample').onclick = () =>
  kind === 'csv' ? save('gapframe-sample.csv', exampleCSV, 'text/csv') : downloadRace();
function openProject(data) {
  const saved = readDraft(data, 'cut' + library.length);
  const { race: r, story, count, lang, portrait, theme, copy } = saved;
  const a = analyze(r.rows, count);
  const index = library.push(r) - 1;
  clearLogo();
  look = saved.look;
  Object.assign(state, {
    event: index,
    presentation: saved.presentation,
    story,
    count,
    lang,
    portrait,
    theme,
    requested: count,
    through: r.rows.length,
    mode: 'voice',
  });
  edits.set(copyKey(r, a, a.stories[story]), copy);
  $('import').close();
  setPanel(false);
  render();
  toast(tr('项目已打开。如有标识，请重新选择。', 'Project opened. Reselect your logo if needed.'));
}
$('importForm').onsubmit = async (e) => {
  e.preventDefault();
  const file = $('csv').files[0],
    type = kind;
  if (!file) return;
  $('load').disabled = true;
  try {
    if (file.size > { csv: 65536, race: 8 * 1024 * 1024, cut: 131072 }[type])
      throw Error(tr('文件过大，请检查大小。', 'File exceeds the size limit.'));
    const text = await file.text();
    if (!$('import').open || file !== $('csv').files[0] || kind !== type) return;
    if (type !== 'csv') {
      let data;
      try {
        data = JSON.parse(text.replace(/^\uFEFF/, ''));
      } catch {
        throw Error(tr('无法解析 JSON，请对照示例。', 'Invalid JSON. Check the example.'));
      }
      if (type === 'cut') {
        openProject(data);
        return;
      }
      const candidates = studioRace(data, ++scanNumber);
      if (!candidates.length)
        throw Error(
          tr(
            '没有找到可核对的组合。请检查同圈完赛、进站、处罚与完赛消息，或导入已核对的圈末 CSV。',
            'No eligible pair. Check lap counts, stops, penalties and finish messages, or import verified crossings as CSV.'
          )
        );
      latestScan = candidates;
      showPitches(candidates);
      return;
    }
    const a = $('inputA').value.toUpperCase(),
      b = $('inputB').value.toUpperCase();
    const name = cleanLine($('inputName').value, 32),
      source = cleanLine($('source').value, 38);
    if (a === b) throw Error(tr('两位车手代号必须不同。', 'Choose different car codes.'));
    if (!name || !source) throw Error(tr('请填写赛事名与来源。', 'Enter the event and source.'));
    const url = referenceURL($('sourceURL').value);
    const rows = parseCSV(text);
    const index =
      library.push({
        key: 'local' + library.length,
        zh: name,
        en: name,
        mode: 'local',
        a,
        b,
        rows,
        source,
        url,
        date: '',
      }) - 1;
    $('import').close();
    setPanel(false);
    select(index);
  } catch (error) {
    $('error').textContent = error.message;
  } finally {
    $('load').disabled = false;
  }
};
const demoId = library.findIndex((t) => t.key === query.get('sample'));
loadCars().then(
  () => select(Math.max(demoId, 0)),
  () => {
    state.presentation = 'chart';
    $('cinematic').disabled = true;
    select(Math.max(demoId, 0));
    toast(tr('赛车图像加载失败，已切换到数据图表。', 'Car artwork unavailable. Lap chart selected.'));
  }
);
