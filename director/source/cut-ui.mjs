import { parseField, detectField } from './field.mjs';
import { openArchive, loadHud } from './archive-ui.mjs';
import { anchorShot } from './telemetry.mjs';
import { makeStintRace } from './stint-fixture.mjs';
import { fps, clamp } from './events.mjs';
import { paceShot } from './director.mjs';
import { save } from './encode.mjs';
import { decodeNarration, hz } from './sound.mjs';
import { openRecording, renderCut, findLights } from './cut-media.mjs';
import { suggestOffset } from './recording.mjs';
import {
  cuePoints,
  windowsFor,
  readClock,
  clockText,
  videoAt,
  createCut,
  editList,
  cutCaptions,
} from './cuts.mjs';
import { cutView, cutRow, inspector, timeline, seconds, resultView, escapeText } from './cut-view.mjs';

const $ = (id) => document.getElementById(id);
const plain = (text, name, type = 'text/plain') =>
  save(new Blob([text], { type: type + ';charset=utf-8' }), name);
const categories = ['all', 'pass', 'exchange', 'duel', 'under', 'over', 'finish'];
const category = (s) => (s.trace.group === 'pit' ? s.kind : s.trace.group);
const inScope = (ev, model) =>
  (!model.driver || ev.shot.names.includes(model.driver)) &&
  (model.category === 'all' || category(ev.shot) === model.category);
const defaultOptions = () => ({
  before: 6,
  after: 5,
  pace: 'steady',
  placement: 'inside',
  fit: 'fit',
  audio: 0,
  tag: true,
  tall: false,
  quick: false,
  caption: true,
  sound: true,
  hud: true,
});
function makeEntries(field, local, complete, context) {
  return detectField(field, { complete }).flatMap((item, id) => {
    if (item.kind === 'review') return [];
    const shot = { ...item, imported: local };
    if (context) anchorShot(shot, context);
    const points = cuePoints(shot, field);
    return points.length ? [{ id, shot, points, trims: [], windows: [] }] : [];
  });
}

