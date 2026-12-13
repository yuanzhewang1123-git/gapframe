import practicePoster from '../../media/previews/Practice.webp';
import { clockText, pointName } from './cuts.mjs';
import { findingTitle, findingLine } from './findings.mjs';
import { fps } from './events.mjs';

export const escapeText = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const esc = escapeText;
const clipIcon =
  '<svg viewBox="0 0 32 28" width="32" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="28" height="21" rx="4"/><path d="M2 10h28M7 4l4 6m4-6 4 6m4-6 4 6M14 14l6 3.5-6 3.5z"/></svg>';
const trimIcon =
  '<svg aria-hidden="true" width="23" height="18" fill="none" viewBox="0 0 24 20" stroke="currentColor" stroke-width="1.7"><path d="M1 1h5v18H1M23 1h-5v18h5M9 10h6"/></svg>';
export const seconds = (f) => Number((f / fps).toFixed(2)) + ' s';
export function paceChoices(t) {
  return `<option value="steady">${t('舒缓 · 0.8×', 'Relaxed · 0.8×')}</option><option value="explain">${t('慢讲 · 0.67×', 'Explainer · 0.67×')}</option><option value="original">${t('原速 · 1×', 'Original · 1×')}</option>`;
}
const check = (id, label, on = true) =>
  `<label class="toggle"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}/>${label}</label>`;

