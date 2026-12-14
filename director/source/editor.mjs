import {
  preset,
  cars,
  types,
  keys,
  sec,
  clamp,
  framesAt,
  fps,
  locate,
  strategic,
  isPit,
  parseScript,
  makeScript,
  constrain,
  parseSrt,
  stamp,
  formatSrt,
  readRace,
  scanRace,
  nameOf,
} from './events.mjs';
import { parseField, detectField, restoreTrace } from './field.mjs';
import { openField } from './field-ui.mjs';
import { makeCutDesk } from './cut-ui.mjs';
import { openJapan } from './japan-ui.mjs';
import { openArchive, loadHud } from './archive-ui.mjs';
import { makeStintRace } from './stint-fixture.mjs';
import { findingTitle, findingOutcome, findingLine } from './findings.mjs';
import { pairedExample, restoreStops, clockSplit, demoStopClocks } from './service.mjs';
import { editClocks, pitPanel } from './pit-controls.mjs';
import { shortlist, makeReel, retime, formatCaptions, sourceNotes } from './director.mjs';
import { editorVersion, projectFile } from './project.mjs';
import { restoreTelemetry } from './telemetry.mjs';
import { stages, stepAt } from './motion.mjs';
import { makePainter } from './paint.mjs';
import { movie, save, still } from './encode.mjs';
import { mixSound, hz, wave, decodeNarration } from './sound.mjs';
import { zipFiles } from './archive.mjs';
import thumbs from './thumbnails.json';
import examples from '../scripts/examples.json';
import sampleCSV from './samples/harbor.csv';
import { makeRidge } from './fixtures.mjs';
import { openBatch } from './batch.mjs';
const $ = (id) => document.getElementById(id),
  $$ = (selector) => [...document.querySelectorAll(selector)];
const symbols = {
  lines: 'M4 5h13M4 10h9M4 15h6M4 20h9M16 12l5 3-5 3z',
  spark: 'M3 8V4h4m10 0h4v4m0 8v4h-4M7 20H3v-4M4 12h16M9 15h6M9 9h6',
  export: 'M12 3v12M7 10l5 5 5-5M4 16v4h16v-4',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  play: 'M6 4l13 8-13 8z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  replay: 'M4 5v5h5M4 10a8 8 0 1 1 1.4 7',
  image:
    'M4 3h16a1 1 0 0 1 1 1v16H3V4a1 1 0 0 1 1-1zM3 17l5-5 4 4 3-3 6 5M17 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  x: 'M5 5l14 14M19 5L5 19',
  muted: 'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
  sound: 'M3 9h4l5-4v14l-5-4H3zM16 9a4.3 4.3 0 0 1 0 6M19 6a8.5 8.5 0 0 1 0 12',
  undo: 'M4 5v6h6M4 11q4-5 10-4t7 11',
  plus: 'M12 4v16M4 12h16',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  copy: 'M9 9h11v12H9zM5 16H3V3h12v2',
  audio: 'M3 10v4M7.5 6v12M12 3v18M16.5 7v10M21 10v4',
  swap: 'M3 8h17l-4-4M21 16H4l4 4',
  folder: 'M3 5h6l2 2h10v13H3z',
  movie: 'M3 6h13v12H3zM16 10l5-3v10l-5-3',
  write: 'M4 20l2-5L17 4l3 3L9 18zM16 5l3 3',
  info: 'M12 11v6m0-10v.5M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
};
const svg = (n) =>
  `<svg viewBox="0 0 24 24" fill="${['play', 'pause'].includes(n) ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${n === 'dots' ? 3.5 : 1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${symbols[n]}"/></svg>`;
const e = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const url = new URL(location.href),
  cnStart = url.searchParams.get('lang') !== 'en',
  tr = (a, b) => (cn ? a : b);
let cn = cnStart,
  lang = cn ? 'zh' : 'en';
const firstKind = keys.includes(url.searchParams.get('shot')) ? url.searchParams.get('shot') : 'pass';
const embed = $('gf-session');
let fieldState = null,
  cutters;
function videoDialog(spec, file) {
  cutters ??= makeCutDesk({
    tr,
    language: () => lang,
    modal,
    painter: tool,
    sendAnimations(shots, hud, context) {
      if (context) for (const shot of shots) liveShots.set(shot, context);
      setShots(shots, false, hud);
    },
  });
  cutters(spec, file);
}
// A local project may carry readings for offline replay. Only a shot made
// through the picker in this tab has an archive context for later requests.
const liveShots = new WeakMap();
const showcase = examples.find(([name]) => name === url.searchParams.get('example'));
let list =
    url.searchParams.get('open') === 'pit'
      ? [pairedExample(url.searchParams.get('outcome') !== 'loss')]
      : showcase
        ? showcase[1].map((v) => preset(v.kind, v))
        : [preset(firstKind)],
  sel = 0,
  frame = 0,
  tool = null,
  playing = false,
  monitor = false,
  busy = false,
  mutating = false,
  rebuildParams = false;
let options = {
    tall: showcase ? !!showcase[2].tall : url.searchParams.get('view') === 'portrait',
    labels: true,
    hud: true,
    caption: false,
    sound: true,
    lang,
    quick: false,
  },
  history = [],
  voice = null,
  voiceName = '',
  cache = null;
let timer,
  raf,
  audioContext,
  node,
  origin,
  initial,
  lastRendered = -1,
  loadedScript = '',
  customCSV = null,
  raceLibrary = [];
const active = () => list[sel],
  len = () => framesAt(list),
  canvas = $('film'),
  ctx = canvas.getContext('2d', { alpha: false }),
  pop = $('pop');
const num = (v) => String(Math.round(v * 1000) / 1000),
  timecode = (f) => {
    let t = Math.floor(f / fps);
    return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  };
const title = (k) => types[k]?.[cn ? 0 : 1] || tr('待核实', 'Review');
const copy = (s) => s.caption || makeScript(s, lang),
  paper = (s) => s.style === 'ink',
  pal = (i) => ({
    ...cars[active().skins[i]],
    color: active().colors?.[i] || cars[active().skins[i]].color,
  });
const optList = (values, val) =>
  values
    .map(
      ([v, t]) =>
        `<option value="${e(v)}"${String(v) === String(val) ? ' selected' : ''}>${e(t)}</option>`
    )
    .join('');
