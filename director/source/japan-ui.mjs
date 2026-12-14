import { archive, message, scope } from './archive-ui.mjs';
import { normalizeHistory } from './history.mjs';
import { fps, stamp, sourceTag } from './events.mjs';
import { mixSound, score, hz } from './sound.mjs';
import { renderMovie, save } from './encode.mjs';
import { storyFrame, headline } from './japan-frame.mjs';
import { offlineJapan, japanRace, storyFor, storyCues, storyJump, seconds, stopTime } from './japan.mjs';

const $ = (id) => document.getElementById(id);
const all = (q) => [...$('storyDesk').querySelectorAll(q)];
const clock = (f) => '0:' + String(Math.floor(f / fps)).padStart(2, '0');
const question = (t, box = true) =>
  box
    ? t('早进站，换胎也更快，\n为什么没反超？', 'Earlier stop, faster service. Why no pass?')
    : t('早进站一圈，能追回差距吗？', 'Can an earlier stop close the gap?');

function template(t, svg) {
  const nodes = [t('进站前', 'Before'), t('两次进站', 'Pit stops'), t('双方停完', 'After')];
  return `<section id="storyDesk">
 <div id="storyIntro">
   <div class="storyHero">
    <svg viewBox="0 0 500 320" fill="none" aria-hidden="true">
     <defs><pattern id="storyGrid" x="0" y="0" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" stroke="#aac4ce" opacity=".16"/></pattern></defs>
     <path fill="url(#storyGrid)" d="M0 0h500v320H0z"/>
     <g transform="rotate(-34 280 140)" stroke-linecap="round">
     <path d="M-46 140H600" stroke="#b4bac5" opacity=".19" stroke-width="82"/>
     <path d="M-46 93H600M-46 187H600" stroke="#becbd4" opacity=".32" stroke-width="2"/>
     <path d="M-46 140H627" stroke="#9ca2b1" stroke-width="2" stroke-dasharray="13 14" opacity=".3"/>
     <path d="M-16 123H645" stroke="#e4eafe" stroke-width="3"/>
     <path d="M-16 157H65C139 157 121 229 195 229H329C405 229 377 157 470 157H653" stroke="#ff8b4d" stroke-width="4"/>
     <g stroke-width="10"><path stroke="#e4eafe" d="M331 123H369"/><path stroke="#ff8b4d" d="M196 229H234"/></g>
     <g stroke-width="6" stroke="#121920"><path d="M337 113H340M361 113H364M337 133H340M361 133H364M202 219H205M227 219H230M202 239H205M227 239H230"/></g>
     </g>
    </svg>
    <div class="storyIssue">JAPAN 2025  <i></i>  PIA × NOR</div>
    <h3>${question(t)}</h3>
    <p>${t('25 秒看完两次进站。选一位车手，拖动时间轴，比较进站前后的差距。', 'Watch both stops in 25 seconds. Pick a driver and compare the gaps before and after the stops.')}</p>
   </div>
   <div class="storyConnect">
    <button class="primary" id="storyLoad">${t('载入日本站计时', 'Load Japanese GP timing')}  →</button>
    <button id="storyOffline">${t('看 25 秒离线案例', 'Watch offline · 25 s')}</button>
    <button id="storyCancel" hidden>${t('取消', 'Cancel')}</button>
    <span role="status" id="storyMessage"></span>
    <small>${t('点击后匿名读取 OpenF1 历史正赛计时，无需录像。画面为计时重建，线路为示意。', 'Loads archived OpenF1 race timing on request. No recording needed. Reconstructed animation with illustrative paths.')}</small>
   </div>
 </div>
 <div id="storyPlayer" hidden>
 <div class="storyLayout">
  <div class="storyLeft">
   <canvas id="storyFilm" width="1280" height="720" aria-hidden="true"></canvas>
   <div class="storyTransport">
    <button id="storyPlay" aria-label="${t('播放', 'Play')}">${svg('play')}</button>
    <button id="storyReplay" aria-label="${t('重播', 'Replay')}" title="${t('重播', 'Replay')}">${svg('replay')}</button>
    <input id="storySeek" type="range" min="0" max="599" step="1" value="0" aria-label="${t('片段时间', 'Film position')}"/>
    <output id="storyTime">0:00 / 0:25</output>
    <button id="storySound" aria-pressed="true" aria-label="${t('音效', 'Sound')}">${svg('sound')}</button>
   </div>
   <nav class="storyNodes" aria-label="${t('三段攻防', 'Chapters')}">
   ${nodes.map((label, i) => `<button data-chapter="${i}"><i>0${i + 1}</i>${label}</button>`).join('')}
   </nav>
   <p id="storyCaption"></p>
   <div id="caseDesk" hidden>
    <button class="primary" id="storyEdit">${t('打开这段编辑工程', 'Edit this story')}</button>
    <div id="caseForm" hidden>
     <label for="caseCue">${t('选择字幕段落', 'Caption segment')}</label>
     <select id="caseCue"></select>
     <input id="caseText" type="text" maxlength="90" aria-label="${t('字幕内容', 'Caption text')}"/>
     <div class="storyActions">
      <button id="caseReset">${t('还原本句', 'Reset line')}</button>
      <button id="caseSave">${t('保存案例工程', 'Save story')}</button>
      <button id="caseOpen">${t('重开工程', 'Load story')}</button>
      <input id="caseFile" type="file" accept=".json" hidden/>
     </div>
     <small>${t('工程保留六段字幕、焦点车手和声音设置。计时锁定，影片和 SRT 使用当前字幕。', 'Saves six captions, focus and sound. Timing stays fixed. Film and SRT use these captions.')}</small>
     <span id="caseStatus" role="status"></span>
    </div>
   </div>
  </div>
  <div class="storyRight">
   <div class="storyIssue">SUZUKA  <i></i>  2025  <span id="storyLap"></span></div>
   <h3 id="storyTitle"></h3>
   <div class="storyFocus" role="group" aria-label="${t('焦点车手', 'Focus driver')}">
   ${japanRace.pair.map(([code, n], i) => `<button data-focus="${i}" aria-pressed="${i === 0}">${code} <small>#${n}</small></button>`).join('')}
   </div>
   <div id="storyMetric"><div><b id="storyLabel"></b><span id="storyDetail"></span></div><strong id="storyValue"></strong></div>
   <div id="storyStops">
   <table>
   <thead><tr><th>${t('进站圈', 'Pit lap')}</th><th>${t('静止换胎', 'Stopped')}</th><th>${t('车道行驶', 'Transit')}</th><th>${t('过站总计', 'Lane total')}</th></tr></thead>
   <tbody></tbody>
   </table></div>
   <p class="storyMicro">${t('单位为秒。过站总计包含静止换胎和车道行驶。', 'Seconds. Lane total includes service and transit.')}</p>
   <p id="storyWhy"></p>
  </div>
 </div>
 <div class="storyBase">
   <div>
    <b>OpenF1  ·  10006  ·  <span id="caseSource"></span>  ${t('真实计时重建，线路示意', 'Timing reconstruction, illustrative paths')}</b>
    <p>${t('比较同圈过线时刻，配色用来区分两车。单凭计时无法断定交通或轮胎的影响。', 'Colours distinguish the drivers. Same-lap crossings cannot isolate traffic or tyre effects.')}</p>
   </div>
   <div class="storyActions">
   <button id="storySrt">SRT ↓</button>
   <button id="storySave">${t('导出 25 秒影片', 'Export 25 s film')} ↓</button>
   <button id="storyAbort" hidden>${t('取消导出', 'Cancel export')}</button>
   </div>
 </div>
 <div id="storyReport" role="status" hidden></div>
 </div></section>`;
}

export function openJapan({ tr: t, lang, svg, modal, painter, mode }) {
  modal(t('日本站 · 早停攻防', 'Japanese GP · The undercut'), template(t, svg));
  const view = scope('storyDesk'),
    load = $('storyLoad'),
    intro = $('storyIntro'),
    player = $('storyPlayer'),
    msg = $('storyMessage'),
    cancel = $('storyCancel'),
    pop = $('pop');
  let refresh = false;
  function reset() {
    view.cancel();
    cancel.hidden = true;
    load.disabled = false;
    load.hidden = false;
    msg.textContent = '';
    load.focus({ preventScroll: true });
  }
  cancel.onclick = reset;
  function offline(edit) {
    const signal = view.start();
    intro.hidden = true;
    player.hidden = false;
    $('caseDesk').hidden = false;
    $('caseSource').textContent = t('离线摘要 · L19 / L22 · ', 'Offline summary · L19 / L22 · ');
    setup(offlineJapan(), { painter, view, t, lang, svg, signal, edit });
    pop.scrollTop = 0;
  }
  $('storyOffline').onclick = () => offline(false);
  if (mode === 'watch' || mode === 'edit') offline(mode === 'edit');
  load.onclick = async () => {
    const signal = view.start();
    const status = (s) => {
      if (view.active(signal)) msg.textContent = s;
    };
    load.hidden = true;
    cancel.hidden = false;
    status(t('正在读取正赛赛历…', 'Loading the calendar…'));
    try {
      const client = archive();
      const event = (await client.races(japanRace.year, { signal, refresh })).find(
        (r) => r.session_key === japanRace.session && r.country_name === 'Japan'
      );
      if (!view.active(signal)) return;
      if (!event) throw Object.assign(Error('Race unavailable'), { code: 'story' });
      const data = await client.timing(event, {
        signal,
        refresh,
        progress: (k, i, n) =>
          status(
            k === 'wait'
              ? t('等待请求额度 ', 'Waiting for quota · ') + i + ' s'
              : t('核对正赛计时 ', 'Checking race timing ') + i + ' / ' + n
          ),
      });
      if (!view.active(signal)) return;
      refresh = true;
      const s = storyFor({ event, ...normalizeHistory(event, data) });
      player.hidden = false;
      setup(s, { painter, view, t, lang, svg, signal });
      intro.hidden = true;
      msg.textContent = '';
      pop.scrollTop = 0;
      $('storyPlay').focus({ preventScroll: true });
    } catch (e) {
      if (!view.active(signal)) return;
      player.hidden = true;
      cancel.hidden = true;
      if (['story', 'empty', 'invalid'].includes(e.code)) refresh = true;
      load.textContent = t('重新读取', 'Retry');
      view.retry(load, e);
      status(
        e.code === 'story'
          ? t(
              '缺少可核对的同一轮进站计时，暂时无法重建这段攻防。',
              'Matching stops or crossing times are unavailable. This story cannot be verified.'
            )
          : message(e, t)
      );
    }
  };
}

function setup(s, { painter, view, t, lang, svg, signal, edit }) {
  const cn = lang === 'zh',
    player = $('storyPlayer'),
    seek = $('storySeek'),
    play = $('storyPlay'),
    surface = $('storyFilm'),
    g = surface.getContext('2d'),
    cues = storyCues(s, lang),
    output = $('storyReport');
  let frame = 0,
    focus = 0,
    raf,
    playing = false,
    origin = 0,
    muted = false,
    controller,
    node,
    audio,
    buffer,
    previous = '';
  const drivers = all('[data-focus]'),
    chapters = all('[data-chapter]');
  const time = () => clock(frame === s.frames - 1 ? s.frames : frame);
  const show = (text) => {
    output.hidden = !text;
    output.textContent = text;
  };
  function update() {
    if (!view.active(signal)) return;
    const x = storyFrame(g, painter, s, frame, focus, lang, cues),
      h = headline(x, cn);
    seek.value = String(frame);
    $('storyTime').textContent = time() + ' / 0:25';
    seek.setAttribute('aria-valuetext', time() + ' / 0:25 · L' + x.lap);
    const key = focus + ':' + x.phase;
    if (previous === key) return;
    previous = key;
    if (edit !== undefined) {
      $('caseCue').selectedIndex = x.phase;
      $('caseText').value = cues[x.phase].text;
    }
    player.dataset.phase = String(x.phase);
    player.style.setProperty('--focused', focus === 0 ? '#ffa052' : '#c9d8ff');
    drivers.forEach((button, i) => button.setAttribute('aria-pressed', String(focus === i)));
    chapters.forEach((button, i) => button.setAttribute('aria-current', String(x.chapter === i)));
    $('storyTitle').textContent = question(t, x.boxEdge != null);
    $('storyCaption').textContent = cues[x.phase].text;
    $('storyLap').textContent =
      x.active === null ? 'L' + x.lap : x.drivers[x.active].code + ' · L' + x.lap;
    $('storyLabel').textContent = h.name + '  ' + h.label;
    $('storyValue').textContent = h.value + (h.unit ? ' ' + h.unit : '');
    $('storyDetail').textContent = h.detail;
    const body = $('storyStops').querySelector('tbody');
    body.replaceChildren(
      ...x.drivers.map((d, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('focused', i === focus);
        for (const [j, v] of [
          d.code + ' L' + d.lap,
          stopTime(d),
          seconds(d.transit),
          seconds(d.lane),
        ].entries()) {
          const cell = document.createElement(j ? 'td' : 'th');
          cell.textContent = v;
          row.append(cell);
        }
        return row;
      })
    );
    const lead = seconds(x.initial),
      after = seconds(x.after),
      delta = seconds(x.closing),
      a = x.drivers[0],
      b = x.drivers[1],
      edge = seconds(Math.abs(x.laneEdge));
    const explanation = [
      t(
        `进站前一圈，${a.code} 要抹掉 ${lead} 秒，才能追平 ${b.code}。`,
        `${a.code} needs ${lead} s just to draw level with ${b.code}.`
      ),
      x.index === 0
        ? t(
            `${a.code} 先停。切换到 ${b.code} 后点「两次进站」，就能跳到他的停车点。`,
            `${a.code} stops first. Select ${b.code} and tap Pit stops to jump to his stop.`
          )
        : t(
            `此刻 ${a.code} 在换胎。点「两次进站」跳到 ${b.code} 的进站圈。`,
            `${a.code} is pitting. Tap Pit stops to jump to ${b.code}’s stop.`
          ),
      t(
        '一辆车已承担进站损失，另一辆尚未完全计入。等双方都停完再比。',
        'Only one stop is fully reflected at this line. Wait until both are through.'
      ),
      x.boxEdge == null
        ? t(
            '缺少静止计时，只比较两车的过站总计。',
            'Stationary time unavailable. Compare lane totals only.'
          )
        : t(
            `${a.code} 静止换胎快 ${seconds(x.boxEdge)} 秒。进出维修区也要花时间。`,
            `${a.code} spent ${seconds(x.boxEdge)} s less at rest. Entry and exit time also count.`
          ),
      x.laneEdge === 0
        ? t('两车过站总计相同。', 'Their pit lane totals are equal.')
        : t(
            `算上车道行驶，${x.laneEdge > 0 ? x.focus.code : x.other.code} 整段过站快 ${edge} 秒。`,
            `Including transit, ${x.laneEdge > 0 ? x.focus.code : x.other.code} spent ${edge} s less in the pit lane.`
          ),
      x.closing > 0
        ? t(
            `${lead} 秒的差距只追回 ${delta} 秒，还剩 ${after} 秒。${b.code} 守住了位置。`,
            `${a.code} closed ${delta} of ${lead} s. That left ${b.code} ${after} s ahead.`
          )
        : t(`${b.code} 仍领先 ${after} 秒。`, `${b.code} still leads by ${after} s.`),
    ];
    $('storyWhy').textContent = explanation[x.phase];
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
  function startAudio() {
    stopAudio();
    if (muted || !playing) return;
    try {
      audio ??= new AudioContext();
      audio.resume().catch(() => {});
      if (!buffer) {
        const pcm = score(s);
        buffer = audio.createBuffer(1, pcm.length, hz);
        buffer.copyToChannel(pcm, 0);
      }
      node = audio.createBufferSource();
      node.buffer = buffer;
      node.connect(audio.destination);
      node.start(0, frame / fps);
    } catch {
      muted = true;
      soundIcon();
    }
  }
  function soundIcon() {
    $('storySound').innerHTML = svg(muted ? 'muted' : 'sound');
    $('storySound').setAttribute('aria-pressed', String(!muted));
  }
  function icon() {
    const end = frame === s.frames - 1;
    play.innerHTML = svg(playing ? 'pause' : end ? 'replay' : 'play');
    play.setAttribute(
      'aria-label',
      playing ? t('暂停', 'Pause') : end ? t('重播', 'Replay') : t('播放', 'Play')
    );
    player.dataset.playing = String(playing);
  }
  function pause() {
    playing = false;
    cancelAnimationFrame(raf);
    stopAudio();
    icon();
  }
  function tick(now) {
    if (!playing || !view.active(signal)) return;
    const f = Math.floor((Math.max(0, now - origin) * fps) / 1000);
    const next = Math.min(f, s.frames - 1);
    if (frame !== next) {
      frame = next;
      update();
    }
    if (f >= s.frames) return pause();
    raf = requestAnimationFrame(tick);
  }
  function move(f) {
    pause();
    frame = f;
    update();
    icon();
  }
  function start(replay = false) {
    if (replay || frame >= s.frames - 1) move(0);
    playing = true;
    icon();
    startAudio();
    origin = performance.now() - (frame * 1000) / fps;
    raf = requestAnimationFrame(tick);
  }
  play.onclick = () => (playing ? pause() : start());
  $('storyReplay').onclick = () => start(true);
  $('storySound').onclick = () => {
    muted = !muted;
    soundIcon();
    startAudio();
  };
  drivers.forEach(
    (btn, i) =>
      (btn.onclick = () => {
        focus = i;
        update();
      })
  );
  chapters.forEach((btn, i) => (btn.onclick = () => move(storyJump(s, i, focus))));
  seek.onpointerdown = pause;
  seek.oninput = () => move(+seek.value);
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) pause();
    },
    { signal }
  );
  signal.addEventListener(
    'abort',
    () => {
      playing = false;
      cancelAnimationFrame(raf);
      stopAudio();
      audio?.close().catch(() => {});
      controller?.abort();
    },
    { once: true }
  );
  $('storySrt').onclick = () => {
    const text =
      cues
        .map(({ from, to, text }, i) =>
          [i + 1, stamp(from) + ' --> ' + stamp(to), (i ? '' : sourceTag(s, lang)) + text].join('\n')
        )
        .join('\n\n') + '\n';
    save(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'Gapframe-Suzuka-' + lang + '.srt');
  };
  $('storyAbort').onclick = () => controller?.abort();
  $('storySave').onclick = async () => {
    if (controller) return;
    if (!globalThis.VideoEncoder)
      return show(
        t(
          '此浏览器无法编码视频，可以使用字幕或在桌面 Chrome 导出。',
          'Video encoding unavailable. Download SRT or export in desktop Chrome.'
        )
      );
    pause();
    const work = new AbortController(),
      selected = focus;
    controller = work;
    const lock = (b) => {
      for (const el of all('button,input,select')) if (el.id !== 'storyAbort') el.disabled = b;
      $('storyAbort').hidden = !b;
      $('storySave').hidden = b;
    };
    lock(true);
    const progress = (p) => show(t('正在本机导出 ', 'Rendering locally ') + Math.round(p * 100) + '%');
    try {
      progress(0);
      const result = await renderMovie(
        { tall: false, quick: false },
        s.frames,
        mixSound([s], !muted),
        (ctx, f) => storyFrame(ctx, painter, s, f, selected, lang, cues),
        progress,
        work.signal
      );
      if (!view.active(signal) || work.signal.aborted) return;
      save(result.blob, 'Gapframe-Suzuka-' + s.names[selected] + '-' + lang + '.' + result.ext);
      show(
        result.fallback
          ? t('已导出 MOV 无损音轨。', 'Exported MOV with PCM audio.')
          : t('已生成 25 秒影片。', '25-second film ready.')
      );
    } catch (e) {
      if (view.active(signal))
        show(
          work.signal.aborted
            ? t('导出已取消。', 'Export cancelled.')
            : t(
                '编码失败，请尝试桌面 Chrome，或下载字幕。',
                'Encoding failed. Try desktop Chrome or download subtitles.'
              )
        );
    } finally {
      controller = null;
      if (view.active(signal)) lock(false);
    }
  };
  if (edit !== undefined) {
    const select = $('caseCue'), input = $('caseText'), file = $('caseFile');
    const originals = cues.map((cue) => cue.text);
    cues.forEach(({ from, to }, i) =>
      select.add(new Option(`${i + 1}   ·   ${from / fps} – ${to / fps} s`, i))
    );
    const valid = (v) => typeof v === 'string' && v.trim() && v.length <= 90 && !/[\r\n]/.test(v) && !v.includes('-->');
    const status = (msg) => { $('caseStatus').textContent = msg; };
    const refresh = () => {
      previous = '';
      move(frame);
      soundIcon();
      status('');
    };
    $('storyEdit').onclick = () => {
      pause();
      $('storyEdit').hidden = true;
      $('caseForm').hidden = false;
      select.focus({ preventScroll: true });
    };
    select.onfocus = pause;
    select.onchange = () => move(cues[select.selectedIndex].from);
    input.onfocus = pause;
    input.oninput = () => {
      pause();
      const cue = cues[select.selectedIndex];
      if (!valid(input.value)) {
        status(t('请输入非空单行字幕，不能含 -->。仍使用上一句。', 'Enter a nonempty line without -->. Previous text retained.'));
        return;
      }
      status('');
      cue.text = input.value;
      $('storyCaption').textContent = cue.text;
      update();
    };
    input.onblur = () => { input.value = cues[select.selectedIndex].text; };
    $('caseReset').onclick = () => {
      cues[select.selectedIndex].text = originals[select.selectedIndex];
      refresh();
    };
    const format = 'gapframe-suzuka-10006-v1';
    $('caseSave').onclick = () => {
      const data = { format, lang, focus, muted, frame, captions: cues.map(c => c.text) };
      save(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'Suzuka-' + lang + '.story.json');
    };
    $('caseOpen').onclick = () => { pause(); file.click(); };
    file.onchange = async () => {
      const f = file.files[0];
      file.value = '';
      if (!f) return;
      try {
        if (f.size > 16384) throw Error();
        const data = JSON.parse(await f.text());
        if (!view.active(signal) || controller) return;
        if (data?.format !== format || data.lang !== lang || ![0, 1].includes(data.focus) ||
            typeof data.muted !== 'boolean' || !Number.isInteger(data.frame) ||
            data.frame < 0 || data.frame >= s.frames || !Array.isArray(data.captions) ||
            data.captions.length !== cues.length || !data.captions.every(valid)) throw Error();
        focus = data.focus;
        muted = data.muted;
        frame = data.frame;
        cues.forEach((cue, i) => { cue.text = data.captions[i]; });
        refresh();
        status(t('已恢复案例工程。', 'Story restored.'));
      } catch {
        if (view.active(signal)) status(t('请选择同语言的日本站案例工程。', 'Choose a Suzuka story in this language.'));
      }
    };
  }
  update();
  icon();
  if (edit) $('storyEdit').click();
  if (edit === false) {
    muted = true;
    soundIcon();
    start();
  }
}