export function cutView({ media, field, opt, lang, origin, local, sampleName }, t) {
  const ready = !!(media && field);
  const name = field ? (field.year ? field.year + ' · ' : '') + field.title : '';
  const role = origin ? 'OpenF1' : local ? t('本机计时', 'Timing file') : t('模拟赛', 'Simulation');
  const linked = `<div class="cutLoaded">
 <strong>${esc(media?.name || '')}</strong><span class="cutMono">${media ? clockText(media.duration, true) + ' · ' + media.width + ' × ' + media.height : ''}</span></div>`;
  return `<div id="cutDesk" class="${ready ? 'isReady' : 'isSetup'}">
  <div id="cutError" role="alert" hidden></div>
  <div id="cutForm">
   <div class="cutSteps">
     <section class="cutStart" id="cutDrop">
       <div class="cutTag"><b>01</b> ${t('比赛录像', 'Recording')} ${media ? '<i>✓</i>' : ''}</div>
       ${
         media
           ? linked
           : `<div class="cutLead">${clipIcon}<h3>${t('把比赛录像拖到这里', 'Drop a race recording here')}</h3></div>
       <p>${t('可用完整比赛或片段。推荐 MP4 / H.264，也可尝试 MOV 和 WebM。', 'A full race or an extract. H.264 MP4 works best. MOV and WebM depend on your browser.')}</p>`
       }
       <div class="cutBtns"><button id="cutFile" class="${media ? '' : 'primary'}">${media ? t('换录像', 'Replace') : t('选择录像', 'Choose video')}</button>
       ${media ? `<button id="cutRemove">${t('移除', 'Remove')}</button>` : ''}</div>
       <input id="cutChoose" type="file" accept="video/mp4,video/quicktime,video/webm,video/x-matroska,.mp4,.mov,.m4v,.webm,.mkv" hidden/>
     </section>
     <section class="cutStart">
       <div class="cutTag"><b>02</b> ${t('对应比赛', 'Match the race')} ${field ? '<i>✓</i>' : ''}</div>
       ${
         field
           ? `<div class="cutLoaded"><strong>${esc(name)}</strong><span>${esc(role)} · ${field.laps} ${t('圈', 'laps')}</span></div>`
           : `<div class="cutLead">${trimIcon}<h3>${t('用计时找到关键镜头', 'Find moments from timing')}</h3></div><p>${t('选年份和分站，或导入这场录像的计时。按比赛时钟标出超车、缠斗和进站。', 'Choose the year and race or load matching timing. Get markers for passes, battles and stops.')}</p>`
       }
       <div class="cutBtns"><button id="cutRace" class="cutMint">${field ? t('换分站', 'Change race') : t('选择真实比赛', 'Choose a race')}</button><button id="cutImport">${t('导入计时', 'Import timing')}</button>
       ${field ? '' : `<button id="cutSample">${t('模拟计时', 'Sample timing')}</button>`}</div>
       <input id="cutSelectTiming" type="file" accept=".csv,.race.json,.json" hidden/>
     </section>
   </div>
   ${
     !ready && !media && !field
       ? `<div class="cutWelcome">
     <img class="cutPoster" src="${practicePoster}" alt="" />
     <div><div class="cutTag">${t('还没有录像？', 'No recording handy?')}</div>
     <h3>${t('试剪一次早停和一次反击', 'Try a pit call and a counterattack')}</h3>
     <p>${t('用内置的模拟录像和计时走完选片、插入动画、导出。', 'Practise with a fictional recording and matching timing. Choose moments, insert animations and export.')}</p></div>
     <button id="cutDemo" class="alt">▶　${t('试剪模拟录像', 'Try sample footage')}</button>
   </div>`
       : ''
   }
   <div class="cutColumns">
    <section class="cutLeft">
    ${
      media
        ? `<div class="cutMonitor"><video id="cutSource" controls playsinline preload="metadata" aria-label="${t('原录像', 'Source recording')}"></video></div>
      <div class="cutTransport">
      <button id="cutPlay" class="cutMint" disabled>▶　${t('看这段', 'Preview trim')}</button>
      <button id="cutPrev" aria-label="${t('后退一秒', 'Back one second')}">−1 s</button><button id="cutNext" aria-label="${t('前进一秒', 'Forward one second')}">+1 s</button>
      <span id="cutNow" class="cutMono"></span>
      </div>
      <div class="cutClock">
      <div class="cutFlex"><label for="cutOffset">${t('发车在录像中的时间', 'Lights out in the video')}</label><span id="cutSyncLabel"></span></div>
      <div class="cutBtns">
       <input id="cutOffset" type="text" autocomplete="off" spellcheck="false" placeholder="00:00:00.000"/>
       <button id="cutSync">${t('应用', 'Apply')}</button>
       <button id="cutZero" class="cutMint">${t('当前帧是发车', 'Set start here')}</button>
      </div>
      <p id="cutSyncHint"></p>
      <details id="cutMoreClock"><summary>${t('自动找灯、按圈对齐与剪切点校准', 'Find lights, sync by lap or handle a break')}</summary>
       <div class="cutBtns"><button id="cutLights">${t('从当前帧找五灯熄灭', 'Find lights from here')}</button><button id="cutUseLights" hidden></button>
       <button id="cutDate" hidden></button></div>
       <p>${t('导入时尝试检查开头 45 秒。手动查找检查接下来的两分钟。找到候选后先在画面上核实。中途开始的录像可以填负时间，也可通过下方过线点校准。', 'Auto-checks the opening 45 seconds. Manual search covers the next two minutes. Verify the suggested start. For an extract use a negative offset or match a crossing below.')}</p>
       ${
         !field
           ? ''
           : `<div class="cutBtns">
        <select id="cutMatch" aria-label="${t('对齐依据', 'Sync reference')}"><option value="line">${t('过线', 'Crossing')}</option><option value="point">${t('选中的事件', 'Active marker')}</option></select>
        <select id="cutCar" aria-label="${t('车手', 'Driver')}">${field.drivers.map((d) => `<option>${esc(d.code)}</option>`).join('')}</select>
        <select id="cutLap" aria-label="${t('过线圈', 'Completed lap')}"></select>
       </div>
       <div class="cutBtns"><button id="cutAnchor">${t('对齐到当前帧', 'Match to playhead')}</button>
       <button id="cutSection">${t('仅从这里向后校准', 'Sync from here on')}</button></div>
       <p id="cutAnchors"></p>`
       }
      </details></div>
      <div id="cutInspector"></div>`
        : !field
          ? ''
          : `<p>${t('先浏览候选。载入录像后可核对画面并勾选片段。', 'Browse the candidates. Link a video to review and select footage.')}</p>`
    }
    </section>
    ${
      !field
        ? ''
        : `<section class="cutRight" id="cutPicks">
     <div class="cutFlex"><div class="cutTag"><b>03</b> ${t('选择片段', 'Select moments')}</div>
       <div class="cutBtns"><button id="cutAuto">${t('推荐三段', 'Suggest 3')}</button><button id="cutClear">${t('清空', 'Clear')}</button></div>
     </div>
     <div class="cutFilters"><div id="cutCats"></div>
     <select id="cutDriver" aria-label="${t('筛选车手', 'Filter driver')}"><option value="">${t('全部车手', 'All drivers')}</option>${field.drivers
       .map((d) => d.code)
       .sort()
       .map((d) => `<option>${esc(d)}</option>`)
       .join('')}</select></div>
     <div id="cutCoverage"></div>
     <div id="cutRows"></div>
     <p class="cutNote">${t('按计时定位，请核实转播是否拍到该车。仅显示可剪辑的事件，停站错位和证据不足的记录保留在赛况识别里。', 'Timing locates the moment. Check that the car is in shot. Off-cycle and uncertain changes stay in Race analysis.')}</p>
    </section>`
    }
   </div>
   <section class="cutOut" id="cutSettingsPanel" ${ready ? '' : 'hidden'}>
   <div class="cutFlex"><strong id="cutCount"></strong><span class="cutMono" id="cutLength"></span></div>
   <div id="cutTimeline"></div>
   <div class="cutSettings">
    <label>${t('动画节奏', 'Animation pace')}<select id="cutPace">${paceChoices(t)}</select></label>
    <label>${t('动画位置', 'Placement')}<select id="cutPlacement"><option value="inside">${t('录像中间插入', 'Inside each clip')}</option><option value="after">${t('每段录像之后', 'After each clip')}</option><option value="before">${t('每段录像之前', 'Before each clip')}</option></select></label>
    <label>${t('画幅', 'Format')}<select id="cutRatio"><option value="wide">16:9</option><option value="tall">9:16</option></select></label>
    <label>${t('分辨率', 'Resolution')}<select id="cutQuality"><option value="full">1080p</option><option value="quick">720p</option></select></label>
   </div>
   <details id="cutAdvanced"><summary>${t('原片时长、原声、配音、字幕和车顶数据', 'Trim length, audio, voice, subtitles & HUD')}</summary>
    <div class="cutSettings">
     <label>${t('事件前', 'Lead-in')}<select id="cutBefore">${[2, 4, 6, 8, 12, 20].map((n) => `<option value="${n}">${n} s</option>`).join('')}</select></label>
     <label>${t('事件后', 'After')}<select id="cutAfter">${[2, 3, 5, 8, 12, 20].map((n) => `<option value="${n}">${n} s</option>`).join('')}</select></label>
     <label>${t('原声', 'Original audio')}<select id="cutAudio">${(media?.audio || []).map((v, i) => `<option value="${i}">${esc(v.label)}</option>`).join('')}<option value="-1">${t('关闭', 'Mute')}</option></select></label>
     <label>${t('画面适配', 'Video fit')}<select id="cutFit"><option value="fit">${t('保留全画面', 'Fit entire frame')}</option><option value="fill">${t('居中裁切', 'Centre crop')}</option></select></label>
    </div>
    <div class="cutChecks">${check('cutFx', t('动画音效', 'Animation sound'), opt.sound)}${check('cutTag', t('原片角标', 'Footage label'), opt.tag)}
    ${check('cutCaption', t('画内字幕', 'Burn captions'), opt.caption)}
    ${check('cutHud', t('动画车顶数据', 'Car HUD'), opt.hud)}</div>
    <div class="cutBtns"><button id="cutVoice">${t('导入整条配音', 'Load voiceover')}</button><span id="cutVoiceName"></span><button id="cutVoiceOff" hidden>${t('移除配音', 'Remove voice')}</button>
    <input type="file" accept="audio/*" hidden id="cutVoiceInput"/></div>
    <p>${t('原片和人声按原速播放。配音从成片开头开始。音频混为单声道，过长的配音需要先缩短。', 'Recording and voice play at native speed. Narration starts at zero. Audio is mixed to mono. Trim any overlong voice track first.')}</p>
   </details>
   <p id="cutAdvice" role="status"></p>
   <div class="cutBottom">
    <button id="cutListOnly" disabled>${t('剪辑清单', 'Edit list')}</button>
    <button id="cutOnly" disabled>${t('只编辑动画', 'Edit animations')}</button>

   </div>
   </section>
   <p class="cutPrivate">${t('录像和声音仅在本机处理。请使用有权剪辑的素材。在线选站由 OpenF1 提供计时，车顶实测读数仅在生成时按需读取。', 'Local video and sound stay on your device. Use footage you can edit. OpenF1 supplies online timing. Car telemetry is fetched only on build.')}</p>
   <div class="cutBar" ${ready ? '' : 'hidden'}>
    <button id="cutTotals" aria-live="polite" aria-controls="cutPicks" title="${t('查看片段', 'Review moments')}"></button>
    <button id="cutOptions">${t('剪辑设置', 'Settings')}</button>
    <button id="cutBuild" class="primary" disabled>${t('生成剪辑', 'Build video')} →</button>
   </div>
  </div>
  <section id="cutBusy" hidden><div class="cutTag">GAPFRAME / LOCAL</div><h3 id="cutStage"></h3><progress id="cutProgress" max="1"></progress><p id="cutWorking" role="status"></p><button id="cutCancel">${t('取消并返回', 'Cancel')}</button></section>
  <section id="cutDone" hidden></section>
 </div>`;
}