function inform(message) {
  clearTimeout(timer);
  if (pop.open) {
    let ele = $('modalMessage');
    if (ele) {
      ele.hidden = false;
      ele.textContent = message;
      return;
    }
  }
  $('toast').textContent = message;
  $('toast').hidden = false;
  timer = setTimeout(() => ($('toast').hidden = true), 4200);
}
function fail(err) {
  inform(String(err?.message || err).slice(0, 360));
}
function translate() {
  lang = cn ? 'zh' : 'en';
  options.lang = lang;
  document.documentElement.lang = cn ? 'zh-CN' : 'en';
  document.title = 'Gapframe Director · ' + tr('赛车动画工坊', 'Motorsport animation studio');
  $$('[data-t]').forEach((n) => {
    n.textContent = n.dataset.t.split('|')[cn ? 0 : 1];
  });
  $$('[data-a]').forEach((n) => {
    let label = n.dataset.a.split('|')[cn ? 0 : 1];
    n.title = label;
    n.setAttribute('aria-label', label);
  });
  $$('[data-icon]').forEach((n) => (n.innerHTML = svg(n.dataset.icon)));
  $('lang').textContent = tr('EN', '中文');
}
function copyShot(s) {
  const copy = structuredClone(s);
  if (liveShots.has(s)) liveShots.set(copy, liveShots.get(s));
  return copy;
}
function snapshot() {
  return { list: list.map(copyShot), sel, frame, options: { ...options }, voice, voiceName };
}
function push() {
  history.push(snapshot());
  if (history.length > 25) history.shift();
  $('undo').disabled = false;
}
function undo() {
  if (!history.length || busy) return;
  pause();
  const state = history.pop();
  list = state.list;
  sel = state.sel;
  frame = state.frame;
  options = { ...state.options, lang };
  voice = state.voice;
  voiceName = state.voiceName;
  invalidate();
  refresh();
}
function modal(text, html) {
  pause();
  $('dialogTitle').textContent = text;
  $('body').innerHTML = html + '<div id="modalMessage" class="message" hidden></div>';
  if (!pop.open) pop.showModal();
  pop.scrollTop = 0;
}
function close() {
  if (!busy) pop.close();
}
function invalidate() {
  cache = null;
}
function currentOptions() {
  return { ...options, lang, voice };
}
function stopAudio() {
  if (node) {
    try {
      node.stop();
    } catch {}
    node.disconnect();
    node = null;
  }
}
async function startAudio() {
  if (!monitor || !playing || (!options.sound && !voice)) return;
  try {
    audioContext ??= new AudioContext({ sampleRate: hz });
    if (audioContext.state !== 'running') await audioContext.resume();
    if (!playing || !monitor) return;
    if (!cache) {
      const bytes = mixSound(list, options.sound, voice);
      if (!bytes) return;
      const b = audioContext.createBuffer(1, bytes.length / 2, hz),
        dst = b.getChannelData(0),
        data = new Int16Array(bytes.buffer);
      for (let i = 0; i < dst.length; i++) dst[i] = data[i] / 32768;
      cache = b;
    }
    stopAudio();
    node = audioContext.createBufferSource();
    node.buffer = cache;
    node.connect(audioContext.destination);
    let offset = initial / fps + (performance.now() - origin) / 1000;
    if (offset < cache.duration) node.start(0, offset);
  } catch {
    monitor = false;
    playerUI();
    inform(tr('此环境不能试听。', 'Audio monitoring is unavailable.'));
  }
}
function playerUI() {
  $('play').innerHTML = svg(playing ? 'pause' : 'play');
  $('play').title = playing ? tr('暂停', 'Pause') : tr('播放', 'Play');
  $('play').setAttribute('aria-label', $('play').title);
  $('monitor').innerHTML = svg(monitor ? 'sound' : 'muted');
  $('monitor').title = monitor ? tr('关闭试听', 'Mute preview') : tr('开启试听', 'Listen to preview');
  $('monitor').setAttribute('aria-label', $('monitor').title);
  $('monitor').setAttribute('aria-pressed', String(monitor));
}
function draw() {
  if (!tool || busy) return;
  const o = locate(list, frame);
  if (sel !== o.index) {
    sel = o.index;
    panels();
    strip();
    pickers();
    chapters();
  }
  tool.paint(ctx, o.s, o.p, options);
  const i = stepAt(o.s, o.p);
  $$('#segments button').forEach((b, j) => {
    const state = String(j === i);
    if (b.getAttribute('aria-current') !== state) b.setAttribute('aria-current', state);
  });
  $('seek').value = frame;
  $('playLine').style.setProperty('--play', (100 * frame) / Math.max(1, len() - 1) + '%');
  $('duration').textContent = timecode(frame >= len() - 1 ? len() : frame) + ' / ' + timecode(len());
  lastRendered = frame;
}
function pause() {
  playing = false;
  cancelAnimationFrame(raf);
  stopAudio();
  playerUI();
}
function tick() {
  if (!playing || busy) return;
  frame = Math.min(len() - 1, initial + Math.floor(((performance.now() - origin) / 1000) * fps));
  if (frame !== lastRendered) draw();
  if (frame >= len() - 1) {
    pause();
    return;
  }
  raf = requestAnimationFrame(tick);
}
function play(from = frame) {
  if (busy || !tool) return;
  pause();
  frame = from >= len() - 1 ? 0 : from;
  playing = true;
  initial = frame;
  origin = performance.now();
  playerUI();
  draw();
  origin = performance.now();
  startAudio();
  tick();
}
function toggle() {
  if (playing) pause();
  else play();
}
function gotoFrame(v) {
  if (busy) return;
  pause();
  frame = clamp(Math.round(v), 0, len() - 1);
  draw();
}
function jump(i, autoplay = false) {
  pause();
  sel = clamp(i, 0, list.length - 1);
  frame = framesAt(list, sel);
  refresh();
  if (autoplay) play(frame);
}
function canAppend(shots) {
  if (shots.length > 24 || framesAt(shots) > 180 * fps)
    throw Error(
      tr('一条时间线最多 24 个镜头、180 秒。', 'Up to 24 shots and 180 seconds per sequence.')
    );
}
function setShots(shots, append = false, hud = options.hud) {
  try {
    const target = append ? [...list, ...shots] : shots;
    canAppend(target);
    push();
    let start = append ? list.length : 0;
    list = target;
    options.hud = hud;
    if (!append) {
      voice = null;
      voiceName = '';
    }
    invalidate();
    close();
    jump(start, true);
  } catch (err) {
    fail(err);
  }
}
function replace(k, add = false) {
  if (busy) return;
  let old = active();
  const next = preset(k, {
    style: old.style,
    skins: old.skins,
    names: old.names,
    customNames: old.customNames,
  });
  if (!add && old.caption)
    Object.assign(next, {
      caption: old.caption,
      captionWindow: old.captionWindow,
      captionDirty: !old.unmatched,
      source: 'script',
      numberSource: 'illustrative',
      lap: old.lap,
      lapGiven: old.lapGiven,
      frames: old.frames,
    });
  constrain(next);
  if (!add && k === old.kind) return play(framesAt(list, sel));
  let fresh = [...list];
  fresh.splice(add ? sel + 1 : sel, add ? 0 : 1, next);
  try {
    canAppend(fresh);
  } catch (e) {
    return fail(e);
  }
  push();
  invalidate();
  list = fresh;
  close();
  jump(add ? sel + 1 : sel, true);
}
function tile(kind, index, add = false) {
  return `<button class="template" data-kind="${kind}" ${add ? '' : 'aria-pressed="' + (kind === active().kind) + '"'} title="${e(types[kind][cn ? 3 : 4])}"><img src="${thumbs[kind]}" alt=""><small>${String(index + 1).padStart(2, '0')}</small><span>${title(kind)}</span></button>`;
}
function pickers() {
  if (!$('templates').childElementCount)
    $('templates').innerHTML = keys.map((k, i) => tile(k, i)).join('');
  $$('#templates button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.kind === active().kind));
    b.querySelector('span').textContent = title(b.dataset.kind);
    b.title = types[b.dataset.kind][cn ? 3 : 4];
  });
  const activeTile = $('templates').querySelector('[aria-pressed="true"]');
  if (activeTile) {
    const box = $('templates');
    if (
      activeTile.offsetLeft - box.scrollLeft > box.clientWidth - 64 ||
      activeTile.offsetLeft < box.scrollLeft
    )
      box.scrollLeft = activeTile.offsetLeft - box.offsetLeft - 15;
  }
}
// The event picker is a fixed reference. The timeline instead reflects the
// actual liveries, camera and shot currently in the project.
const thumbsByShot = new Map();
function thumbnail(s) {
  const key = [
    s.kind,
    s.style,
    s.cam,
    s.skins.join('/'),
    s.colors?.join('/'),
    s.neutral?.join('/'),
    s.trace?.group,
    s.trace?.turns,
    s.gain,
    s.deficit,
    s.pitAdv,
    s.stops?.map((row) => row.box).join('/'),
    s.side,
    s.move,
    s.winner,
    s.gap,
    s.reactA,
    s.reactB,
    s.initial,
    s.closing,
    s.frames,
  ].join(':');
  if (thumbsByShot.has(key)) return thumbsByShot.get(key);
  if (!tool || busy) return thumbs[s.kind];
  const view = document.createElement('canvas');
  view.width = 256;
  view.height = 144;
  tool.paint(view.getContext('2d'), s, illustrative(s), { lang, labels: s.kind === 'start' });
  const url = view.toDataURL('image/webp', 0.86);
  if (thumbsByShot.size >= 64) thumbsByShot.delete(thumbsByShot.keys().next().value);
  thumbsByShot.set(key, url);
  return url;
}
function strip() {
  $('strip').innerHTML = list
    .map(
      (s, i) =>
        `<button class="slot" data-i="${i}" aria-current="${i === sel}"><img src="${thumbnail(s)}" alt=""><span>${s.trace ? findingTitle(s, lang) : title(s.kind)}<small>${i + 1} · ${num(s.frames / fps)}s</small></span></button>`
    )
    .join('');
  $('clipCount').textContent =
    list.length + tr(' 镜头', ' shot' + (list.length > 1 ? 's' : '')) + ' · ' + num(len() / fps) + 's';
  for (const [id, on] of [
    ['earlier', sel > 0],
    ['later', sel < list.length - 1],
    ['drop', list.length > 1],
    ['undo', !!history.length],
  ])
    $(id).disabled = !on;
  const el = $('strip').children[sel];
  if (el) $('strip').scrollLeft = Math.max(0, el.offsetLeft - $('strip').offsetLeft - 65);
}
function chapters() {
  const s = active(),
    parts = stages(s, lang);
  $('segments').innerHTML = parts
    .map(
      ([p, v], i) =>
        `<button data-p="${p}" style="flex:${(parts[i + 1]?.[0] ?? 1) - p}">${e(v)}</button>`
    )
    .join('');
}
function refresh() {
  $('seek').max = len() - 1;
  frame = clamp(frame, 0, len() - 1);
  const w = options.tall ? 720 : 1280,
    h = options.tall ? 1280 : 720;
  if (canvas.width !== w) {
    canvas.width = w;
    canvas.height = h;
  }
  $('screen').classList.toggle('tall', options.tall);
  $$('#ratio button').forEach((el) =>
    el.setAttribute('aria-pressed', String((el.dataset.r === 'tall') === options.tall))
  );
  $('runtime').textContent = tool?.world ? 'WebGL 2 · 24 fps' : tr('俯视图模式', 'Plan view');
  $('withCaption').checked = options.caption;
  $('hudToggle').setAttribute('aria-pressed', String(options.hud));
  pickers();
  strip();
  chapters();
  panels();
  playerUI();
  draw();
}
function editLine(s) {
  return `<div class="row"><span class="field">${tr('回放风格', 'Look')}</span><span class="grow"></span><button id="applyStyle" class="quiet" ${list.length < 2 ? 'hidden' : ''}>${tr('应用到全部', 'Apply to all')}</button></div><div class="switches">${[
    ['night', '#111924', tr('夜赛', 'Night')],
    ['day', '#d89b51', tr('日光', 'Day')],
    ['ink', '#e2e1d7', tr('战术板', 'Tactics')],
  ]
    .map(
      ([k, c, n]) =>
        `<button data-theme="${k}" aria-pressed="${s.style === k}"><span class="swatch" style="background:${c}"></span>${n}</button>`
    )
    .join('')}</div>`;
}
function select(label, key, value, items, disabled = false) {
  return `<label class="field">${e(label)}<select data-value="${key}" ${disabled ? 'disabled' : ''}>${optList(items, value)}</select></label>`;
}
function field(label, key, value, min, max, step, unit = '', slider = false, scale = 1) {
  const span = min === max ? 0 : clamp((value - min) / (max - min)) * 100;
  const range = slider
    ? `<input aria-label="${e(label)}" class="knob" data-scale="${scale}" data-value="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" style="--r:${span}%">`
    : '';
  return `<div class="field"><label class="block">${e(label)}<div class="num"><input type="number" inputmode="decimal" min="${min}" max="${max}" step="any" data-scale="${scale}" data-value="${key}" value="${num(value)}"><small>${unit}</small></div></label>${range}</div>`;
}
function crew(s) {
  const lab = isPit(s)
    ? [tr('发起策略', 'Chaser'), tr('原领先车', 'Leader')]
    : s.kind === 'pass'
      ? [tr('超车方', 'Attacker'), tr('被超车方', 'Defender')]
      : [tr('赛车 A', 'Car A'), tr('赛车 B', 'Car B')];
  function item(i) {
    return `<label class="carselect" style="--c:${s.colors?.[i] || cars[s.skins[i]].color}"><span>${lab[i]}${s.customNames ? ' / ' + e(s.names[i]) : ''}</span><select data-skin="${i}">${s.neutral?.[i] ? `<option selected disabled>${tr('自定队色', 'Team colour')}</option>` : ''}${optList(
      Object.keys(cars).map((k) => [k, cars[k].name]),
      s.neutral?.[i] ? '' : s.skins[i]
    )}</select></label>`;
  }
  return `<div class="crew">${item(0)}<button class="iconbtn" id="swap" title="${tr('交换涂装', 'Swap liveries')}">${svg('swap')}</button>${item(1)}</div>`;
}
function panels() {
  const s = active(),
    pit = isPit(s),
    readOnly = ['exchange', 'duel', 'pass'].includes(s.trace?.group),
    l = pit ? types[s.kind][1].toUpperCase() : 'SHOT ' + String(sel + 1).padStart(2, '0'),
    f = (...args) => field(...args);
  const n = (i) => nameOf(s, i, lang);
  let base = '',
    more = '',
    camera = '';
  const codes = s.names
    .map(
      (name, i) =>
        `<label class="field">${tr('车手代号 ', 'Driver code ')}${i ? 'B' : 'A'}<input type="text" data-code="${i}" placeholder="${e(name)}" maxlength="8" autocomplete="off" value="${s.customNames ? e(name) : ''}" spellcheck="false" autocapitalize="characters"></label>`
    )
    .join('');
  if (pit) {
    base =
      f(
        tr('进站前落后', 'Initial deficit'),
        'deficit',
        s.deficit / 1000,
        0,
        10,
        0.05,
        's',
        true,
        1000
      ) +
      f(
        s.lossKnown === false ? tr('总净收益', 'Net gain') : tr('窗口配速收益', 'Pace gain'),
        'gain',
        s.gain / 1000,
        Math.min(Math.floor(s.gain / 1000), -5),
        Math.max(Math.ceil(s.gain / 1000), 10),
        0.05,
        's',
        true,
        1000
      );
    more +=
      f(tr('两次进站相隔', 'Laps apart'), 'stint', s.stint, 1, 6, 1, tr('圈', 'lap')) +
      f(
        tr('停站净优势 ±', 'Pit advantage ±'),
        'pitAdv',
        s.pitAdv / 1000,
        Math.min(Math.floor(s.pitAdv / 1000), -10),
        Math.max(Math.ceil(s.pitAdv / 1000), 10),
        0.05,
        's',
        false,
        1000
      );
  } else if (s.kind === 'finish') {
    base =
      select(tr('谁先冲线', 'First to cross'), 'winner', s.winner, [
        [0, n(0)],
        [1, n(1)],
      ]) + f(tr('两车差距', 'Gap at the line'), 'gap', s.gap / 1000, 0, 5, 0.001, 's', true, 1000);
  } else if (readOnly) {
    base = '';
  } else if (s.kind === 'pass') {
    base =
      select(tr('超车结果', 'Outcome'), 'move', s.move, [
        ['clear', tr('完成超越', 'Pass')],
        ['held', tr('防守成功', 'Defended')],
        ['level', tr('保持并排', 'Side by side')],
        ['attempt', tr('尝试超车', 'Attempt')],
      ]) +
      select(tr('超车方向', 'Passing side'), 'side', s.side, [
        [1, tr('从右侧', 'On the right')],
        [-1, tr('从左侧', 'On the left')],
      ]);
  } else if (s.kind === 'start') {
    base =
      f(tr('A 起步反应', 'Reaction A'), 'reactA', s.reactA, 0, 950, 5, 'ms', true) +
      f(tr('B 起步反应', 'Reaction B'), 'reactB', s.reactB, 0, 950, 5, 'ms', true);
  } else {
    base =
      f(tr('初始间距', 'Starting gap'), 'initial', s.initial, 8, 18, 0.5, 'm', true) +
      f(tr('最后间距', 'Ending gap'), 'closing', s.closing, 6, 8, 0.1, 'm', true);
  }
  if (!pit) {
    const vals = [
      ['auto', tr('自动运镜', 'Auto')],
      ['top', tr('正上方', 'Overhead')],
      ['side', tr('侧向跟拍', 'Trackside')],
      ['follow', tr('车尾追拍', 'Follow')],
      ['front', tr('迎面机位', 'Front')],
    ];
    if (s.kind === 'finish') vals.splice(2, 3, ['line', tr('压线侧拍', 'Side view')]);
    camera = select(
      tr('镜头', 'Camera'),
      'cam',
      s.style === 'ink' || !tool?.world ? 'top' : s.cam,
      vals,
      s.style === 'ink' || !tool?.world
    );
    more += camera;
  }
  const timing =
    (readOnly ? '' : f(tr('第几圈', 'Lap'), 'lap', s.lap, 1, 999, 1)) +
    f(tr('镜头时长', 'Shot length'), 'frames', s.frames / fps, 1, 30, 0.25, 's', false, fps);
  more += timing + (readOnly ? '' : codes);
  const lead =
    s.source === 'scan'
      ? tr('比赛筛选', 'Race scan')
      : s.source === 'script'
        ? tr('来自解说', 'From script')
        : tr('编辑镜头', 'Edit shot');
  const warning = readOnly
    ? findingLine(s, lang)
    : s.unmatched
      ? tr(
          '没有识别到动作，暂放追车镜头。可点上方缩略图更换。',
          'No action matched. Choose a shot above to replace this placeholder.'
        )
      : s.kind === 'pass' && s.source === 'script' && !s.sideGiven
        ? tr('超车方向使用示意值，可在下方调整。', 'Check the illustrative passing side below.')
        : s.numberSource === 'illustrative' && s.source === 'script'
          ? tr(
              '没有识别出完整数值，以下是可修改的示例参数。',
              'Some values are examples. Check these settings.'
            )
          : s.source === 'scan' && pit
            ? tr('按进站先后推断，未核实换位原因。', 'Inferred from stop order. Cause unverified.')
            : types[s.kind][cn ? 3 : 4];
  const phase = active().kind;
  let panel = `<div class="subhead"><h2>${s.trace ? findingTitle(s, lang) : title(phase)}</h2><span class="eyebrow">${l}</span></div>
 <div class="desc">${e(warning)}</div><button id="scriptQuote" type="button" title="${tr('编辑这句解说', 'Edit this line')}" ${s.caption ? '' : 'hidden'}><span>${e(s.caption)}</span>${svg('write')}</button>${crew(s)}
 <div class="rule"></div>${base ? `<div class="fields">${base}</div>` : ''}
 <div class="result" id="result"></div>${pit ? pitPanel(s, lang) : ''}<div id="captionWarning" class="warning tiny" ${s.captionDirty ? '' : 'hidden'}>${tr('保留了原解说。请检查字幕，或在下方按新数据重写。', 'Script kept. Review your words or update the caption below.')}</div>
 ${more ? `<details class="detailsimple" id="advanced"><summary>${tr('更多参数', 'More settings')}</summary><div class="fields">${more}</div>${pit ? `<p class="small" style="margin-top:10px">${tr('正值表示发起策略的一方进站损失更少。若只有净变化，保持为 0。', 'Positive means the chaser lost less in the pits. Leave at zero for net changes.')}</p>` : ''}</details>` : '<div class="rule"></div>'}
 ${editLine(s)}
 <label class="toggle" style="margin-top:10px"><input type="checkbox" id="withLabels" ${options.labels ? 'checked' : ''}>${tr('显示数据与车手标注', 'Show labels and timing')}</label>
 <label class="toggle roofToggle"><input type="checkbox" id="withHud" ${options.hud ? 'checked' : ''}>${tr('车顶数据 · 速度与挡位', 'Car HUD · speed and gear')}</label>
 <p class="hudHint">${s.archive && !s.telemetry && liveShots.has(s) ? tr('开启时按需从 OpenF1 读取本场所选镜头的速度与挡位。', 'Enabling the HUD loads the selected windows from OpenF1.') : s.archive && s.telemetry ? tr('OpenF1 计时重建 · 路线示意。实测取最近 0.45 秒内的样本，缺测显示 —。', 'OpenF1 timing reconstruction. Paths are illustrative. Nearest sample within 0.45s or —.') : !s.imported && ['sample', 'scan'].includes(s.source) ? tr('模拟赛的速度和挡位仅作示意。', 'Example speeds and gears are simulated.') : tr('没有车载记录时只显示代号和缺测标记。', 'No car samples. The HUD shows a driver code and dashes.')}</p>`;
  const open = $('advanced')?.open;
  $('params').innerHTML = panel;
  if (open && $('advanced')) $('advanced').open = true;
  $('caption').value = copy(s);
  $('voiceLoaded').hidden = !voice;
  $('fitVoice').hidden = !voice;
  $('voiceChoice').hidden = !!voice;
  $('voiceinfo').textContent = voice
    ? voiceName.slice(0, 24) + ' · ' + num(voice.length / hz) + 's'
    : '';
  $('voiceHint').textContent = voice
    ? tr(
        '按比例调整镜头时长可对齐配音首尾。单个镜头限 1–30 秒。',
        'Fit adjusts shot lengths proportionally to the voiceover, from 1 to 30 seconds per shot.'
      )
    : tr('仅在本机混音，支持浏览器可解码的音频。', 'Mixes a local audio file in your browser.');
  outcome();
}
function outcome() {
  const s = active(),
    a = nameOf(s, 0, lang),
    b = nameOf(s, 1, lang),
    r = strategic(s);
  let left, right, color;
  const found = findingOutcome(s, lang);
  if (found) {
    left = found.title;
    right = found.value;
    color = found.leader == null ? '#fff' : pal(found.leader).color;
  } else if (isPit(s)) {
    left = !r.after
      ? tr('双方停完后并列', 'Level after both stops')
      : r.after > 0
        ? a + tr('出站后领先', ' ahead after both stops')
        : a + tr('仍然落后', ' still behind');
    right = sec(r.after) + ' s';
    color = r.after > 0 ? pal(0).color : r.after < 0 ? pal(1).color : '#fff';
  } else if (s.kind === 'finish') {
    left = !s.gap ? tr('同时过线', 'Dead heat') : (s.winner ? b : a) + tr('先冲线', ' ahead');
    right = s.gap + ' ms';
    color = pal(s.winner).color;
  } else if (s.kind === 'start') {
    left =
      s.reactA === s.reactB
        ? tr('同时起步', 'Simultaneous')
        : (s.reactA < s.reactB ? a : b) + tr('反应更快', ' reacts first');
    right = Math.abs(s.reactA - s.reactB) + ' ms';
    color = pal(+(s.reactA > s.reactB)).color;
  } else if (s.kind === 'pass') {
    left =
      s.move === 'held'
        ? b + tr('守住位置', ' holds on')
        : s.move === 'attempt'
          ? a + tr('尝试超车', ' tries to pass')
          : s.move === 'level'
            ? tr('两车并排', 'Side by side')
            : a + tr('超过', ' passes ') + b;
    right = s.source === 'script' && !s.lapGiven ? '' : 'L' + s.lap;
    color = pal(s.move === 'held' ? 1 : 0).color;
  } else {
    left = tr('示意车距缩短', 'Gap closed');
    right = num(s.initial - s.closing) + ' m';
    color = pal(0).color;
  }
  $('result').innerHTML = `<span>${e(left)}</span><em>${e(right)}</em>`;
  $('result').style.setProperty('--result', color);
}
function manual(s) {
  if (s.source === 'scan') {
    s.source = 'edit';
    s.confirmed = false;
    delete s.trace;
    delete s.archive;
    delete s.telemetry;
    delete s.observed;
    delete s.rawFirst;
    if (s.stops) s.stops = s.stops.map((r) => ({ ...r, source: 'manual' }));
  }
  if (s.kind === 'finish' || isPit(s)) s.numberSource = 'manual';
  if (s.caption) {
    s.captionDirty = true;
    if ($('captionWarning')) $('captionWarning').hidden = false;
  }
}
function liveField(el, done) {
  const s = active(),
    key = el.dataset.value,
    isNum = el.type === 'number',
    scale = Number(el.dataset.scale || 1);
  if (!key) return;
  let v = el.value;
  if (el.tagName === 'INPUT') {
    if (!done && isNum && (v === '' || Number(v) > +el.max || Number(v) < +el.min)) return;
    const resolution = ['initial', 'closing'].includes(key) ? 10 : 1;
    v =
      v === ''
        ? s[key]
        : Math.round(scale * resolution * clamp(Number(v), +el.min, +el.max)) / resolution;
  } else if (!['cam', 'move'].includes(key)) v = +v;
  if (!mutating && s[key] !== v) {
    push();
    mutating = true;
  }
  if (s[key] !== v) {
    pause();
    const local = frame - framesAt(list, sel),
      prev = structuredClone(s);
    s[key] = v;
    if (key === 'pitAdv' && s.stops) {
      rebuildParams = true;
      const split = clockSplit(prev);
      if (split.rest != null) {
        s.gain = split.rest;
        s.lossKnown = true;
      }
      delete s.stops;
    }
    if (key === 'lap') s.lapGiven = true;
    if (key === 'side') s.sideGiven = true;
    if (
      [
        'deficit',
        'gain',
        'gap',
        'winner',
        'stint',
        'pitAdv',
        'reactA',
        'reactB',
        'lap',
        'side',
        'move',
        'initial',
        'closing',
      ].includes(key)
    )
      manual(s);
    if (prev.trace && !s.trace) rebuildParams = true;
    constrain(s);
    if (len() > 180 * fps) {
      Object.assign(s, prev);
      inform(tr('总片长上限 180 秒。', 'Sequence limit is 180 seconds.'));
    }
    frame = framesAt(list, sel) + clamp(local, 0, s.frames - 1);
    if (isPit(s) && ['gain', 'deficit', 'pitAdv'].includes(key))
      frame = framesAt(list, sel) + Math.round(s.frames * 0.957);
    if (s.kind === 'finish' && ['gap', 'winner'].includes(key))
      frame = framesAt(list, sel) + Math.round((s.frames - 1) * 0.88);
    invalidate();
    outcome();
    if (done || el.type !== 'range') strip();
    chapters();
    $('seek').max = len() - 1;
    $('caption').value = copy(s);
    draw();
  }
  for (const child of $$('#params input[data-value]')) {
    if (child === el && isNum && !done) continue;
    const current = s[child.dataset.value] / Number(child.dataset.scale || 1);
    child.value = num(current);
    if (child.type === 'range')
      child.style.setProperty(
        '--r',
        100 * clamp((current - child.min) / (child.max - child.min)) + '%'
      );
  }
  if (done) {
    if (el.type === 'range') strip();
    mutating = false;
    if (rebuildParams) {
      rebuildParams = false;
      panels();
    }
    if (el.tagName === 'SELECT' || key === 'side' || key === 'cam') play(framesAt(list, sel));
  }
}
function editCode(el) {
  const i = +el.dataset.code,
    s = active(),
    key = el.value.trim().toUpperCase();
  const next = key || cars[s.skins[i]].code;
  if (!/^[A-Z][A-Z0-9]{1,7}$/.test(next) || next === s.names[1 - i]) {
    el.value = s.customNames ? s.names[i] : '';
    return inform(
      tr(
        '代号需不同，用 2–8 位英文字母或数字，以字母开头。',
        'Use distinct codes of 2–8 letters and digits, starting with a letter.'
      )
    );
  }
  pause();
  push();
  s.names[i] = next;
  s.customNames = !!key || s.names[1 - i] !== cars[s.skins[1 - i]].code;
  if (s.source === 'scan') manual(s);
  if (s.caption) s.captionDirty = true;
  refresh();
}
function swapSkin(i, next) {
  let s = active(),
    other = 1 - i;
  push();
  pause();
  if (s.skins[other] === next) s.skins[other] = s.skins[i];
  s.skins[i] = next;
  delete s.colors;
  delete s.neutral;
  if (!s.customNames) {
    s.names = s.skins.map((k) => cars[k].code);
    if (s.caption) manual(s);
  }
  refresh();
}
async function openVoice(file) {
  if (file.size > 40e6) throw Error('40 MB maximum');
  const audio = await decodeNarration(await file.arrayBuffer());
  pause();
  push();
  voice = audio;
  voiceName = file.name;
  monitor = true;
  invalidate();
  refresh();
}
async function restoreFile(file) {
  const raw = await textFile(file);
  if (JSON.parse(raw)?.format === 'gapframe-race-v1') return loadRaces([file]);
  const state = readProject(raw);
  setShots(state.list);
  pause();
  cn = state.lang === 'zh';
  Object.assign(options, state.options);
  translate();
  jump(0);
  inform(tr('工程已恢复。如需配音，请重新导入。', 'Project restored. Relink any narration.'));
}
function setHud(on) {
  const context = on && liveShots.get(active());
  const pending = context
    ? list.filter((s) => s.archive && !s.telemetry && liveShots.get(s) === context)
    : [];
  if (pending.length) {
    const shots = pending.map(copyShot);
    $('withHud').checked = options.hud;
    return loadHud({
      tr,
      modal,
      shots,
      context,
      back: close,
      ready: (missing) => {
        push();
        for (const [index, src] of pending.entries())
          if (shots[index].telemetry) src.telemetry = shots[index].telemetry;
        options.hud = true;
        close();
        refresh();
        if (missing)
          inform(
            tr(
              '部分窗口缺少车载数据，已保留计时动画。',
              'Some windows have no samples. Timing animation is preserved.'
            )
          );
      },
    });
  }
  push();
  options.hud = on;
  $('hudToggle').setAttribute('aria-pressed', String(on));
  $('withHud').checked = on;
  draw();
}
function bind() {
  document.addEventListener('paste', (ev) => {
    if (busy || pop.open || ev.target.closest('input,textarea,select,[contenteditable]')) return;
    const line = ev.clipboardData?.getData('text/plain');
    if (!line?.trim()) return;
    ev.preventDefault();
    if (line.length > 30000)
      return fail(tr('解说过长，请按段落粘贴。', 'Paste a shorter section of your script.'));
    loadedScript = line;
    scriptDialog();
  });
  document.addEventListener('dragover', (ev) => {
    if (!ev.dataTransfer?.types.includes('Files')) return;
    ev.preventDefault();
    if (!busy && !pop.open) document.body.classList.add('fileover');
  });
  document.addEventListener('dragleave', (ev) => {
    if (!ev.relatedTarget) document.body.classList.remove('fileover');
  });
  document.addEventListener('drop', async (ev) => {
    document.body.classList.remove('fileover');
    if (!ev.dataTransfer?.types.includes('Files')) return;
    ev.preventDefault();
    if (busy || pop.open) return;
    try {
      const files = [...ev.dataTransfer.files],
        f = files[0];
      if (!f) return;
      if (files.every((file) => /\.(?:csv|race\.json)$/i.test(file.name)))
        return await loadRaces(files);
      if (files.length !== 1)
        throw Error(tr('请一次拖入一份文件，或多份比赛 CSV。', 'Drop one file or several race CSVs.'));
      if (f.type.startsWith('video/') || /\.(mp4|m4v|mov|webm|mkv)$/i.test(f.name))
        return videoDialog(undefined, f);
      if (/\.(srt|txt)$/i.test(f.name)) {
        const input = await textFile(f);
        if (!input.trim() || input.length > 30000)
          throw Error(tr('请检查解说长度。', 'Check your script length.'));
        loadedScript = input;
        scriptDialog();
      } else if (/\.json$/i.test(f.name)) await restoreFile(f);
      else if (f.type.startsWith('audio/') || /\.(wav|mp3|m4a|aac|ogg)$/i.test(f.name)) {
        await openVoice(f);
        $('words').open = true;
        inform(tr('已载入配音。', 'Voice track loaded.'));
      } else
        throw Error(
          tr('支持 TXT、SRT、CSV、工程 JSON 和配音。', 'Use TXT, SRT, CSV, project JSON or audio.')
        );
    } catch (err) {
      fail(err);
    }
  });
  $('params').addEventListener('focusin', (ev) => {
    if (ev.target.matches('input,select')) pause();
  });
  $('templates').onclick = (ev) => {
    const btn = ev.target.closest('button[data-kind]');
    if (btn && tool) replace(btn.dataset.kind);
  };
  $('segments').onclick = (ev) => {
    let p = ev.target.dataset.p;
    if (p !== undefined) gotoFrame(framesAt(list, sel) + Math.ceil(p * (active().frames - 1)));
  };
  $('seek').oninput = (ev) => gotoFrame(Number(ev.target.value));
  $('play').onclick = toggle;
  $('film').onclick = toggle;
  $('all').onclick = () => play(0);
  $('rewind').onclick = () => play(framesAt(list, sel));
  $('strip').onclick = (ev) => {
    let b = ev.target.closest('[data-i]');
    if (b) jump(+b.dataset.i);
  };
  $('monitor').onclick = () => {
    monitor = !monitor;
    if (monitor && !options.sound && !voice) {
      options.sound = true;
      invalidate();
    }
    playerUI();
    if (!monitor) stopAudio();
    else if (!playing) play(frame);
    else startAudio();
  };
  $('zoom').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await $('stage').requestFullscreen();
    } catch {
      inform(tr('当前环境不支持全屏。', 'Fullscreen unavailable.'));
    }
  };
  $('ratio').onclick = (ev) => {
    let b = ev.target.closest('button');
    if (!b) return;
    pause();
    push();
    options.tall = b.dataset.r === 'tall';
    refresh();
  };
  $('lang').onclick = () => {
    pause();
    cn = !cn;
    translate();
    refresh();
  };
  $('freeze').onclick = async () => {
    try {
      pause();
      let s = active(),
        q = locate(list, frame).p;
      const img = await still(tool, s, q, currentOptions());
      save(img, 'Gapframe-' + s.kind + '-' + frame + '.png');
      inform(tr('已生成全高清图片。', 'Full HD still generated.'));
    } catch (err) {
      fail(err);
    }
  };
  $('params').oninput = (ev) => {
    if (ev.target.tagName === 'INPUT' && ev.target.dataset.value) liveField(ev.target, false);
  };
  $('params').onchange = (ev) => {
    const b = ev.target;
    if (b.dataset.code !== undefined) return editCode(b);
    if (b.dataset.skin !== undefined) return swapSkin(+b.dataset.skin, b.value);
    if (b.id === 'withHud') return setHud(b.checked);
    if (b.id === 'withLabels') {
      push();
      options.labels = b.checked;
      draw();
      return;
    }
    if (b.dataset.value) liveField(b, true);
  };
  $('params').onclick = (ev) => {
    const el = ev.target.closest('button');
    if (!el) return;
    if (el.id === 'editClocks') {
      const initial = active();
      editClocks(initial, lang, modal, (updated) => {
        pause();
        push();
        if (updated.caption) updated.captionDirty = true;
        list[sel] = updated;
        close();
        invalidate();
        frame = framesAt(list, sel) + Math.round((updated.frames - 1) * 0.96);
        refresh();
      });
      return;
    }
    if (el.id === 'showWin' || el.id === 'showLoss') {
      const shot = pairedExample(el.id === 'showWin');
      pause();
      push();
      shot.style = active().style;
      shot.frames = active().frames;
      list[sel] = shot;
      invalidate();
      jump(sel, true);
      return;
    }
    if (el.id === 'scriptQuote') {
      $('words').open = true;
      $('caption').focus();
      return;
    }
    if (el.id === 'swap') return swapSkin(0, active().skins[1]);
    if (el.id === 'applyStyle') {
      push();
      list.forEach((x) => (x.style = active().style));
      strip();
      inform(tr('全片已使用同一风格。', 'Look applied to the entire sequence.'));
      return;
    }
    if (el.dataset.theme) {
      pause();
      push();
      active().style = el.dataset.theme;
      refresh();
    }
  };
  $('words').addEventListener('toggle', () => {
    if ($('words').open) pause();
  });
  $('withCaption').onchange = (ev) => {
    push();
    options.caption = ev.target.checked;
    draw();
  };
  const quote = () => {
    $('scriptQuote').hidden = !active().caption;
    $('scriptQuote').querySelector('span').textContent = active().caption;
  };
  $('caption').onfocus = () => {
    pause();
    push();
  };
  $('caption').oninput = (ev) => {
    active().captionDirty = false;
    $('captionWarning').hidden = true;
    active().caption = ev.target.value
      .trim()
      .replace(/-->/g, '→')
      .replace(/\s*\n+\s*/g, ' ');
    quote();
    draw();
  };
  $('regenerate').onclick = () => {
    pause();
    push();
    active().captionDirty = false;
    $('captionWarning').hidden = true;
    active().caption = '';
    $('caption').value = copy(active());
    quote();
    draw();
  };
  $('copytxt').onclick = async () => {
    try {
      await navigator.clipboard.writeText(copy(active()));
      inform(tr('已复制解说词。', 'Script copied.'));
    } catch (e) {
      $('caption').select();
      inform(tr('请按 ⌘C 或 Ctrl+C 复制。', 'Press ⌘C or Ctrl+C.'));
    }
  };
  $('voiceChoice').onclick = () => choose('audio/*', openVoice);
  $('fitVoice').onclick = () => {
    if (!voice) return;
    try {
      const next = retime(list, Math.ceil((voice.length * fps) / hz));
      pause();
      push();
      list = next;
      invalidate();
      jump(0);
      inform(tr('镜头总时长已与配音对齐。', 'Sequence duration matched to the narration.'));
    } catch (err) {
      fail(err);
    }
  };
  $('cutVoice').onclick = () => {
    pause();
    push();
    voice = null;
    voiceName = '';
    invalidate();
    refresh();
  };
  $('undo').onclick = undo;
  $('add').onclick = () => {
    modal(
      tr('插入一个镜头', 'Insert a shot'),
      '<div class="thumbgrid">' + keys.map((k, j) => tile(k, j, true)).join('') + '</div>'
    );
    $$('#body [data-kind]').forEach((b) => (b.onclick = () => replace(b.dataset.kind, true)));
  };
  $('clone').onclick = () => {
    try {
      let next = list.map(copyShot);
      next.splice(sel + 1, 0, copyShot(active()));
      canAppend(next);
      pause();
      push();
      list = next;
      invalidate();
      jump(sel + 1);
    } catch (e) {
      fail(e);
    }
  };
  $('drop').onclick = () => {
    if (list.length < 2) return;
    pause();
    push();
    list.splice(sel, 1);
    invalidate();
    jump(Math.min(sel, list.length - 1));
  };
  function move(d) {
    if (sel + d < 0 || sel + d >= list.length) return;
    pause();
    push();
    [list[sel + d], list[sel]] = [list[sel], list[sel + d]];
    invalidate();
    jump(sel + d);
  }
  $('earlier').onclick = () => move(-1);
  $('later').onclick = () => move(1);
  $('close').onclick = close;
  $('script').onclick = scriptDialog;
  $('scout').onclick = () => (fieldState ? fieldDialog(fieldState) : scanDialog(customCSV));
  $('realRace').onclick = realDialog;
  $('cutOpen').onclick = () => videoDialog();
  $('hudToggle').onclick = () => setHud(!options.hud);
  $('export').onclick = exportDialog;
  $('about').onclick = about;
  $('project').onclick = projectDialog;
  pop.addEventListener('cancel', (ev) => {
    if (busy) ev.preventDefault();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  document.addEventListener('keydown', (ev) => {
    if (busy || pop.open || ev.altKey || ev.target.closest('input,textarea,select,summary')) return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
      ev.preventDefault();
      undo();
      return;
    }
    if (ev.code === 'Space' && !ev.target.closest('button')) {
      ev.preventDefault();
      toggle();
    }
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
      ev.preventDefault();
      gotoFrame(frame + (ev.key === 'ArrowLeft' ? -1 : 1) * (ev.shiftKey ? fps : 1));
    }
  });
}
function choose(accept, load, multiple = false) {
  pause();
  let target = $('file');
  target.value = '';
  target.accept = accept;
  target.multiple = multiple;
  target.onchange = async () => {
    if (target.files?.[0])
      try {
        await load(multiple ? [...target.files] : target.files[0]);
      } catch (err) {
        fail(err);
      }
  };
  target.click();
}
async function textFile(file) {
  if (file.size > 2000000) throw Error('2 MB maximum');
  return (await file.text()).replace(/^\uFEFF/, '');
}
function scriptDialog() {
  const useClockExample = url.searchParams.get('input') === 'clocks' && !loadedScript;
  const sample = tr(
    '第 52 圈，最后一个弯，红车紧咬银车。\n红车从右侧抽头，两车并排，红车完成超越。\n看车头，红车率先冲线，优势只有 38 毫秒。',
    'On lap 52, Red follows Silver through the last corner.\nRed passes Silver on the right.\nRed wins by 0.038s at the line.'
  );
  const two = tr(
    '第 19 圈，红车落后银车 1.2 秒，尝试 Undercut，追回 1.8 秒。',
    'On lap 19, Red attempts an undercut from a deficit of 1.2s and gains 1.8s.'
  );
  modal(
    tr('把解说变成分镜', 'Turn a script into shots'),
    `<p>${tr('每行写一个动作，或直接粘贴一段解说。按动作词、车色和秒差匹配镜头，导出前可以逐个修改。', 'Enter an action per line or paste a paragraph. Keywords, car colours and explicit gaps select editable shots.')}</p>
 <div class="sampleLine"><button id="example">${tr('最后一圈', 'Last lap')}</button><button id="early">Undercut</button><button id="clockExample">${tr('换胎与过站', 'Pit clocks')}</button><button id="importScript">${tr('选择 TXT 或 SRT', 'Load TXT or SRT')}</button></div>
 <textarea id="raw" rows="5" aria-label="${tr('解说稿', 'Script')}" placeholder="${e(sample)}" maxlength="30000"></textarea><div class="hints" id="suggest"></div>
 <p class="tiny">${tr('规则匹配，未理解的句子用追车镜头占位。未说明的参数保留示例值。SRT 可留空档，字幕不能重叠，每镜含空档 1–30 秒。', 'Rule-based matching. Unrecognised text uses a chase shot. Check suggested parameters. SRT can have pauses. Use non-overlapping cues, 1–30 seconds per shot including pauses.')}</p>
 <div class="bodyactions"><button class="alt" id="append">${tr('接到片尾', 'Append')}</button><button class="primary" id="generate">${tr('生成新分镜', 'Create sequence')}</button></div>`
  );
  let shots = [];
  const parse = () => {
    const str = $('raw').value;
    loadedScript = str;
    try {
      shots = str.includes('-->') ? parseSrt(str) : parseScript(str);
      $('suggest').innerHTML = shots
        .map(
          (s, i) =>
            `<span>${i + 1} · ${title(s.kind)} ${s.kind === 'finish' ? sec(s.gap) + 's' : isPit(s) ? ' ' + sec(s.deficit) + ' / ' + sec(s.gain) + 's' + (s.stops ? ' · ' + tr('含进站计时', 'Pit clocks') : '') : ''}${s.unmatched ? tr(' (待选镜头)', ' (placeholder)') : s.kind === 'pass' && s.move === 'held' ? tr(' (防守成功)', ' (defended)') : s.move === 'attempt' ? tr(' (尝试)', ' (attempt)') : s.move === 'level' ? tr(' (保持并排)', ' (level)') : s.numberSource === 'illustrative' && (s.kind === 'finish' || isPit(s)) ? tr(' (示例值)', ' (example)') : ''}</span>`
        )
        .join('');
    } catch (err) {
      shots = [];
      $('suggest').textContent = err.message;
    }
    $('generate').disabled = $('append').disabled = shots.length === 0;
  };
  $('raw').value = loadedScript || sample;
  $('raw').oninput = parse;
  parse();
  $('example').onclick = () => {
    $('raw').value = sample;
    parse();
  };
  $('early').onclick = () => {
    $('raw').value = two;
    parse();
  };
  $('clockExample').onclick = () => {
    $('raw').value = tr(
      '红车落后1.2秒，提前一圈进站，红车换胎3.30秒，过站25.300秒，银车换胎2.30秒，过站24.300秒，红车在赛道上追回1.8秒。',
      'Red trails by 1.2s and pits first, Red stationary 3.30s, lane total 25.300s, Silver stationary 2.30s, lane total 24.300s, Red gains 1.8s on track.'
    );
    parse();
  };
  if (useClockExample) $('clockExample').click();
  $('importScript').onclick = () =>
    choose('.txt,.srt', async (f) => {
      $('raw').value = await textFile(f);
      parse();
    });
  $('generate').onclick = () => setShots(shots);
  $('append').onclick = () => setShots(shots, true);
}
function realDialog() {
  openArchive({
    tr,
    modal,
    local: () => choose('.race.json,.json,.csv', (files) => loadRaces(files, true), true),
    sample: () => fieldDialog(),
    resume: fieldState ? () => fieldDialog(fieldState) : null,
    video: () => videoDialog(),
    ready: (context, raw) => {
      raceLibrary = [];
      fieldDialog({ raw, context, local: true, complete: true });
    },
  });
}