export function makeCutDesk({ tr: t, language, modal, painter, sendAnimations }) {
  const state = {
    media: null,
    field: null,
    context: null,
    raw: null,
    local: false,
    events: [],
    chosen: new Set(),
    focus: null,
    beat: 0,
    sync: { offset: 0 },
    aligned: false,
    playhead: 0,
    opt: defaultOptions(),
    voiceName: '',
    category: 'all',
    driver: '',
  };
  let job = null,
    stopAt = null,
    rendered = null,
    scan = null,
    clockNote = '',
    notice = '',
    plan = null;
  const open = () => !!$('cutDesk') && $('pop').open;
  const active = () => state.events.find((e) => e.id === state.focus);
  const chosen = () => state.events.filter((e) => state.chosen.has(e.id));
  function error(err) {
    if (!open()) return;
    const label = $('cutError');
    label.hidden = !err;
    label.textContent = err ? String(err.message || err).slice(0, 330) : '';
    if (err) label.scrollIntoView({ block: 'nearest' });
  }
  const currentMs = () => Math.round(($('cutSource')?.currentTime || 0) * 1000);
  function halt() {
    stopAt = null;
    const source = $('cutSource');
    if (source) {
      if (source.readyState) state.playhead = currentMs();
      source.pause();
    }
    $('cutResult')?.pause();
    scan?.abort();
    scan = null;
  }
  function discardResult() {
    if (!rendered) return;
    $('cutResult')?.pause();
    URL.revokeObjectURL(rendered);
    rendered = null;
  }
  function leave() {
    halt();
    job?.abort();
    job = null;
    discardResult();
  }
  $('pop').addEventListener('close', leave);

  function syncDefaults() {
    state.sync = { offset: 0 };
    state.aligned = false;
    clockNote = '';
    state.playhead = 0;
    const { field, media, context } = state;
    if (!field || !media) return;
    const hint = suggestOffset(
      context?.origin,
      media.created,
      media.duration,
      field.rows.at(-1).elapsed
    );
    if (media.lightsAt != null) {
      state.sync.offset = media.lightsAt;
      clockNote = t('按五灯试排，请核对', 'Lights detected · verify');
    } else if (hint != null) {
      state.sync.offset = hint;
      clockNote = t('按文件日期试排，请核对', 'From file date · verify');
    }
  }
  function takeRace({ raw, local = false, context = null, complete = false, state: previous }) {
    const field = parseField(raw);
    const events = makeEntries(field, local, complete, context);
    const picks = previous?.picks || [];
    const old = raw === state.raw && context === state.context;
    if (!old) {
      state.category = 'all';
      state.driver = '';
      state.focus = null;
      state.beat = 0;
      state.opt.hud = !!context || !local;
      Object.assign(state, { raw, field, local, context, origin: context?.origin, events });
      state.chosen.clear();
      syncDefaults();
    }
    if (previous) {
      state.chosen = new Set(picks.filter((id) => events.some((e) => e.id === id)));
      state.opt.pace = previous.pace || 'steady';
      state.opt.hud = previous.hud !== false;
      if (events.some((e) => e.id === previous.selected)) state.focus = previous.selected;
    }
    notice = '';
  }
  function dropMedia() {
    halt();
    state.media?.dispose();
    state.media = null;
    state.playhead = 0;
    state.opt.audio = 0;
    state.opt.voice = null;
    state.voiceName = '';
    state.beat = 0;
    for (const ev of state.events) ev.trims = [];
    syncDefaults();
  }
  function idle() {
    job = null;
    if (!open()) return;
    $('cutBusy').hidden = true;
    $('cutForm').hidden = false;
    $('cutStage').textContent = '';
    $('cutWorking').textContent = '';
    $('cutProgress').removeAttribute('value');
  }
  function start(label) {
    error();
    halt();
    job?.abort();
    job = new AbortController();
    $('cutForm').hidden = true;
    $('cutBusy').hidden = false;
    $('cutStage').textContent = label;
    $('cutWorking').textContent = t(
      '仅在本机处理，原文件保持不变。',
      'Local processing. Your file stays unchanged.'
    );
    $('cutProgress').removeAttribute('value');
    $('pop').scrollTop = 0;
    return job.signal;
  }
  async function linkFile(file) {
    const sig = start(t('正在检查视频与音轨', 'Checking video and sound'));
    try {
      const media = await openRecording(file);
      if (sig.aborted || !open()) {
        media.dispose();
        return;
      }
      dropMedia();
      state.media = media;
      state.opt.audio = media.audio.length ? 0 : -1;
      state.opt.tall = media.height > media.width;
      syncDefaults();
      notice = '';
      job = null;
      mount();
    } catch (e) {
      if (!sig.aborted) {
        idle();
        error(e);
      }
    }
  }
  async function linkTiming(file) {
    try {
      if (file.size > 2000000)
        throw Error(t('计时文件最大 2 MB。', 'Timing files may contain up to 2 MB.'));
      const root = $('cutDesk');
      const raw = (await file.text()).replace(/^\uFEFF/, '');
      if (!open() || root !== $('cutDesk')) return;
      halt();
      takeRace({ raw, local: true, complete: true });
      mount();
    } catch (e) {
      error(e);
    }
  }
  function archive() {
    halt();
    openArchive({
      tr: t,
      modal,
      local: () => {
        const f = document.createElement('input');
        f.type = 'file';
        f.accept = '.race.json,.json,.csv';
        f.onchange = () => {
          if (!f.files[0]) return;
          mount();
          linkTiming(f.files[0]);
        };
        f.click();
      },
      sample: () => {
        takeRace({ raw: makeStintRace() });
        mount();
      },
      resume: mount,
      ready: (context, raw) => {
        takeRace({ raw, context, complete: true, local: true });
        mount();
      },
    });
  }
  function updateWindows() {
    for (const event of state.events) {
      event.windows = windowsFor(
        event.points,
        state.sync,
        state.media?.duration,
        state.opt,
        event.trims
      );
    }
  }
  function seek(ms, play = false) {
    const video = $('cutSource');
    if (!video || !state.media) return;
    if (!play) {
      stopAt = null;
      video.pause();
    }
    const target = clamp(ms, 0, Math.max(0, state.media.duration - 40)) / 1000;
    video.currentTime = target;
    $('cutNow').textContent = clockText(target * 1000);
  }
  function inspect(ev, k, jump = true) {
    if (!ev) return;
    state.focus = ev.id;
    state.beat = k;
    const p = ev.points[k];
    const marker = videoAt(p.at, state.sync) + (ev.trims[k]?.delta || 0);
    if (jump && state.media && marker >= 0 && marker < state.media.duration) seek(marker);
    for (const button of $('cutRows')?.querySelectorAll('[data-inspect]') || []) {
      const focus = +button.dataset.inspect === ev.id;
      button.setAttribute('aria-pressed', String(focus));
      button.closest('.cutCase').classList.toggle('picked', focus);
    }
    drawInspector();
  }
  function drawInspector() {
    const pane = $('cutInspector'),
      event = active(),
      k = state.beat;
    if (!pane) return;
    pane.hidden = !event;
    const action = $('cutPlay');
    action.disabled = true;
    if (!event) {
      pane.innerHTML = '';
      return;
    }
    const p = event.points[k];
    if (!p) return;
    const at = videoAt(p.at, state.sync),
      trim = event.trims[k] || {};
    const mark = at + (trim.delta || 0);
    const window = event.windows.find((w) => w.points.some((x) => x.index === k));
    pane.innerHTML = inspector(event, k, at, state.opt.lang, t);
    action.disabled = !window;
    action.onclick = () => {
      if (!window) return;
      seek(window.from, true);
      stopAt = window.from + (1000 * window.frames) / fps;
      const video = $('cutSource');
      video.play().catch((e) => {
        // A quick pause, another seek or unlinking the source can cancel play().
        if (e.name === 'AbortError' || !video.isConnected || video !== $('cutSource')) return;
        stopAt = null;
        error(
          t(
            '原片暂时无法播放，请用播放器重试或更换录像。',
            'Could not start the source. Use the video controls to retry or relink the recording.'
          )
        );
      });
    };
    for (const button of pane.querySelectorAll('[data-beat]'))
      button.onclick = () => inspect(event, +button.dataset.beat);
    function setTrim(patch) {
      error();
      const value = { ...trim, ...patch };
      if (!windowsFor([p], state.sync, state.media.duration, state.opt, [value]).length && !value.off) {
        return error(
          t('需保留至少半秒并覆盖事件。', 'Keep at least half a second including the marker.')
        );
      }
      event.trims[k] = value;
      refresh();
    }
    $('cutMark').onclick = () => setTrim({ delta: currentMs() - at, off: false });
    function bound(side) {
      const n = (side === 'before' ? mark - currentMs() : currentMs() - mark) / 1000;
      if (n < 0 || n > 60 || (!n && side === 'after'))
        return error(
          t(
            '入点要在事件前，出点在事件后，单侧最多 60 秒。',
            'Keep in before the marker and out after it, within 60 seconds.'
          )
        );
      setTrim({ [side]: n });
    }
    $('cutTrimIn').onclick = () => bound('before');
    $('cutTrimOut').onclick = () => bound('after');
    if ($('cutExclude')) $('cutExclude').onclick = () => setTrim({ off: !trim.off });
    $('cutResetTrim').onclick = () => {
      event.trims[k] = {};
      error();
      refresh();
      inspect(event, k);
    };
  }
  function rows() {
    if (!state.field) return;
    const lang = state.opt.lang;
    const groups = {
      all: t('全部', 'All'),
      pass: t('超车', 'Passes'),
      exchange: t('来回', 'Replies'),
      duel: t('缠斗', 'Battles'),
      under: t('早停', 'Undercut'),
      over: t('晚停', 'Overcut'),
      finish: t('冲线', 'Finish'),
    };
    $('cutCats').innerHTML = categories
      .filter((k) => k === 'all' || state.events.some((ev) => category(ev.shot) === k))
      .map(
        (k) => `<button data-cat="${k}" aria-pressed="${state.category === k}">${groups[k]}</button>`
      )
      .join('');
    const ranked = state.events
      .filter((ev) => inScope(ev, state))
      .sort(
        (a, b) =>
          Number(!!b.windows.length) - Number(!!a.windows.length) ||
          (a.windows[0]?.marker ?? a.points[0].at) - (b.windows[0]?.marker ?? b.points[0].at)
      );
    const present = ranked.filter((ev) => ev.windows.length).length;
    $('cutCoverage').textContent = state.media
      ? present +
        ' / ' +
        ranked.length +
        t(' 段在录像内　·　点车手核对画面', ' in range  ·  Click a pair to review')
      : ranked.length + t(' 段候选', ' candidates');
    $('cutRows').innerHTML = ranked.length
      ? ranked
          .map((ev) => cutRow(ev, state.chosen.has(ev.id), state.focus === ev.id, state.media, lang, t))
          .join('')
      : `<p>${t('没有匹配的可剪辑事件。试试其他车手或分站。', 'No supported moments. Try another driver or race.')}</p>`;
    $('cutAuto').disabled = !present;
  }
  function recalc() {
    plan = null;
    if (!state.media || !state.field) {
      $('cutBuild').disabled = true;
      return;
    }
    const selected = chosen();
    let summary = '';
    const missing = selected.filter((ev) => !ev.windows.length);
    if (selected.length) {
      try {
        plan = createCut(selected, state.sync, state.media.duration, state.opt);
      } catch (e) {
        summary = missing.length
          ? t(
              '部分选择不在录像内。可重新对时，或取消勾选。',
              'Some picks are outside the video. Adjust sync or deselect them.'
            )
          : e.message;
      }
    }
    const partial = selected.some(
      (ev) =>
        ev.windows.reduce((n, w) => n + w.points.length, 0) <
        ev.points.filter((_, i) => !ev.trims[i]?.off).length
    );
    const overlong = !!plan && state.opt.voice?.length > Math.ceil((plan.frames / fps + 0.01) * hz);
    if (overlong)
      summary = t(
        '配音长于成片，请缩短配音或增加镜头。',
        'The narration is longer than the cut. Add shots or trim it first.'
      );
    if (!summary && partial)
      summary = t(
        '有些时间点超出录像。只剪画面覆盖的部分，动画仍用完整计时。',
        'Partial footage. Only covered markers are cut. The animation still uses complete timing.'
      );
    if (!summary && state.media.hasAudio && !state.media.audio.length)
      summary = t(
        '无法解码原声。可以更换文件或仅保留动画音效。',
        'Source audio is unsupported. Choose another file or keep just the animation effects.'
      );
    if (!summary && !state.media.hasAudio)
      summary = t(
        '录像没有音轨。可加配音和动画音效。',
        'Silent recording. You can add voice and effects.'
      );
    if (!summary && state.context && state.opt.hud && selected.some((x) => x.shot.telemetry == null))
      summary = t(
        '生成时按所选片段读取 OpenF1 遥测，实测停车点会微调未手动修改的进站镜头。缺测也能剪。',
        'Build requests selected OpenF1 telemetry. Measured stops refine untouched pit markers when available.'
      );
    const noEncoder = !window.VideoEncoder || !window.VideoFrame;
    if (noEncoder)
      summary = t(
        '本浏览器不能导出视频，请使用桌面 Chrome。剪辑清单可保存。',
        'Use desktop Chrome to encode video. You can save the edit list here.'
      );
    $('cutCount').textContent = t('已选 ', 'Selected ') + selected.length + t(' 段', ' moments');
    $('cutLength').textContent = (plan ? seconds(plan.frames) : '—') + ' / 180 s';
    $('cutTimeline').innerHTML = timeline(plan, t);
    $('cutBuild').disabled = !plan || noEncoder || overlong;
    $('cutTotals').textContent = selected.length
      ? selected.length +
        t(' 段', selected.length === 1 ? ' pick' : ' picks') +
        ' · ' +
        (plan ? seconds(plan.frames) : t('调整选择', 'Review'))
      : t('选择片段 ↓', 'Select clips ↓');
    $('cutTotals').classList.toggle('invalid', !!selected.length && !plan);
    $('cutListOnly').disabled = !plan;
    $('cutOnly').disabled = !selected.length;
    $('cutAdvice').textContent =
      summary ||
      notice ||
      (!plan
        ? t('勾选片段，查看合成顺序。', 'Tick moments to see your sequence.')
        : t(
            '舒缓与慢讲只改变动画时长，原片保持原速。',
            'Pace only changes the animations. Footage plays at its original speed.'
          ));
    $('cutAdvice').classList.toggle(
      'caution',
      !!missing.length || partial || overlong || (!plan && !!selected.length)
    );
    $('cutClear').disabled = !selected.length;
    $('cutVoiceOff').hidden = !state.opt.voice;
    $('cutVoiceName').textContent = state.opt.voice
      ? state.voiceName + ' · ' + (state.opt.voice.length / hz).toFixed(1) + ' s'
      : '';
  }
  function refresh() {
    updateWindows();
    rows();
    drawInspector();
    recalc();
  }

  function clockUi() {
    $('cutOffset').value = clockText(state.sync.offset);
    $('cutSyncLabel').textContent =
      clockNote || (state.aligned ? t('已设置', 'Aligned') : t('请核对', 'Check start'));
    $('cutSyncHint').textContent = state.sync.anchors?.length
      ? state.sync.anchors.length +
        t(
          ' 个分段校准点。重新设置发车将清除这些点。',
          ' section markers. Setting lights out again clears them.'
        )
      : clockNote && !state.aligned
        ? t(
            '这是建议起点。检查发车画面，必要时用当前帧或过线时刻校准。',
            'Suggested start. Check lights out and fine-tune with the playhead or a crossing.'
          )
        : state.aligned
          ? t(
              '拖动播放头复核。原始录像保持原速。',
              'Check the source with the playhead. Video remains at normal speed.'
            )
          : t(
              '默认录像从发车开始。如有赛前画面，拖到五灯熄灭，点「当前帧是发车」。',
              'By default the video starts at lights out. For a pre-show, pause at lights out and choose Set start here.'
            );
    if ($('cutAnchors'))
      $('cutAnchors').textContent = (state.sync.anchors || [])
        .map((a) => clockText(a.race, true) + ' → ' + clockText(a.video, true))
        .join('   ·   ');
  }
  function bindClock() {
    const { media, field } = state;
    const video = $('cutSource');
    video.ontimeupdate = () => {
      if (!video.isConnected) return;
      $('cutNow').textContent = clockText(currentMs());
      if (stopAt != null && currentMs() >= stopAt) {
        video.pause();
        stopAt = null;
      }
    };
    video.onpause = () => {
      if (video.isConnected && video.paused) stopAt = null;
    };
    video.onloadedmetadata = () => {
      if (video.isConnected && state.playhead) seek(state.playhead);
    };
    video.onerror = () =>
      video.isConnected &&
      error(
        t('浏览器无法预览此视频。请尝试 H.264 MP4。', 'This video cannot be previewed. Try H.264 MP4.')
      );
    video.src = media.url;
    $('cutNow').textContent = clockText(state.playhead);
    $('cutPrev').onclick = () => seek(currentMs() - 1000);
    $('cutNext').onclick = () => seek(currentMs() + 1000);
    // Look for the light sequence only while the user is idle. Never move a
    // marker after a manual decision, a preview or a change of recording.
    function autoLights() {
      if (
        !field ||
        state.aligned ||
        clockNote ||
        media.scanned ||
        media.duration < 5000 ||
        state.playhead
      )
        return;
      const ctl = new AbortController();
      const root = $('cutDesk'),
        label = $('cutSyncLabel'),
        fieldInput = $('cutOffset');
      const cancel = () => ctl.abort();
      media.scanned = true;
      scan = ctl;
      label.textContent = t('正在核对起步灯…', 'Checking start lights…');
      const events = ['pointerdown', 'keydown', 'input', 'click'];
      const stop = () => {
        for (const name of events) root.removeEventListener(name, cancel, true);
        video.removeEventListener('play', cancel);
        if (scan === ctl) {
          scan = null;
          label.textContent = clockNote || t('请核对', 'Check start');
        }
      };
      for (const name of events)
        root.addEventListener(name, cancel, { signal: ctl.signal, capture: true });
      video.addEventListener('play', cancel, { signal: ctl.signal });
      ctl.signal.addEventListener('abort', stop, { once: true });
      findLights(media, 0, () => {}, ctl.signal, 45000)
        .then((at) => {
          if (
            ctl.signal.aborted ||
            at == null ||
            scan !== ctl ||
            !open() ||
            state.media !== media ||
            state.aligned ||
            fieldInput.value !== clockText(state.sync.offset) ||
            !video.paused ||
            state.playhead
          )
            return;
          media.lightsAt = at;
          state.sync = { offset: at };
          clockNote = t('按五灯试排，请核对', 'Lights detected · verify');
          clockUi();
          refresh();
          seek(at);
        })
        .catch(() => {
          /* This hint is optional. The manual controls remain available. */
        })
        .finally(stop);
    }
    function align(offset, label = '') {
      if (offset == null || !Number.isSafeInteger(offset) || Math.abs(offset) > 86400000)
        return error(
          t('请填时分秒，例如 00:03:15.500 或 -01:10。', 'Enter a time such as 00:03:15.500 or -01:10.')
        );
      error();
      video.pause();
      state.sync = { offset };
      clockNote = label;
      state.aligned = true;
      clockUi();
      refresh();
    }
    $('cutZero').onclick = () => align(currentMs());
    $('cutSync').onclick = () => align(readClock($('cutOffset').value));
    $('cutOffset').onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        $('cutSync').click();
      }
    };
    const lights = $('cutLights'),
      found = $('cutUseLights');
    lights.onclick = async () => {
      if (scan) {
        scan.abort();
        return;
      }
      error();
      video.pause();
      const ctl = new AbortController();
      scan = ctl;
      found.hidden = true;
      const label = lights.textContent;
      lights.textContent = t('正在定位 · 取消', 'Scanning · Cancel');
      try {
        const result = await findLights(
          media,
          currentMs(),
          (x) => {
            lights.textContent = Math.round(100 * x) + '% · ' + t('取消', 'Cancel');
          },
          ctl.signal
        );
        if (ctl.signal.aborted || !open()) return;
        if (result == null)
          return error(
            t(
              '没有找到可靠的五灯序列。请手动暂停在发车或已知过线位置。',
              'No clear light sequence. Pause at lights out or a known crossing instead.'
            )
          );
        seek(result);
        found.hidden = false;
        found.textContent = t('采用候选 ', 'Use ') + clockText(result);
        found.onclick = () => {
          align(result);
          found.hidden = true;
        };
      } catch (e) {
        if (!ctl.signal.aborted) error(e);
      } finally {
        if (ctl === scan) scan = null;
        lights.textContent = label;
      }
    };
    clockUi();
    autoLights();
    if (!field) return;
    const hint = suggestOffset(
      state.context?.origin,
      media.created,
      media.duration,
      field.rows.at(-1).elapsed
    );
    if (hint != null) {
      $('cutDate').hidden = false;
      $('cutDate').textContent = t('文件时间 ', 'File clock ') + clockText(hint);
      $('cutDate').onclick = () => align(hint, t('文件日期 · 请核对', 'File time · verify'));
    }
    const laps = () => {
      const car = $('cutCar').value;
      const rows = field.rows.filter((r) => r.car === car && r.flag !== 'UNK');
      $('cutLap').replaceChildren(
        ...rows.map((r) => new Option('L' + r.lap + '  /  ' + clockText(r.elapsed, true), r.elapsed))
      );
    };
    $('cutCar').onchange = laps;
    laps();
    $('cutMatch').onchange = () => {
      const selected = $('cutMatch').value === 'point';
      $('cutCar').hidden = selected;
      $('cutLap').hidden = selected;
    };
    function match(section) {
      const race =
        $('cutMatch').value === 'point' ? active()?.points[state.beat]?.at : Number($('cutLap').value);
      if (!race)
        return error(t('请先选择一个有效的过线时间或事件。', 'Choose a valid crossing or marker.'));
      const videoMs = currentMs();
      if (!section) return align(videoMs - race);
      error();
      video.pause();
      const anchors = [
        ...(state.sync.anchors || []).filter((a) => a.race !== race),
        { race, video: videoMs },
      ].sort((a, b) => a.race - b.race);
      if (anchors.some((a, i) => i && a.video <= anchors[i - 1].video))
        return error(
          t('校准点的顺序不一致，请检查播放头。', 'Sync markers must move forward in the recording.')
        );
      state.sync.anchors = anchors;
      state.aligned = true;
      clockNote = '';
      clockUi();
      refresh();
    }
    $('cutAnchor').onclick = () => match(false);
    $('cutSection').onclick = () => match(true);
  }
  function bindCases() {
    const show = () => {
      rows();
      const next =
        state.events.find((ev) => inScope(ev, state) && ev.windows.length) ||
        state.events.find((ev) => inScope(ev, state));
      if (next) inspect(next, next.windows[0]?.points[0].index || 0, false);
    };
    $('cutCats').onclick = (e) => {
      const button = e.target.closest('[data-cat]');
      if (!button) return;
      state.category = button.dataset.cat;
      show();
    };
    $('cutDriver').value = state.driver;
    $('cutDriver').onchange = (e) => {
      state.driver = e.target.value;
      show();
    };
    $('cutRows').onchange = (e) => {
      if (!e.target.matches('[data-cut]')) return;
      const id = +e.target.dataset.cut;
      if (e.target.checked) state.chosen.add(id);
      else {
        state.chosen.delete(id);
        if (!state.events.find((ev) => ev.id === id)?.windows.length) e.target.disabled = true;
      }
      e.target.closest('.cutCase').classList.toggle('checked', e.target.checked);
      recalc();
    };
    $('cutRows').onclick = (e) => {
      const button = e.target.closest('[data-inspect]');
      if (!button) return;
      const ev = state.events.find((s) => s.id === +button.dataset.inspect);
      inspect(ev, ev.windows[0]?.points[0].index || 0);
      if (innerWidth <= 820 && state.media) $('cutSource').scrollIntoView({ block: 'start' });
    };
    $('cutAuto').onclick = () => {
      const available = state.events.filter((ev) => ev.windows.length && inScope(ev, state));
      const selection = [];
      const used = new Set();
      const order = ['under', 'pass', 'exchange', 'duel', 'over', 'finish'];
      for (const categoryName of [...order, null]) {
        for (const ev of available) {
          if (selection.length === 3) break;
          if (used.has(ev.id) || (categoryName && category(ev.shot) !== categoryName)) continue;
          try {
            createCut([...selection, ev], state.sync, state.media.duration, state.opt);
            selection.push(ev);
            used.add(ev.id);
          } catch {
            /* Leave out events that exceed the duration limit. */
          }
          if (categoryName) break;
        }
      }
      state.chosen = used;
      rows();
      recalc();
      if (selection[0]) inspect(selection[0], selection[0].windows[0].points[0].index);
    };
    $('cutClear').onclick = () => {
      state.chosen.clear();
      rows();
      recalc();
    };
  }
  function bindOptions() {
    const opt = state.opt;
    for (const [id, key] of [
      ['cutBefore', 'before'],
      ['cutAfter', 'after'],
      ['cutAudio', 'audio'],
      ['cutFit', 'fit'],
      ['cutPace', 'pace'],
      ['cutPlacement', 'placement'],
    ]) {
      const input = $(id);
      input.value = opt[key];
      input.onchange = () => {
        opt[key] = typeof opt[key] === 'number' ? +input.value : input.value;
        refresh();
      };
    }
    for (const [id, key, val, other] of [
      ['cutRatio', 'tall', 'tall', 'wide'],
      ['cutQuality', 'quick', 'quick', 'full'],
    ]) {
      $(id).value = opt[key] ? val : other;
      $(id).onchange = (e) => {
        opt[key] = e.target.value === val;
        recalc();
      };
    }
    for (const [id, key] of [
      ['cutCaption', 'caption'],
      ['cutFx', 'sound'],
      ['cutHud', 'hud'],
      ['cutTag', 'tag'],
    ]) {
      $(id).onchange = (e) => {
        opt[key] = e.target.checked;
        recalc();
      };
    }
    if (!state.context && state.local) {
      opt.hud = false;
      $('cutHud').checked = false;
      $('cutHud').disabled = true;
      $('cutHud').parentElement.title = t(
        '本机计时不含车载采样。',
        'No car telemetry in a timing file.'
      );
    }
    $('cutVoice').onclick = () => $('cutVoiceInput').click();
    $('cutVoiceInput').onchange = async (e) => {
      const el = e.target,
        file = el.files[0];
      if (!file) return;
      el.value = '';
      try {
        if (file.size > 40e6) throw Error('40 MB maximum');
        const voice = await decodeNarration(await file.arrayBuffer());
        if (!open() || !el.isConnected) return;
        opt.voice = voice;
        state.voiceName = file.name;
        error();
        recalc();
      } catch (e) {
        if (el.isConnected) error(e);
      }
    };
    $('cutVoiceOff').onclick = () => {
      opt.voice = null;
      state.voiceName = '';
      recalc();
    };
    $('cutBuild').onclick = () => prepare(false);
    $('cutTotals').onclick = () => {
      $('cutPicks').scrollIntoView({ block: 'start' });
      $('cutAuto').focus({ preventScroll: true });
    };
    $('cutOptions').onclick = () => {
      $('cutSettingsPanel').scrollIntoView({ block: 'center' });
      $('cutPace').focus({ preventScroll: true });
    };
    $('cutOnly').onclick = () => prepare(true);
    $('cutListOnly').onclick = () => {
      if (plan) plain(editList(plan), 'Gapframe-cuts.json', 'application/json');
    };
  }
  function prepare(only) {
    if (job || (!only && !plan)) return;
    halt();
    const events = chosen();
    const shots = events.map((ev) => ev.shot);
    const context = state.context;
    const pending = context && state.opt.hud ? shots.filter((s) => !s.telemetry?.length) : [];
    function ready(missing) {
      if (missing)
        notice = t(
          '部分遥测缺失。动画将标明缺测。',
          'Some car readings are missing and will be marked.'
        );
      if (only)
        return sendAnimations(
          shots.map((s) => paceShot(s, state.opt.pace)),
          state.opt.hud,
          context
        );
      if (pending.length) {
        for (const ev of events) {
          const updated = cuePoints(ev.shot, state.field);
          // Respect an explicit cut or a matched preview. Telemetry may refine
          // a crossing into a stop, but never move an available shot out of range.
          ev.points = ev.points.map((old, i) => {
            const x = updated[i];
            if (!x || x.kind !== 'box' || Object.keys(ev.trims[i] || {}).length) return old;
            const ms = videoAt(x.at, state.sync);
            return ms < 0 || ms >= state.media.duration ? old : x;
          });
        }
        mount();
      }
      if (plan) render(plan);
    }
    if (!pending.length) return ready(false);
    loadHud({ tr: t, modal, shots: pending, context, ready, back: mount });
  }
  async function render(programme) {
    const opt = { ...state.opt };
    const sig = start(t('正在剪辑录像', 'Building your edit'));
    const progress = (fraction, phase) => {
      if (!open() || sig.aborted) return;
      $('cutProgress').value = fraction;
      const label =
        {
          audio: t('整理原声', 'Mixing audio'),
          animation: t('绘制动画', 'Rendering animation'),
          footage: t('剪辑原片', 'Cutting footage'),
        }[phase] || t('封装视频', 'Encoding video');
      $('cutWorking').textContent =
        label + '  ·  ' + Math.round(100 * fraction) + '%   /   ' + seconds(programme.frames);
    };
    try {
      const result = await renderCut(state.media, painter, programme, opt, progress, sig);
      if (sig.aborted || !open()) return;
      idle();
      discardResult();
      rendered = URL.createObjectURL(result.blob);
      $('cutForm').hidden = true;
      const done = $('cutDone');
      done.innerHTML = resultView(programme, opt, result, t);
      done.hidden = false;
      const film = $('cutResult');
      film.onerror = () => {
        if (!film.isConnected) return;
        $('cutNoPreview').hidden = false;
        for (const item of $('cutChapters').children) item.disabled = true;
      };
      film.src = rendered;
      const base = 'Gapframe-' + (opt.tall ? '9x16' : '16x9') + '-edit';
      const chapters = $('cutChapters'),
        chips = [...chapters.children];
      let marked = -1;
      const markChapter = (index) => {
        if (index === marked || !chips[index] || !film.isConnected) return;
        marked = index;
        chips.forEach((el, i) => el.setAttribute('aria-current', String(i === index)));
        // Reveal the current chip horizontally without scrolling the dialog.
        const bar = chapters.getBoundingClientRect(),
          chip = chips[index].getBoundingClientRect();
        if (chip.left < bar.left) chapters.scrollLeft += chip.left - bar.left - 4;
        else if (chip.right > bar.right) chapters.scrollLeft += chip.right - bar.right + 4;
      };
      chapters.onclick = (e) => {
        const item = e.target.closest('[data-block]');
        if (!item) return;
        const index = +item.dataset.block;
        // Setting currentTime alone preserves both play and pause. Starting a
        // new play request here races the user's next tap on native controls.
        film.currentTime = programme.blocks[index].start / fps;
        markChapter(index);
      };
      film.ontimeupdate = film.onseeked = () => {
        const frame = Math.floor(film.currentTime * fps + 1e-4);
        markChapter(programme.blocks.findLastIndex((b) => b.start <= frame));
      };
      markChapter(0);
      $('cutAdjust').onclick = () => {
        discardResult();
        done.hidden = true;
        done.replaceChildren();
        $('cutForm').hidden = false;
        $('pop').scrollTop = 0;
      };
      $('cutSrt').onclick = () => plain(cutCaptions(programme, opt.lang), base + '.srt');
      $('cutList').onclick = () => plain(editList(programme), base + '.json', 'application/json');
      $('cutSave').onclick = () => save(result.blob, base + '.' + result.ext);
      $('pop').scrollTop = 0;
    } catch (e) {
      if (!sig.aborted && open()) {
        idle();
        error(e);
      }
    }
  }

  async function demo() {
    const signal = start(t('准备模拟录像', 'Preparing sample footage'));
    try {
      const { sampleRecording, practiceRace } = await import('./cut-sample.mjs');
      const file = await sampleRecording(painter, signal, (x) => {
        if (!signal.aborted) $('cutProgress').value = x;
      });
      if (signal.aborted || !open()) return;
      const media = await openRecording(file);
      if (signal.aborted || !open()) {
        media.dispose();
        return;
      }
      dropMedia();
      state.raw = null;
      takeRace({ raw: practiceRace(), complete: true });
      state.media = media;
      state.sync = { offset: 8000 };
      state.playhead = 8000;
      state.aligned = true;
      clockNote = t('模拟赛 · 已对时', 'Simulation · aligned');
      state.opt.audio = media.audio.length ? 0 : -1;
      state.opt.hud = true;
      state.opt.tall = false;
      state.category = 'all';
      state.driver = '';
      state.chosen.clear();
      job = null;
      mount();
    } catch (e) {
      if (!signal.aborted) {
        idle();
        error(e);
      }
    }
  }

  function mount() {
    const lang = language();
    state.opt.lang = lang;
    discardResult();
    modal(t('录像剪辑', 'Cut race footage'), cutView({ ...state, lang }, t));
    $('cutCancel').onclick = () => {
      job?.abort();
      idle();
    };
    for (const [button, id, handle] of [
      ['cutFile', 'cutChoose', linkFile],
      ['cutImport', 'cutSelectTiming', linkTiming],
    ]) {
      const input = $(id);
      $(button).onclick = () => input.click();
      input.onchange = () => {
        const file = input.files[0];
        input.value = '';
        if (file) handle(file);
      };
    }
    const drop = $('cutDrop');
    drop.ondragover = (e) => {
      e.preventDefault();
      e.stopPropagation();
      drop.classList.add('drag');
    };
    drop.ondragleave = () => drop.classList.remove('drag');
    drop.ondrop = (e) => {
      e.preventDefault();
      e.stopPropagation();
      drop.classList.remove('drag');
      const file = e.dataTransfer.files[0];
      if (file) linkFile(file);
    };
    $('cutRace').onclick = archive;
    if ($('cutSample'))
      $('cutSample').onclick = () => {
        halt();
        takeRace({ raw: makeStintRace() });
        mount();
      };
    if ($('cutDemo')) $('cutDemo').onclick = demo;
    if (state.media) {
      $('cutRemove').onclick = () => {
        dropMedia();
        state.chosen.clear();
        mount();
      };
      bindClock();
    }
    updateWindows();
    if (state.field) {
      if (!active()) {
        const initial =
          state.events.find((e) => e.windows.length && state.chosen.has(e.id)) ||
          state.events.find((e) => e.windows.length) ||
          state.events[0];
        state.focus = initial?.id;
        state.beat = initial?.windows[0]?.points[0].index || 0;
      }
      bindCases();
    }
    if (state.field && state.media) bindOptions();
    refresh();
  }
  return function show(spec, file) {
    if (job) return;
    if (spec) takeRace(spec);
    mount();
    if (file) linkFile(file);
  };
}