export function cutRow(event, selected, active, media, lang, t) {
  const s = event.shot,
    slices = event.windows;
  const lapse = 'L' + s.lap + (s.trace.to > s.lap ? '–' + s.trace.to : '');
  const inRange = !!slices.length;
  const markers = slices.flatMap((x) => x.points.map((p) => clockText(p.marker, true)));
  const times = markers.length > 3 ? [markers[0] + ' … ' + markers.at(-1)] : markers;
  const name = s.names.join(' / '),
    status = media
      ? inRange
        ? times.join(' · ')
        : t('录像未覆盖', 'Outside video')
      : t('等待录像', 'Link a video');
  return `<div class="cutCase ${active ? 'picked' : ''} ${selected ? 'checked' : ''} ${inRange ? '' : 'outside'}">
 <input type="checkbox" data-cut="${event.id}" ${selected ? 'checked' : ''} ${inRange || selected ? '' : 'disabled'} aria-label="${esc(lapse + ' ' + name)}">
 <button data-inspect="${event.id}" aria-pressed="${active}">
  <span><small>${esc(lapse)}</small> <strong>${esc(name)}</strong></span><span class="cutTime">${status}</span>
  <span class="cutType">${esc(findingTitle(s, lang))}</span>
  <span class="cutDetail">${inRange ? t('核对 ›', 'Review ›') : t('对时 ›', 'Align ›')}</span>
 </button></div>`;
}