function fieldDialog(spec = {}) {
  const raw = spec.raw || makeStintRace();
  const local = !!spec.local;
  const session = parseField(raw);
  const other = local && raceLibrary.length > 1;
  if (!local) raceLibrary = [];
  const previous = () => {
    if (fieldState) fieldDialog(fieldState);
  };
  const queue = () => {
    if (!raceLibrary.length)
      raceLibrary = [
        {
          csv: raw,
          complete: !!spec.complete,
          imported: local,
          session: session.race,
          count: detectField(session).length,
        },
      ];
    launchBatch({ seconds: 30 }, previous);
  };
  const help = () => {
    modal(
      tr('导入整场比赛', 'Import a race'),
      `
    <h3>${tr('下载并试改模板', 'Start with a timing file')}</h3>
    <p>${tr('可直接导入 .race.json 比赛包，或使用基础扫描里的单场 CSV 模板。保留计时字段，不需要手动填哪一圈是超车。', 'Load a .race.json package or the simple timing CSV in Classic scan. Exchange detection reads the timing evidence automatically.')}</p>
    <p>${tr('比赛包记录进站圈、静止时间、过站总时间和换位信号。CSV 将进站填在首次计入停站的过线圈，两种口径分别计算。', 'Packages record pit entry, stationary time, total lane time and exchanges. In CSV, mark the first crossing already including service.')}</p>
    <p>${tr('本机导入不上传任何文件。历史数据可用仓库里的转换脚本准备。', 'Your files stay in this tab. Use the repository converter to prepare historical sessions.')}</p>
    <div class="bodyactions"><button id="fieldHelpBack">${tr('返回', 'Back')}</button><a rel="noopener" target="_blank" href="https://github.com/yuanzhewang1123-git/gapframe/blob/main/director/IMPORT.md">${tr('查看导入说明 ↗', 'Import guide ↗')}</a></div>`
    );
    $('fieldHelpBack').onclick = previous;
  };
  openField({
    ...spec,
    raw,
    local,
    lang,
    modal,
    painter: tool,
    reopen: previous,
    browse: realDialog,
    video: () => videoDialog(fieldState),
    hud: options.hud,
    choose,
    load: (files) => loadRaces(files, true),
    setShots: (shots, append = false, hud = options.hud) => {
      try {
        canAppend(append ? [...list, ...shots] : shots);
      } catch (err) {
        return fail(err);
      }
      const ready = (missing) => {
        if (spec.context) for (const shot of shots) liveShots.set(shot, spec.context);
        setShots(shots, append, hud);
        if (missing)
          inform(
            tr(
              '部分车载数据缺失，缺测时显示 —。可正常导出。',
              'Some samples are missing. Dashes mark gaps. Export is available.'
            )
          );
      };
      if (!spec.context || !hud) return ready(false);
      loadHud({ tr, modal, shots, context: spec.context, ready, back: previous });
    },
    remember: (value) => {
      fieldState = value;
    },
    back: () => scanDialog(null),
    queue,
    site: () => fieldDialog(),
    help,
  });
  if (other) {
    const label = document.createElement('select');
    label.setAttribute('aria-label', tr('切换场次', 'Switch race'));
    label.innerHTML = optList(
      raceLibrary.map((r, i) => [i, r.session]),
      raceLibrary.findIndex((r) => r.csv === raw)
    );
    label.onchange = () => fieldDialog({ local: true, raw: raceLibrary[+label.value].csv });
    document.querySelector('#fieldDesk .fieldSelectors').prepend(label);
  }
}
function summary(s) {
  const a = s.names[0],
    b = s.names[1];
  if (isPit(s)) {
    const f = strategic(s);
    return tr(
      '先停 ' +
        s.names[f.first] +
        '，后停 ' +
        s.names[f.second] +
        '。' +
        a +
        ' 从落后 ' +
        sec(s.deficit) +
        's 到领先 ' +
        sec(f.after) +
        's。进站顺序推断，需结合录像核实。',
      s.names[f.first] +
        ' stopped first, then ' +
        s.names[f.second] +
        '. ' +
        a +
        ' went from ' +
        sec(s.deficit) +
        's behind to ' +
        sec(f.after) +
        's ahead. Inferred pattern, check footage.'
    );
  }
  if (s.kind === 'finish')
    return a + ' / ' + b + ' · ' + tr('最后一圈过线差 ', 'Final crossing margin ') + sec(s.gap) + ' s';
  return (
    a +
    ' / ' +
    b +
    ' · ' +
    tr(
      '由落后 ' + sec(s.deficit) + 's 到领先 ' + sec(s.observed) + 's。',
      'From ' + sec(s.deficit) + 's down to ' + sec(s.observed) + 's up. '
    ) +
    (s.confirmed
      ? tr('有超车记录。', 'Pass recorded.')
      : tr('只有过线顺序，无法确认超车。', 'Order changed, no confirmed pass.'))
  );
}
async function loadRaces(files, advanced = false) {
  if (files.length > 24 || files.reduce((n, f) => f.size + n, 0) > 20e6)
    throw Error(tr('可一次导入 24 场，合计不超过 20 MB。', 'Use up to 24 races and 20 MB at once.'));
  const loaded = [];
  for (const [i, f] of files.entries()) {
    try {
      const csv = await textFile(f),
        pack = csv.trimStart().startsWith('{');
      const field = pack || advanced ? parseField(csv) : null,
        data = field?.rows || readRace(csv);
      const matches = (field ? detectField(field) : scanRace(data, { complete: false })).filter(
        (x) => x.kind !== 'review'
      ).length;
      loaded.push({ csv, complete: false, session: i + 1 + ' · ' + data[0].race, count: matches });
    } catch (err) {
      throw Error(
        tr('第 ' + (i + 1) + ' 个文件无法载入。', 'File ' + (i + 1) + ' failed. ') + err.message
      );
    }
  }
  if (!loaded.length) return;
  raceLibrary = loaded;
  if (advanced || raceLibrary[0].csv.trimStart().startsWith('{'))
    fieldDialog({ raw: raceLibrary[0].csv, local: true });
  else scanDialog(raceLibrary[0].csv);
}
function launchBatch(settings = {}, back = () => scanDialog(customCSV)) {
  const library = raceLibrary.length
    ? raceLibrary
    : [
        { csv: sampleCSV, complete: true, imported: false },
        { csv: makeRidge(), complete: true, imported: false },
      ];
  openBatch({
    library,
    settings,
    options,
    lang,
    painter: tool,
    modal,
    inform,
    back,
    busy: (value) => {
      busy = value;
      $('close').disabled = value;
      if (!value) draw();
    },
  });
}
function scanDialog(custom = null, previous = null) {
  if (custom?.trimStart().startsWith('{')) return fieldDialog({ raw: custom, local: true });
  const resume =
    fieldState?.local && raceLibrary.some((r) => r.csv === fieldState.raw) ? fieldState : null;
  fieldState = null;
  let data, candidates;
  const entry = custom ? raceLibrary.find((r) => r.csv === custom) : null;
  const complete = !custom || !!entry?.complete;
  try {
    data = readRace(custom || sampleCSV);
    candidates = scanRace(data, { complete }).map((r) => demoStopClocks({ ...r, imported: !!custom }));
    if (custom) customCSV = custom;
    else customCSV = null;
  } catch (err) {
    return fail(err);
  }
  let safe = candidates.filter((r) => r.kind !== 'review');
  if (entry) entry.count = safe.length;
  const settings = previous || { seconds: 180, driver: '', onlyConfirmed: false };
  const entrants = [...new Set(data.map((r) => r.car))].sort();
  let selected = new Set(
    previous?.selected || shortlist(candidates, settings).map((s) => candidates.indexOf(s))
  );
  let reel = [];
  const desc = tr(
    '选择一场或多场计时 CSV，每场一个文件。自动查找超车、进站换位和接近冲线，按圈数生成一条片。',
    'Choose local timing CSVs, one file per race. Find passes, pit-window swaps and a close finish in race order.'
  );
  let n = new Set(data.map((r) => r.car)).size,
    m = new Set(data.map((r) => r.lap)).size;
  const focus = () =>
    candidates.filter(
      (s) =>
        (!settings.driver || s.names.includes(settings.driver)) &&
        (!settings.onlyConfirmed || s.confirmed)
    );
  let limit = 60;
  modal(
    tr('扫描整场比赛', 'Scan a race'),
    `<div class="pitLabHead">${resume ? `<button id="resumeField">${tr('返回已导入的比赛', 'Resume imported race')}</button>` : ''}<button id="study">${tr('进站攻防与缠斗识别 ↗', 'Pit windows & battles ↗')}</button><span>${tr('支持比赛 JSON 和计时 CSV', 'Race JSON or timing CSV')}</span></div><p>${desc}</p>
 <div class="sampleLine"><button id="loadCSV">${svg('folder')}${tr('导入比赛', 'Import race')}</button><button id="csvDemo">${tr('载入模拟赛', 'Use a sample')}</button><button id="getCSV">${tr('下载模板', 'Download template')}</button><button id="openBatch">${raceLibrary.length ? tr('批量成片', 'Batch export') : tr('试剪两场', 'Try two races')}</button></div>
 ${raceLibrary.length > 1 ? select(tr('切换场次 · 场次编号 / 候选数', 'Race · session / shots'), 'chooseRace', custom ? raceLibrary.findIndex((r) => r.csv === custom) : -1, [[-1, tr('海湾夜赛 · 模拟', 'Fictional sample')], ...raceLibrary.map((row, i) => [i, row.session + '  /  ' + row.count])]) : ''}
 <p class="tiny">${custom ? tr('本机导入', 'Local file') : tr('海湾夜赛 · 模拟', 'Bay Circuit · Fictional')} · ${m} ${tr('圈', 'laps')} · ${n} ${tr('台车', 'cars')} · ${data.length} ${tr('行', 'rows')} · ${safe.length} ${tr('个候选镜头', 'candidate shots')}</p>
 ${entry ? `<label class="toggle fullRace"><input id="completeRace" type="checkbox" ${complete ? 'checked' : ''}>${tr('数据含比赛终点，检查末圈冲线差距', 'Includes the finish. Check the final crossing gap.')}</label>` : ''}
 <div class="fields filter">
 ${select(tr('主角', 'Focus'), 'hero', settings.driver, [['', tr('全部车手', 'All drivers')], ...entrants.map((n) => [n, n])])}
 ${select(tr('视频最长', 'Duration limit'), 'budget', settings.seconds, [
   [15, '15 s'],
   [30, '30 s'],
   [60, '60 s'],
   [180, tr('全部 · 最多 180 s', 'Full · up to 180 s')],
 ])}
 </div>
 <div class="row select-race"><label class="toggle"><input id="onlyConfirmed" type="checkbox" ${settings.onlyConfirmed ? 'checked' : ''}>${tr('只看有明确记录的动作', 'Recorded events only')}</label><div class="grow"></div><button id="clearList" class="quiet">${tr('清空', 'Clear')}</button><button id="autoPick" class="quiet add">${tr('自动选片', 'Auto-pick')}</button></div>
 <div id="results"></div>
 <button id="reveal" class="alt wide" hidden>${tr('显示更多', 'Show more')}</button>
 <div id="chosen"><span id="totalReel" aria-live="polite"></span><button class="primary" id="raceAll">${tr('按顺序生成分镜', 'Build race sequence')}</button></div>
 <p class="tiny">${tr('自动选片优先保留接近冲线、有记录的超车与不同类型的换位。调整主角或时长后会重新选择。未核实的名次变化只提供依据。', 'Auto-pick favours tight finishes, recorded passes and varied swaps. Changing the focus or limit refreshes the selection. Unexplained swaps are review only.')}</p>
 <details class="detailsimple"><summary>${tr('数据格式和判定范围', 'Data format & limits')}</summary>
 <p>${tr('同一场比赛，每个车手每圈一行。时间填从起点到本次过线的累计秒数，最多三位小数。进站记在已计入该次停站的第一圈。', 'One row per driver and lap for one race. Use elapsed seconds since the common start. Mark the first crossing that includes each pit stop.')}</p>
 <p><code>session,lap,driver,elapsed_s,pit,pit_loss_s,flag,pass_on</code></p>
 <p>${tr('pit 为 0 或 1。pit_loss_s 是总进站损失，可留空。flag 为 G、Y、SC、VSC、RED、PEN 或 UNK。pass_on 填经证实被超越的车手代码，无证据留空。只比较同圈车辆，跳过缺圈、非绿旗窗口和无法配对的进站。', 'pit is 0/1. pit_loss_s is optional total pit loss. flag is G, Y, SC, VSC, RED, PEN or UNK. pass_on is the verified opponent code, otherwise blank. Only comparable same-lap crossings are used.')}</p>
 <p>${tr('只查相邻车手，进站间隔最多 6 圈。末圈要求全员有数据，只取前两车过线差不超过 1 秒的情况。导入后请勾选是否包含终点。结果不含赛后处罚。', 'Scans adjacent drivers and paired stops up to six laps apart. A finish requires a complete final field and the leading two within a second. Mark a complete finish before scanning that gap. Excludes post-race rulings.')}</p></details>
`
  );
  $('getCSV').onclick = () =>
    save(new Blob([sampleCSV], { type: 'text/csv' }), 'gapframe-race-example.csv');
  $('csvDemo').onclick = () => scanDialog(null);
  $('loadCSV').onclick = () => choose('.csv,.json', loadRaces, true);
  const browse = document.createElement('button');
  browse.id = 'scanReal';
  browse.textContent = tr('真实比赛', 'Real races');
  browse.onclick = realDialog;
  document.querySelector('.pitLabHead').prepend(browse);
  if ($('resumeField')) $('resumeField').onclick = () => fieldDialog(resume);
  $('study').onclick = () => fieldDialog(custom ? { raw: custom, local: true, complete } : {});
  $('openBatch').onclick = () =>
    launchBatch(settings, () => scanDialog(custom, { ...settings, selected: [...selected] }));
  const chooser = document.querySelector('[data-value=chooseRace]');
  if (chooser) chooser.onchange = (ev) => scanDialog(raceLibrary[ev.target.value]?.csv || null);
  function updateChoice() {
    const count = $('totalReel');
    try {
      reel = makeReel(
        [...selected].map((i) => candidates[i]),
        settings.seconds
      );
      count.textContent =
        reel.length + ' ' + tr('个镜头', 'shots') + '  ·  ' + num(framesAt(reel) / fps) + ' s';
    } catch (err) {
      reel = [];
      count.textContent = tr(
        '选片过多，请延长时限或减少镜头。',
        'Reduce the selection or increase the time limit.'
      );
    }
    $('raceAll').disabled = !reel.length;
  }
  function paintRows() {
    let rows = focus();
    $('reveal').hidden = limit >= rows.length;
    $('results').innerHTML =
      rows
        .slice(0, limit)
        .map((s) => {
          let i = candidates.indexOf(s),
            review = s.kind === 'review';
          return `<div class="race-row">
     <label class="checkShot"><input type="checkbox" data-check="${i}" aria-label="${tr('选择', 'Select')} L${s.lap} ${title(s.kind)}" ${selected.has(i) ? 'checked' : ''} ${review ? 'disabled' : ''}></label>
     <img src="${thumbs[review ? 'chase' : s.kind]}" alt=""><div><b>L${s.lap}${isPit(s) ? '–' + (s.lap + s.stint) : ''} &nbsp; ${title(s.kind)}${isPit(s) ? tr(' · 推测', ' · inferred') : ''}</b><p>${e(summary(s))}</p></div>
     <button data-found="${i}">${tr('查依据', 'Details')}</button></div>`;
        })
        .join('') ||
      '<p>' +
        tr('没有符合条件的镜头。可更换车手或数据。', 'No matching shots. Try another driver or file.') +
        '</p>';
    updateChoice();
  }
  function autoSelect() {
    selected = new Set(shortlist(candidates, settings).map((s) => candidates.indexOf(s)));
    limit = 60;
    paintRows();
  }
  $('results').onchange = (ev) => {
    const index = Number(ev.target.dataset.check);
    if (ev.target.checked) selected.add(index);
    else selected.delete(index);
    updateChoice();
  };
  $('reveal').onclick = () => {
    limit += 80;
    paintRows();
  };
  $('autoPick').onclick = autoSelect;
  $('clearList').onclick = () => {
    selected.clear();
    paintRows();
  };
  if (entry)
    $('completeRace').onchange = (ev) => {
      entry.complete = ev.target.checked;
      scanDialog(custom, { ...settings, selected: undefined });
    };
  $('onlyConfirmed').onchange = (ev) => {
    settings.onlyConfirmed = ev.target.checked;
    autoSelect();
  };
  document.querySelector('[data-value=budget]').onchange = (ev) => {
    settings.seconds = Number(ev.target.value);
    autoSelect();
  };
  document.querySelector('[data-value=hero]').onchange = (ev) => {
    settings.driver = ev.target.value;
    autoSelect();
  };
  $('raceAll').onclick = () => setShots(reel);
  paintRows();
  $('results').onclick = (ev) => {
    const b = ev.target.closest('button[data-found]');
    if (!b) return;
    const s = candidates[+b.dataset.found],
      begin = s.lap - 1,
      end = s.lap + (isPit(s) ? s.stint : 0);
    const proof = data
      .filter((v) => v.lap >= begin && v.lap <= end && s.names.includes(v.car))
      .map(
        (v) =>
          `L${v.lap}  ${v.car.padEnd(8)} ${(v.elapsed / 1000).toFixed(3).padStart(10)} s   ${v.pit ? 'PIT' : '—  '}  ${v.flag} ${v.pass ? 'PASS ' + v.pass : ''}`
      )
      .join('\n');
    modal(
      'L' + s.lap + '  /  ' + title(s.kind),
      `<p>${e(summary(s))}</p><div class="linecode">${e(proof)}</div>
    <p class="tiny">${tr('圈号、车手、累计秒数、停站、旗号与超车记录。动画中的行车路线为示意。', 'Lap, driver, elapsed time, pit, status and pass record. Paths are illustrative.')}</p>
    <div class="bodyactions"><button class="alt" id="scanBack">${tr('返回', 'Back')}</button>${s.kind === 'review' ? '' : `<button class="alt" id="takeAfter">${tr('接到片尾', 'Append')}</button><button id="take" class="primary">${tr('生成动画', 'Create animation')}</button>`}</div>`
    );
    $('scanBack').onclick = () => scanDialog(custom, { ...settings, selected: [...selected] });
    if (s.kind !== 'review') {
      $('take').onclick = () => setShots([s]);
      $('takeAfter').onclick = () => setShots([s], true);
    }
  };
}
function projectDialog() {
  const choice = (id, ico, heading, explain) =>
    `<button id="${id}">${svg(ico)}<span><strong>${heading}</strong><small>${explain}</small></span></button>`;
  modal(
    tr('工程与帮助', 'Projects & help') + ' · ' + editorVersion,
    `<div class="choices">
 ${choice('saveFile', 'export', tr('保存分镜工程', 'Save sequence'), tr('导出 JSON，不包含配音', 'Local JSON, without voice'))}
 ${choice('openFile', 'folder', tr('打开工程', 'Open project'), tr('恢复镜头与设置', 'Restore shots and settings'))}
 ${choice('fresh', 'plus', tr('新建演示', 'New demo'), tr('从单个超车镜头开始', 'Start with a single overtake'))}
 ${choice('manual', 'info', tr('使用说明', 'How it works'), tr('输入格式与局限', 'Inputs and limits'))}</div>`
  );
  $('saveFile').onclick = () => {
    save(
      new Blob([projectFile(list, options)], {
        type: 'application/json',
      }),
      'race.gfd.json'
    );
    close();
  };
  $('openFile').onclick = () => choose('.json', restoreFile);
  $('fresh').onclick = () => setShots([preset('pass')]);
  $('manual').onclick = about;
}
function readProject(str) {
  let v = JSON.parse(str);
  const reject = () => {
    throw Error(tr('工程格式或参数有误。', 'Unexpected project structure or value.'));
  };
  if (
    v?.format !== 'gapframe-director-1' ||
    !Array.isArray(v.list) ||
    !v.list.length ||
    v.list.length > 24
  )
    reject();
  const list = v.list.map((row) => {
    if (
      !keys.includes(row?.kind) ||
      !['night', 'day', 'ink'].includes(row.style) ||
      !['auto', 'front', 'follow', 'side', 'top', 'line'].includes(row.cam)
    )
      reject();
    for (const key of [
      'confirmed',
      'imported',
      'lossKnown',
      'customNames',
      'lapGiven',
      'sideGiven',
      'unmatched',
      'captionDirty',
    ])
      if (row[key] !== undefined && typeof row[key] !== 'boolean') reject();
    let s = preset(row.kind);
    for (const [id, min, max] of [
      ['lap', 1, 999],
      ['frames', 24, 720],
      ['deficit', 0, 10000],
      ['gain', -160000, 180000],
      ['pitAdv', -160000, 160000],
      ['stint', 1, 6],
      ['initial', 8, 18],
      ['closing', 5, 8],
      ['reactA', 0, 950],
      ['reactB', 0, 950],
      ['gap', 0, 5000],
      ['winner', 0, 1],
    ]) {
      let val = row[id];
      if (
        !Number.isFinite(val) ||
        val < min ||
        val > max ||
        (!['initial', 'closing'].includes(id) && !Number.isInteger(val))
      )
        reject();
      s[id] = val;
    }
    if (
      !['clear', 'held', 'level', 'attempt'].includes(row.move ?? 'clear') ||
      ![-1, 1].includes(row.side) ||
      !Array.isArray(row.names) ||
      row.names.length !== 2 ||
      row.names[0] === row.names[1] ||
      row.names.some((n) => typeof n !== 'string' || !/^[A-Z][A-Z0-9]{1,7}$/.test(n))
    )
      reject();
    if (
      !Array.isArray(row.skins) ||
      row.skins.length !== 2 ||
      row.skins[0] === row.skins[1] ||
      row.skins.some((k) => !Object.hasOwn(cars, k))
    )
      reject();
    if (
      typeof row.caption !== 'string' ||
      row.caption.length > 1500 ||
      row.caption.includes('-->') ||
      /[\r\n]/.test(row.caption)
    )
      reject();
    Object.assign(s, {
      names: row.names,
      skins: row.skins,
      style: row.style,
      cam: row.cam,
      side: row.side,
      caption: row.caption,
      customNames: !!row.customNames,
      lossKnown: row.lossKnown !== false,
      numberSource: ['example', 'illustrative', 'text', 'manual', 'inferred', 'crossings'].includes(
        row.numberSource
      )
        ? row.numberSource
        : 'manual',
      source: ['sample', 'script', 'scan', 'edit'].includes(row.source) ? row.source : 'edit',
      move: row.move || 'clear',
      lapGiven: !!row.lapGiven,
      sideGiven: !!row.sideGiven,
      imported: !!row.imported,
      unmatched: !!row.unmatched,
      captionDirty: !!row.captionDirty,
      confirmed: row.confirmed === true,
    });
    if (row.captionWindow !== undefined) {
      const w = row.captionWindow;
      if (
        !Array.isArray(w) ||
        w.length !== 2 ||
        w.some((v) => !Number.isFinite(v) || v < 0 || v > 1) ||
        w[0] >= w[1]
      )
        reject();
      s.captionWindow = [...w];
    }
    for (const prop of ['observed', 'rawFirst']) {
      if (row[prop] === undefined) continue;
      if (!Number.isSafeInteger(row[prop]) || Math.abs(row[prop]) > 1_000_000_000) reject();
      s[prop] = row[prop];
    }
    if (row.stops != null) s.stops = restoreStops(row.stops);
    if (row.colors != null) {
      if (
        !Array.isArray(row.colors) ||
        row.colors.length !== 2 ||
        !row.colors.every((v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v))
      )
        reject();
      s.colors = row.colors.slice();
      if (row.neutral != null) {
        if (
          !Array.isArray(row.neutral) ||
          row.neutral.length !== 2 ||
          !row.neutral.every((v) => typeof v === 'boolean')
        )
          reject();
        s.neutral = row.neutral.slice();
      }
    }
    if (row.trace != null) s.trace = restoreTrace(row.trace, s);
    restoreTelemetry(s, row);
    if (s.kind === 'finish' && s.frames / fps < s.gap / 1000 + 0.3999) reject();
    if (s.kind === 'finish' ? !['auto', 'top', 'line'].includes(s.cam) : s.cam === 'line') reject();
    return constrain(s);
  });
  canAppend(list);
  const opt = v.options || {};
  return {
    list,
    lang: opt.lang === 'en' ? 'en' : 'zh',
    options: {
      tall: !!opt.tall,
      caption: !!opt.caption,
      sound: !!opt.sound,
      quick: !!opt.quick,
      labels: !!opt.labels,
      hud: opt.hud === true,
    },
  };
}
function about() {
  modal(
    tr('从一件事开始', 'Start with one moment'),
    cn
      ? `<h3>选一个事件，改两三个数</h3>
 <p>可直接粘贴解说，或拖入 TXT、SRT、配音、工程 JSON 或一批计时 CSV。选上方的超车、停站或冲线镜头。点缩略图替换当前镜头，点「添加镜头」往后接一段。播放条上方的阶段名可以直接跳转。空格控制播放，方向键逐帧查看。</p>
 <h3>早停和晚停怎么讲</h3><p>Undercut 是追车方先停，Overcut 是追车方后停。两车都停完，最终领先等于窗口配速收益加停站净优势，再减原本落后的时间。负值表示没能超过，零表示并列。画面中的进站、车距与行车路线是示意，无法判断真实超车地点。</p>
 <h3>把解说和计时交给它</h3><p>「解说转分镜」按中英动作词和常见秒差拆解，参数可以手动改。「扫描整场」接受本地模板 CSV。有进站顺序也只能提出策略候选。导入多份文件，点「批量成片」可按场次导出。请勾选是否含比赛终点，并对照现场回放和裁判记录确认。本地版未接入实时直播。</p>
 <h3>从真实比赛挑片段</h3><p>选年份与分站，点击识别。查看依据后勾选片段，再生成分镜。车顶数据按需读取 OpenF1 的速度与挡位，缺测时显示「—」。轨迹和画面方位均为示意。历史数据覆盖范围因场次而异，联网模式供学习、研究与非商业使用。</p>
 <h3>交给剪辑师</h3><p>导入自己的配音，选择是否烧入字幕。建议在桌面 Chrome 导出。页面不上传输入。工程会保存已取得的车载数据，不含声音文件，重新打开后需要另选配音。3D 不可用时使用战术俯视图。</p>
 <p class="tiny">所有示例均为虚构。车型和涂装为独立示意，与赛事和车队无关联。基于 Gapframe 的原创 Blender 车模和计时工具，使用 Three.js。可在页面源码中查看 MIT 许可。</p>`
      : `<h3>Choose a moment</h3><p>Paste your script, or drop TXT, SRT, voice, project JSON or multiple race CSVs. Pick a shot and change its parameters. Thumbnails replace the current shot. Add Shot inserts a new one. Stage labels seek within a shot. Space plays and the arrow keys step a frame at a time.</p>
 <h3>Follow the strategy</h3><p>The chaser pits first in an undercut and stays out in an overcut. After both stops, the margin is pace gain plus pit advantage minus the initial deficit. It may be negative. Motion and spacing are illustrative.</p>
 <h3>Bring a script or a timing sheet</h3><p>Keywords generate editable shots in English and Chinese. The race scanner reads local CSV and flags possible strategies. Load multiple CSVs for Batch export. Mark races with a finish. Check footage and race control before reporting. No official live feed.</p>
 <h3>Real races</h3><p>Select a year and Grand Prix, find moments and check the evidence. Tick shots and build your selection. The car HUD reads OpenF1 speed and gear on demand. Dashes indicate missing readings. Lines and positions are illustrative. Coverage varies. For education, research and non-commercial use.</p>
 <h3>Export locally</h3><p>Use desktop Chrome for H.264 export. Projects retain selected car samples. You can add voice and captions. Relink audio after reopening projects. Without WebGL, shots use plan view. Inputs stay on this device.</p>
 <p class="tiny">Fictional examples. Independent illustrative liveries. No team or event affiliation. Uses original Gapframe Blender models and Three.js. MIT notice included in source.</p>`
  );
}
function exportDialog() {
  const scope = tr('导出整条时间线', 'Export your sequence');
  const changed = list.map((s, i) => (s.captionDirty ? i + 1 : null)).filter(Boolean);
  modal(
    scope,
    `<p>${list.length} ${tr('个镜头', 'shots')} &nbsp; · &nbsp; ${num(len() / fps)} s &nbsp; · &nbsp; ${options.tall ? '9:16' : '16:9'} &nbsp; · &nbsp; 24 fps</p>
 <div class="fields">${select(tr('分辨率', 'Resolution'), 'quality', options.quick ? 'std' : 'full', [
   ['full', tr('1080p 成片', '1080p Full HD')],
   ['std', tr('720p 预览', '720p Review')],
 ])}
 ${select(tr('输出', 'Output'), 'asset', 'film', [
   ['film', tr('视频', 'Video')],
   ['kit', tr('剪辑包 ZIP', 'Edit kit ZIP')],
   ['srt', tr('字幕 SRT', 'Subtitles SRT')],
   ['png', tr('分镜图 ZIP', 'Storyboards ZIP')],
 ])}</div>
 <div class="choiceRow">
 <label class="toggle"><input type="checkbox" id="expSound" ${options.sound ? 'checked' : ''}>${tr('加入合成引擎、进站和过线音效', 'Include synthetic engine, pit and timing sounds')}</label>
 <label class="toggle"><input type="checkbox" id="expCap" ${options.caption ? 'checked' : ''}>${tr('将字幕写进画面', 'Burn captions into the video')}</label>
 <label class="toggle"><input type="checkbox" id="expMark" ${options.labels ? 'checked' : ''}>${tr('显示事件和车手标注', 'Include titles and driver labels')}</label>
 <label class="toggle"><input type="checkbox" id="expHud" ${options.hud ? 'checked' : ''}>${tr('车顶数据 · 速度与挡位', 'Car HUD · speed and gear')}</label>
 <label class="toggle" ${voice ? '' : 'hidden'}><input type="checkbox" id="expVoice" checked>${tr('混入配音', 'Include voice track')}</label></div>
 <p class="tiny">${tr('优先导出 MP4。浏览器不能可靠编码 AAC 时，自动改为带无损声音的 MOV。剪辑包另含单独字幕、分镜图、解说文本和混音。', 'MP4 where supported. If AAC is unavailable, export switches to a MOV with PCM audio. The kit adds captions, stills, a script and the audio mix.')}</p>
 ${changed.length ? `<label class="toggle"><input type="checkbox" checked id="updateCaptions">${tr('按新数据更新以下镜头的导出字幕', 'Update exported captions for edited shots')} · ${changed.join(', ')}</label><p class="warning tiny">${tr('仅调整导出副本，编辑器保留原稿。取消勾选将沿用原稿，配音需自行核对。', 'Only the export changes. Uncheck to use your original wording. Check the voice track separately.')}</p>` : ''}
 <div id="stats"></div><div class="bodyactions"><button id="cancel" class="alt">${tr('取消', 'Cancel')}</button><button id="render" class="primary">${svg('export')}${tr('开始导出', 'Start export')}</button></div>`
  );
  let controller = null;
  $('cancel').onclick = () => {
    if (busy) {
      controller?.abort();
      $('cancel').textContent = tr('正在取消', 'Stopping');
    } else close();
  };
  $('render').onclick = async () => {
    if (busy) return;
    controller = new AbortController();
    const exportList = $('updateCaptions')?.checked
      ? list.map((s) => (s.captionDirty ? { ...s, caption: '', captionDirty: false } : s))
      : list;
    const type = document.querySelector('[data-value=asset]').value,
      signal = controller.signal;
    let opt = {
      ...currentOptions(),
      quick: document.querySelector('[data-value=quality]').value === 'std',
      sound: $('expSound').checked,
      caption: $('expCap').checked,
      labels: $('expMark').checked,
      hud: $('expHud').checked,
      voice: $('expVoice').checked ? voice : null,
    };
    const stem =
      'Gapframe-' + (list.length === 1 ? active().kind : 'sequence') + (opt.tall ? '-9x16' : '-16x9');
    let message = '';
    try {
      busy = true;
      $('close').disabled = true;
      $$('#body input,#body select,#render').forEach((n) => (n.disabled = true));
      $('stats').innerHTML =
        '<progress id="exportbar" value="0" max="100"></progress><p class="tiny" id="status"></p>';
      const update = (n) => {
        let v = Math.min(100, Math.round(n * 100));
        $('exportbar').value = v;
        $('status').textContent = tr('本机生成中 ', 'Rendering locally ') + v + '%';
      };
      let files = {},
        srt = formatCaptions(exportList, lang),
        download,
        ext;
      update(0.01);
      if (type === 'srt') {
        download = new Blob([srt], { type: 'application/x-subrip' });
        ext = 'srt';
      }
      if (type === 'kit' || type === 'film') {
        const result = await movie(
          tool,
          exportList,
          opt,
          (v) => update(v * (type === 'kit' ? 0.86 : 1)),
          signal
        );
        ext = result.ext;
        if (result.fallback) message = tr('已使用无损音轨 MOV。', 'Used lossless audio in MOV.');
        if (type === 'kit') files['animation.' + ext] = result.blob;
        else download = result.blob;
      }
      if (type === 'kit' || type === 'png') {
        ext = 'zip';
        for (const [index, s] of exportList.entries()) {
          if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
          files['shot-' + String(index + 1).padStart(2, '0') + '-' + s.kind + '.png'] = await still(
            tool,
            s,
            illustrative(s),
            opt
          );
          update(
            type === 'kit' ? 0.86 + (0.12 * (index + 1)) / list.length : (index + 1) / list.length
          );
        }
        if (type === 'kit') {
          const pcm = mixSound(exportList, opt.sound, opt.voice);
          if (pcm) files['mix.wav'] = wave(pcm);
          files['captions.srt'] = srt;
          files['shots.srt'] = formatSrt(exportList, lang);
          files['script.txt'] = exportList.map(copy).join('\n');
          files['project.gfd.json'] = projectFile(exportList, {
            ...options,
            tall: opt.tall,
            sound: opt.sound,
            labels: opt.labels,
            caption: opt.caption,
            quick: opt.quick,
          });
          files['source-notes.txt'] = sourceNotes(exportList, lang);
        }
        download = await zipFiles(files);
      }
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      update(1);
      save(download, stem + '.' + ext);
      busy = false;
      close();
      inform(message || tr('已生成 ', 'Ready · ') + stem + '.' + ext);
    } catch (err) {
      if (err.name === 'AbortError') {
        busy = false;
        close();
        inform(tr('已取消导出。', 'Export cancelled.'));
      } else fail(err);
    } finally {
      busy = false;
      $('close').disabled = false;
      $$('#body input,#body select,#render').forEach((n) => (n.disabled = false));
      if ($('cancel')) $('cancel').textContent = tr('取消', 'Cancel');
      draw();
    }
  };
}
function illustrative(s) {
  return (
    { pass: 0.596, under: 0.283, over: 0.283, finish: 0.79, bend: 0.723, chase: 0.196, start: 0.306 }[
      s.kind
    ] || 0.5
  );
}
async function boot() {
  translate();
  tool = await makePainter();
  bind();
  frame = Math.round(
    (active().frames - 1) * (url.searchParams.get('open') === 'pit' ? 0.95 : illustrative(active()))
  );
  refresh();
  $('loading').hidden = true;
  if (!tool.world)
    inform(
      tr('使用战术俯视图。启用 WebGL 2 可查看 3D。', 'Plan view active. WebGL 2 is required for 3D.')
    );
  if (embed) {
    const raw = embed.textContent.trim(),
      report = embed.dataset.report || '';
    const field = parseField(raw);
    raceLibrary = [{ csv: raw, complete: true, session: field.race, count: detectField(field).length }];
    const query = url.searchParams;
    const selected = detectField(field, { complete: true }).findIndex(
      (x) =>
        x.trace.group === query.get('topic') &&
        x.lap === Number(query.get('lap')) &&
        x.names[0] === query.get('a') &&
        x.names[1] === query.get('b')
    );
    const state = selected < 0 ? {} : { topic: query.get('topic'), selected };
    fieldDialog({
      raw,
      local: true,
      complete: true,
      state,
      report: /^[A-Za-z0-9-]+\.html$/.test(report) ? report : false,
    });
  } else if (url.searchParams.get('open') === 'japan')
    openJapan({ tr, lang, svg, modal, painter: tool, mode: url.searchParams.get('case') });
  else if (url.searchParams.get('open') === 'video') videoDialog();
  else if (url.searchParams.get('open') === 'real') realDialog();
  else if (url.searchParams.get('open') === 'analysis') fieldDialog();
  else if (url.searchParams.get('open') === 'pit' && url.searchParams.get('clocks') === '1')
    $('editClocks').click();
  else if (url.searchParams.get('open') === 'batch') launchBatch({ seconds: 15 });
  else if (url.searchParams.get('open') === 'scan') {
    const seconds = Number(url.searchParams.get('limit'));
    scanDialog(
      null,
      [15, 30, 60, 180].includes(seconds) ? { seconds, driver: '', onlyConfirmed: false } : null
    );
  } else if (url.searchParams.get('open') === 'script') scriptDialog();
  else if (
    !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !document.hidden &&
    url.searchParams.get('play') !== '0'
  ) {
    let old = frame;
    const run = setTimeout(() => {
      if (!pop.open && !playing && !busy && frame === old && !document.hidden) play(0);
    }, 1040);
    for (let ev of ['pointerdown', 'keydown', 'touchstart'])
      window.addEventListener(ev, () => clearTimeout(run), { once: true });
  }
  if (url.searchParams.get('table') === 'stops') $('allStops')?.click();
}
boot().catch((err) => {
  $('loading').textContent = '无法加载 / Loading failed. ' + err.message;
  console.error(err);
});