export function inspector(event, index, video, lang, t) {
  if (!event) return '';
  const s = event.shot,
    trim = event.trims[index] || {};
  const at = video + (trim.delta || 0);
  const inRange = event.windows.some((w) => w.points.some((p) => p.index === index));
  return `<div class="cutFlex"><strong>${esc(s.names.join(' / '))}</strong><span class="cutMono">${clockText(at)}</span></div>
 <p>${esc(findingLine(s, lang, true))}</p>
 <div class="cutButtons">${event.points.map((p, k) => `<button data-beat="${k}" aria-pressed="${index === k}" class="${event.trims[k]?.off ? 'skipped' : ''}">${esc(pointName(p, lang))}</button>`).join('')}</div>
 <div class="cutBtns">
 <button id="cutMark">${t('改到当前帧', 'Move marker here')}</button>
 <button id="cutTrimIn" ${inRange ? '' : 'disabled'}>${t('设入点', 'Set in')}</button>
 <button id="cutTrimOut" ${inRange ? '' : 'disabled'}>${t('设出点', 'Set out')}</button>
 ${event.points.length > 1 ? `<button id="cutExclude">${trim.off ? t('保留', 'Include') : t('跳过此点', 'Skip marker')}</button>` : ''}
 <button id="cutResetTrim">${t('还原', 'Reset')}</button></div>
 <p id="trimHint">${
   inRange
     ? event.windows
         .filter((w) => w.points.some((p) => p.index === index))
         .map((w) => clockText(w.from) + '  →  ' + clockText(w.from + (w.frames * 1000) / fps))
         .join(' ')
     : trim.off
       ? t('已手动跳过此点', 'Skipped by you')
       : t(
           '不在录像范围内，可手动对齐。',
           'Outside the recording. Match the clock or move this marker.'
         )
 }</p>`;
}

export function timeline(plan, t, ready = false) {
  if (!plan) return '';
  return plan.blocks
    .map((b, i) => {
      const animation = b.type === 'animation';
      const label = animation ? t('动画', 'Animation') : t('原片', 'Video');
      const when = animation ? b.shot.names.join(' / ') : clockText(b.from, true);
      const text = label + '   ' + when + '   ·   ' + seconds(b.frames);
      const tag = ready ? 'button' : 'span';
      return `<${tag} class="cutChip ${animation ? 'motion' : ''}" data-block="${i}" title="${esc(text)}" ${ready ? 'aria-label="' + (i + 1) + ' · ' + esc(text) + '"' : ''} style="--portion:${b.frames}">${label} <b>${seconds(b.frames)}</b></${tag}>`;
    })
    .join('');
}

export function resultView(plan, opt, result, t) {
  return `<div class="cutFlex">
 <h3>${t('成片预览', 'Your cut')}</h3>
 <span class="cutMono">${opt.tall ? '9:16' : '16:9'} · ${opt.quick ? '720p' : '1080p'} · 24 fps · ${seconds(plan.frames)}</span>
 </div>
 <div class="cutMonitor${opt.tall ? '' : ' wide'}"><video id="cutResult" controls playsinline preload="auto" aria-label="${t('成片预览', 'Edited video')}"></video>
 <p id="cutNoPreview" hidden>${t('当前浏览器不能预览这个编码，可以保存文件后播放。', 'Preview is unavailable. Save this file to play it locally.')}</p></div>
 <div id="cutChapters">${timeline(plan, t, true)}</div>
 <p>${t('点击色块定位原片或动画。暂停时可逐段核对，播放时可直接跳转。分享前请核对素材授权。', 'Choose a block to seek. Pause to inspect a frame or keep playing between jumps. Check rights before sharing.')}</p>
 ${result.ext === 'mov' ? `<p>${t('本机没有可用的 AAC 编码，已用无损 PCM 声音封装为 MOV。', 'AAC is unavailable. The MOV file retains uncompressed PCM audio.')}</p>` : ''}
 <div class="cutBottom"><button id="cutAdjust" class="alt">← ${t('返回调整', 'Adjust')}</button>
 <button id="cutList">${t('剪辑清单', 'Edit list')}</button>
 <button id="cutSrt">SRT</button><button id="cutSave" class="primary">${t('保存 ', 'Save ') + result.ext.toUpperCase()}</button></div>`;
}
