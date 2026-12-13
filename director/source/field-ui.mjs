import { detectField, parseField } from './field.mjs';
import { makeStintRace } from './stint-fixture.mjs';
import { findingTitle, findingLine, findingReason, proofSamples } from './findings.mjs';
import { clockComparison, clockSplit, clockText, stopsFor } from './service.mjs';
import { framesAt, fps, sec, strategic, isPit } from './events.mjs';
import { shortlist, makeReel, paceShot } from './director.mjs';
import { paceChoices } from './cut-view.mjs';
import { save } from './encode.mjs';
import { anchorShot } from './telemetry.mjs';

const esc = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const $ = (id) => document.getElementById(id);
const sign = (n) => (n === null ? '—' : (n < 0 ? '−' : n > 0 ? '+' : '') + sec(n));
const trFor = (lang) => (zh, en) => (lang === 'zh' ? zh : en);
const span = (s) => 'L' + s.lap + (s.trace.to > s.lap ? '–' + s.trace.to : '');
function title(s, lang) {
  const t = trFor(lang);
  if (s.trace.code === 'exit' && s.kind === 'under')
    return t('早停后领先 · 出口换位', 'Ahead · exit swap');
  if (s.trace.group === 'pass')
    return s.archive
      ? t('换位后守住两圈', 'Held for two laps')
      : s.confirmed
        ? t('已标记超车', 'Marked pass')
        : t('持续换位', 'Sustained gain');
  return findingTitle(s, lang);
}
function downloadCSV(all, race) {
  const cols = [
    'session',
    'category',
    'reason',
    'driver_a',
    'driver_b',
    'from_lap',
    'event_lap',
    'through_lap',
    'a_margin_before_ms',
    'a_margin_after_ms',
    'a_interim_ms',
    'stationary_a_ms',
    'lane_a_ms',
    'stationary_b_ms',
    'lane_b_ms',
    'evidence',
    'local_yellow',
    'lane_advantage_a_ms',
    'stationary_advantage_a_ms',
    'transit_advantage_a_ms',
    'other_swing_a_ms',
    'baseline',
    'signals',
    'order_changes',
    'followup_laps',
    'min_gap_ms',
    'driver_a_stop_source',
    'driver_b_stop_source',
    'cycle_verdict',
    'cycle_start_lap',
    'cycle_start_gap_ms',
    'unequal_lap',
    'completed_a',
    'completed_b',
    'cycle_end_lap',
    'cycle_end_gap_ms',
    'direct_exchange_signal',
  ];
  const line = all.map((s) => {
    const t = s.trace,
      [a, b] = s.stops || [],
      split = isPit(s) ? clockSplit(s) : {};
    const prior = t.code === 'inlap' ? t.proof[0].slice(1, 3) : (t.baseTime ?? t.proof[0]?.slice(1, 3));
    const c = t.cycle;
    return [
      race,
      t.group,
      t.code,
      ...s.names,
      t.from,
      s.lap,
      t.to,
      prior ? prior[1] - prior[0] : null,
      s.observed,
      s.rawFirst,
      a?.box,
      a?.lane,
      b?.box,
      b?.lane,
      s.kind === 'review' ? 'review' : s.confirmed ? 'marked' : 'inferred',
      +t.yellow,
      split.lane,
      split.box,
      split.transit,
      split.rest,
      t.code === 'inlap' ? 'line' : t.base || 'line',
      t.signals?.length ?? (t.code === 'unequal' ? t.turns : null),
      t.group === 'exchange' ? t.turns : null,
      t.held,
      t.closest,
      a?.source,
      b?.source,
      c?.verdict,
      c?.before?.lap,
      c?.before?.delta,
      c?.during.lap,
      c?.during.a,
      c?.during.b,
      c?.after?.lap,
      c?.after?.delta,
      c ? Number(c.direct) : null,
    ]
      .map((v) => v ?? '')
      .join(',');
  });
  save(
    new Blob(['\uFEFF' + [cols.join(','), ...line].join('\r\n') + '\r\n'], {
      type: 'text/csv;charset=utf-8',
    }),
    race + '-events.csv'
  );
}
const color = (s, i) => s.colors?.[i] || ['#ff8356', '#6be2ce'][i];
function clockBreakdown(s, lang) {
  const t = trFor(lang),
    [a] = s.names,
    rows = stopsFor(s),
    split = clockSplit(s);
  const fmt = (v, key) => (v[key] === null ? '—' : clockText(v[key], key, v.source));
  const sources = [...new Set(rows.map((d) => d.source).filter(Boolean))].join(' / ');
  const parts =
    split.lane == null || !isPit(s)
      ? ''
      : `<div class="splitSummary">
    <span>${t(a + ' 净变化', 'Net for ' + a)}<b>${sign(strategic(s).total)} s</b></span>
    <span>${t('其中过站', 'Pit lane')}<b>${sign(split.lane)} s</b></span>
    <span>${t('其余时段', 'Elsewhere')}<b>${sign(split.rest)} s</b></span>
 </div>`;
  return `<div class="clockGrid">
  <span>${t('进站', 'Stop')}</span><span>${t('停车换胎', 'Stationary')}</span><span>${t('过站总计', 'Pit lane')}</span>
  ${rows.map((v, i) => `<strong style="--mark:${color(s, i)}">${s.names[i]} <i>L${i === s.trace.early ? s.lap : s.trace.lateLap}</i></strong><b>${fmt(v, 'box')}</b><b>${fmt(v, 'lane')}</b>`).join('')}
  </div>
  <div class="clockFooter">${esc(clockComparison(s, lang))}</div>
  ${parts}<p class="clockMeta">${t('单位为秒。过站已含停车作业，后者可能含维修。', 'Seconds. Lane time includes stationary service, which can include repairs.')} ${sources ? (sources === 'sample' ? t('模拟计时', 'Synthetic clocks') : esc(sources)) : t('无分项记录。', 'Separate clocks unavailable.')}</p>`;
}

function traceChart(s, lang) {
  const t = trFor(lang),
    d = s.trace,
    seq = proofSamples(s);
  const values = seq.map((r) => r.delta),
    max = Math.max(100, ...values.map(Math.abs));
  const xx = (i) => (seq.length === 1 ? 230 : 27 + (i * 407) / (seq.length - 1));
  const yy = (n) => 87 - (56 * n) / max;
  const series = values.map((v, i) => [xx(i).toFixed(1), yy(v).toFixed(1)].join(',')).join(' ');
  const shades = seq
    .map(({ flags }, i) =>
      flags
        ? `<rect x="${xx(i) - 8}" y="17" width="16" height="136" rx="4" fill="#ffd47718"/><text x="${xx(i)}" y="14" fill="#f8cb6b">P</text>`
        : ''
    )
    .join('');
  const stride = Math.max(1, Math.ceil(seq.length / 7));
  return `<div class="traceBox">
    <div><b>${s.names[0]} / ${s.names[1]}</b><span>${t('线上方为', 'Above zero · ')} ${s.names[0]} ${t('领先', 'ahead')}</span></div>
    <svg viewBox="0 0 464 178" role="img" aria-label="${t('逐圈相对差距', 'Gap by lap')}">
       ${shades}<path d="M10 87 H454" stroke="#6e7c8c" stroke-dasharray="4 4"/>
       <polyline points="${series}" fill="none" stroke="#f0f3f7" stroke-width="2.4" stroke-linejoin="round"/>
       ${values
         .map(
           (v, i) =>
             `<circle cx="${xx(i)}" cy="${yy(v)}" r="${seq.length > 22 ? 2.5 : 4.5}" fill="${v >= 0 ? '#57d9ab' : '#ff8d67'}"><title>${seq[i].label}   ${sign(v)} s</title></circle>` +
             (i === seq.length - 1 || (i % stride === 0 && seq.length - 1 - i >= stride)
               ? `<text x="${xx(i)}" y="171" fill="#b8c2ca">${seq[i].label}</text>`
               : '')
         )
         .join('')}
     </svg>
     <div><span>${t('最初', 'First')} ${sign(values[0])} s</span><span>${t('最后', 'Last')} ${sign(values.at(-1))} s</span></div>
   </div>`;
}
function cycleGrid(s, lang) {
  const t = trFor(lang),
    c = s.trace.cycle;
  if (!c) return '';
  const cells = [
    [c.before, t('上次对齐', 'Before')],
    [c.during, t('停站错位', 'Off-cycle')],
    [c.after, t('再次对齐', 'After')],
  ];
  return `<div class="swingGrid cycleGrid">${cells
    .map(
      ([v, label]) => `<div>
  <span>${label} ${v ? 'L' + v.lap : ''}</span><b>${v ? sign(v.delta) : '—'}</b>
  <small>${v ? v.a + ' / ' + v.b + t(' 停', ' stops') : t('待核实', 'Unknown')}</small>
 </div>`
    )
    .join('')}</div>
 <p class="clockMeta">${t(s.names[0] + ' 的相对差距，正值表示领先。停站次数按 ' + s.names.join(' / ') + ' 排列，以完成出站后的过线为准。', 'Signed seconds for ' + s.names[0] + '. Positive is ahead. Completed stops are shown in ' + s.names.join(' / ') + ' order.')}</p>`;
}
function proofBlock(s, lang) {
  const t = trFor(lang),
    d = s.trace;
  const title = span(s) + '  /  ' + findingTitle(s, lang);
  const rows = proofSamples(s)
    .map(({ label, a, b, flags, delta, countA, countB, posA, posB }) => {
      const info = (time, pit, position, number) =>
        `${sec(time)}${pit ? ' P' : ''}${position ? `<small>P${position} · ${number} ${t('停', 'stops')}</small>` : ''}`;
      return `<tr><th>${label}</th><td>${info(a, flags & 1, posA, countA)}</td><td>${info(b, flags & 2, posB, countB)}</td><td>${sign(delta)}</td></tr>`;
    })
    .join('');
  const prefix =
    s.kind === 'review'
      ? t('待核实', 'REVIEW')
      : s.confirmed
        ? t('有记录', 'RECORDED')
        : t('计时推断', 'INFERRED');
  const clock = isPit(s) || !!s.stops;
  return `<div class="eventKicker">${esc(title)}<span>${prefix}</span></div>
   <div class="pairNames"><strong style="--mark:${color(s, 0)}">${s.names[0]}</strong><i>/</i><strong style="--mark:${color(s, 1)}">${s.names[1]}</strong></div>
   <p>${esc(findingLine(s, lang))}</p>
   ${
     isPit(s)
       ? `<div class="swingGrid">
     <div><span>${t('进站前', 'Before')} ${d.base === 'S2' ? 'S2' : ''}</span><b>−${sec(s.deficit)}</b></div>
     <div><span>${t('暂时差距', 'Temporary')} L${d.rawLap}</span><b>${sign(s.rawFirst)}</b></div>
     <div class="resultCell ${s.observed > 0 ? 'ahead' : s.observed < 0 ? 'behind' : ''}"><span>${t('两车停完', 'Settled')} L${d.to}</span><b>${sign(s.observed)}</b></div></div>
     <p class="clockMeta">${s.names[0]} ${t('相对', 'vs')} ${s.names[1]} ${t('，正值表示领先。停站未对齐的差距不能直接拿来比。', '· positive means ahead. Ignore the off-cycle gap.')}</p>`
       : ''
   }
   ${cycleGrid(s, lang)}${clock ? clockBreakdown(s, lang) : traceChart(s, lang)}
   <div class="fieldActions">
    <button id="fieldPlay" class="primary" ${s.kind === 'review' ? 'disabled' : ''}>${s.kind === 'review' ? t('仅供核对', 'Review only') : t('生成这个镜头', 'Make this shot')}</button>
    ${s.kind === 'review' ? '' : `<button id="fieldAppend">${t('追加到片尾', 'Append')}</button>`}
   </div>
   <p class="fieldReason">${esc(findingReason(s, lang))}</p>
   <details class="fieldReceipts"><summary>${t('查逐圈依据', 'Show crossings')} · ${d.proof.length} ${t('圈', 'laps')}</summary>
    <p class="clockMeta">${t('累计秒数。P 表示当圈进站。下方是过线次序和进站标记累计次数。差值为第二车用时减第一车。', 'Elapsed seconds. P marks a pit visit. Order and cumulative pit marks appear below. Gap is B minus A.')}</p>
    <table><thead><tr><th>${t('圈', 'Lap')}</th><th>${s.names[0]}</th><th>${s.names[1]}</th><th>${t('差值', 'Gap')}</th></tr></thead><tbody>${rows}</tbody></table></details>`;
}
function contrast(events) {
  const pairs = events.filter((s) => s.kind === 'under' && s.trace.code !== 'mixed');
  const rank = (s) =>
    (s.trace.slow ? 32 : 0) +
    (s.trace.yellow ? 16 : 0) +
    s.trace.spread * 4 +
    s.stint * 3 +
    (s.trace.base === 'S2' ? 8 : 0) -
    (s.observed > 0 && s.trace.code === 'exit' ? 3 : 0) -
    (s.observed < 0 && clockSplit(s).lane > 0 ? 5 : 0) -
    Math.min(s.deficit, 4000) / 4000;
  const pick = (sign) =>
    pairs.filter((s) => Math.sign(s.observed) === sign).sort((a, b) => rank(a) - rank(b))[0];
  const a = pick(1),
    b = pick(-1);
  return a && b ? [a, b] : [];
}

export function openField({
  raw = makeStintRace(),
  local = false,
  lang,
  modal,
  choose,
  load,
  setShots,
  back,
  help,
  remember,
  queue,
  site,
  complete = false,
  state = {},
  report = false,
  painter,
  reopen,
  browse,
  video,
  context = null,
  hud = true,
}) {
  const t = trFor(lang),
    field = parseField(raw);
  const all = detectField(field, { complete }).map((s) => ({ ...s, imported: local }));
  if (context) for (const s of all) anchorShot(s, context);
  const topic = (s) =>
    context && s.kind === 'over'
      ? 'over'
      : context && s.kind === 'review' && s.trace.group === 'exchange'
        ? 'review'
        : s.trace.group;
  const only = (key) => all.filter((s) => topic(s) === key);
  const groups = {
    pit: context ? t('早停 · Undercut', 'Undercuts') : t('进站攻防', 'Pit battles'),
    ...(context ? { over: t('晚停 · Overcut', 'Overcuts') } : {}),
    pass: context ? t('超车候选', 'Passes') : t('持续换位', 'Net swaps'),
    exchange: t('来回交锋', 'Exchanges'),
    duel: t('缠斗', 'Battles'),
    offset: t('停站错位', 'Off-cycle'),
    review: t('待核实', 'Review'),
    finish: t('冲线', 'Finish'),
  };
  const entries = Object.entries(groups).filter(
    ([k]) => only(k).length || (context && ['pit', 'pass', 'duel'].includes(k))
  );
  const current = {
    topic: entries[0]?.[0] || 'pit',
    hero: '',
    time: context ? 60 : 30,
    pace: 'steady',
    selected: -1,
    hud: context ? true : hud,
    ...state,
  };
  const drivers = field.drivers.map((d) => d.code).sort();
  const options = drivers.map((n) => `<option value="${n}">${n}</option>`).join('');
  const name = local
    ? [field.year || '', field.title].join(' ').trim()
    : t('暮色赛道 · 模拟', 'Dusk Circuit · Fictional');
  const stops = field.rows.filter((r) => r.pit);
  const clocks = stops.filter((r) => r.stopMs != null);
  const coverage = {
    pit: t('缺少过站记录，不推断进站策略。', 'Pit records unavailable. Strategy claims disabled.'),
    stints: t('轮胎记录缺失。', 'Tyre stints unavailable.'),
    race_control: t(
      '赛会指令缺失，无法确认绿旗圈。',
      'No race control. Green laps cannot be confirmed.'
    ),
    overtakes: t(
      '换位信号缺失，无法确认赛道超车。',
      'Swap signals unavailable. Track passes cannot be corroborated.'
    ),
  };
  const missing = context?.missing || [];
  const desc =
    t('圈', 'laps') +
    '  ·  ' +
    drivers.length +
    ' ' +
    t('台车', 'cars') +
    '  ·  ' +
    (missing.includes('pit')
      ? t('过站记录缺失', 'Pit feed unavailable')
      : stops.length +
        ' ' +
        t('次进站', 'stops') +
        '  ·  ' +
        (context && !clocks.length
          ? t('未提供静止换胎用时', 'Stationary times unavailable')
          : clocks.length + ' ' + t('条停车计时', 'service times')));
  modal(
    t('赛况识别', 'Race analysis'),
    `<section id="fieldDesk" data-source="${context ? 'openf1' : local ? 'local' : 'sample'}">
   <div class="fieldBanner"><div><h3>${esc(name)}</h3><span>${field.laps} ${desc}</span></div>
    <div class="fieldTools">
     <button id="fieldVideo">${t('导入录像剪辑', 'Cut with video')}</button>
     <button id="browseRace">${context ? t('更换分站', 'Change race') : t('真实比赛', 'Real races')}</button>
     ${stops.length ? `<button id="allStops">${t('停车表', 'Stops')} · ${stops.length}</button>` : ''}<button id="fieldLoad">${t('导入比赛', 'Import race')}</button><button id="getField">${t('下载计时', 'Save timing')}</button>
     <button id="eventCSV">${t('导出判定表', 'Export findings')}</button>
     ${report ? `<a href="${esc(report)}">${t('独立核验 ↗', 'Cross-check ↗')}</a>` : ''}
    </div></div>
    ${
      context
        ? `<div class="archiveStrip"><span><strong>OpenF1</strong>　${t('计时重建 · 路线示意。跨分类保留勾选，生成时读取车载数据。', 'Timing reconstruction. Picks persist across tabs. Car data loads on build.')}</span>
    ${context.uncertain.length ? `<details><summary>${context.uncertain.length} ${t('位车手仅作参考', context.uncertain.length === 1 ? 'driver excluded' : 'drivers excluded')}</summary>${context.uncertain.join(' · ')} · ${t('套圈、退赛或时钟不完整，不计入有效对比。', 'Lapped, retired or missing reliable timing. Used for context only.')}</details>` : ''}
    ${missing.length ? `<span class="archiveWarning">${missing.map((k) => coverage[k]).join(' ')}</span>` : ''}
    </div>`
        : ''
    }
    <div class="fieldTabs" id="fieldTabs"></div>
    <div class="fieldSelectors">
     <select id="fieldDriver" aria-label="${t('车手', 'Driver')}"><option value="">${t('所有车手', 'All drivers')}</option>${options}</select>
     <select id="fieldBudget" aria-label="${t('片长', 'Length')}">${[15, 30, 60, 180].map((k) => `<option value="${k}">${k} s</option>`).join('')}</select>
     <select id="fieldPace" aria-label="${t('动画节奏', 'Animation pace')}">${paceChoices(t)}</select>
     <button id="compareStops">${t('对比早停成功与失败', 'Compare early stops')}</button>
     <button id="fieldReset">${t('自动选片', 'Auto-pick')}</button>
    </div>
    ${!all.length ? `<p class="archiveEmpty">${t('没有找到证据充分的片段。可查看停车表和下方的识别限制，或更换分站。', 'No supported moments. Check stop clocks and the limitations below or choose another race.')}</p>` : ''}
    <div class="fieldColumns">
     <div class="fieldIndex"><section id="fieldPreview"><canvas id="shotPreview" width="848" height="477" aria-label="${t('镜头预览', 'Shot preview')}"></canvas>
   <div><button id="previewToggle">${t('预览', 'Preview')}</button><input id="previewProgress" type="range" min="0" step="1" aria-label="${t('预览进度', 'Preview timeline')}"></div>
   </section><div class="fieldRows" id="fieldRows"></div></div>
     <article id="fieldProof" aria-live="polite"></article>
    </div>
    ${context ? '<div id="pickedShots" hidden></div>' : ''}
    <div class="fieldBottom"><span id="fieldCount" aria-live="polite"></span>
    ${context ? `<label class="toggle carToggle"><input type="checkbox" id="fieldHud" ${current.hud ? 'checked' : ''}>${t('车顶速度与挡位', 'Speed & gear HUD')}</label>` : ''}
    <div><button id="fieldClear">${t('清空', 'Clear')}</button><button id="fieldBuild" class="primary">${t('生成已选分镜', 'Build selection')}</button></div></div>
    <details class="fieldHelp">
     <summary>${t('识别规则、数据来源和限制', 'Decision rules, inputs and caveats')}</summary>
     ${context ? `<p>${t('从 OpenF1 完赛总时间扣除第二圈起的圈时，重建首圈与过线差。只比较可靠的同圈记录，换位信号可能含赛会裁定或进站。停车计时和车载数据可能缺失。个人学习、研究和非商业用途。', 'First crossings are reconstructed from final time minus laps two onward. Comparisons require aligned laps. Swap signals can include rulings and pits. Stationary clocks and telemetry may be missing. For personal, research and non-commercial use.')} <a href="https://openf1.org/docs/" target="_blank" rel="noopener noreferrer">OpenF1 ↗</a></p>` : ''}
     <p>${t('持续换位需要换位信号与过线次序一致，且后续两圈仍在前面。CSV 显式标记的超车可另行入选。来回交锋合并两圈内同一对手的反击。单圈信号相隔不足 5 秒按跳动处理，缺中间计时证据时留待核实。', 'A sustained swap needs a matching feed event and two more crossings in front. Explicit CSV passes can also qualify. A reply within two laps is grouped. Single-lap signals less than five seconds apart are debounced. Uncorroborated moves are review only.')}</p>
     <p>${t('两车同轮停站前相差不超过 4 秒，进站相隔 1–6 圈。优先检查相邻车，间隔多车须有出口换位信号。导入包以第二车完成出站圈后比较，CSV 用已计入停站的过线圈。出口前后 12 秒内的换位与本次窗口合并，不能单凭它判断换胎效果。', 'A stop window starts within four seconds and spans 1–6 laps. Wider pairs need a direct exit signal. Race packages compare the completed out-lap, CSV the credited crossing. Exchange messages within 12 seconds of pit exit are grouped with the stop window.')}</p>
     <p>${t('缠斗按相邻两车同停站次数、连续至少三圈相差不超过一秒筛选。多个类别可能描述同一段赛况，不能将它们相加当作总超车数。导入文件只在当前浏览器处理。', 'Battles require at least three adjacent crossings within one second on equal stop counts. Categories describe overlapping evidence and cannot be summed into a pass count. Your file stays in this browser.')}</p>
     ${(field.warnings || []).map((w) => `<p class="tiny">${esc(w)}</p>`).join('')}
     <button id="fieldAbout">${t('导入格式', 'Prepare files')}</button>
    </details>
    <div class="fieldTools moreField"><button id="fieldBack">${t('基础扫描', 'Classic scan')}</button><button id="fieldBatch">${t('批量成片', 'Batch export')}</button><button id="fieldSample">${t('载入模拟赛', 'Use sample')}</button></div>
   </section>`
  );
  const preview = makePreview(painter, lang, !context && current.hud);
  $('browseRace').onclick = browse;
  $('fieldVideo').onclick = () => {
    saveState();
    video();
  };
  const paced = (s) => paceShot(s, current.pace);
  const generate = (shots, append = false) => setShots(shots, append, current.hud);
  if ($('allStops'))
    $('allStops').onclick = () =>
      allClocks({ field, lang, modal, returnTo: reopen, hero: current.hero });
  const canUse = (s) => s.kind !== 'review';
  const pool = () => all.filter((s) => !current.hero || s.names.includes(current.hero));
  const auto = () => new Set(shortlist(pool(), { seconds: current.time }));
  let chosen = Array.isArray(current.picks)
      ? new Set(current.picks.map((i) => all[i]).filter((s) => s && canUse(s)))
      : context
        ? new Set()
        : auto(),
    reel = [];
  const saveState = () =>
    remember({
      raw,
      local,
      context,
      state: { ...current, picks: [...chosen].map((s) => all.indexOf(s)) },
      complete,
      report,
    });
  let available = [];
  const showProof = (s) => {
    current.selected = all.indexOf(s);
    saveState();
    $('fieldRows')
      .querySelectorAll('[data-case]')
      .forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.case === current.selected)));
    $('fieldProof').innerHTML = s
      ? proofBlock(s, lang)
      : `<p>${t('没有符合筛选条件的事件。', 'No matching events.')}</p>`;
    preview(s && paced(s));
    if (!s) return;
    $('fieldPlay').onclick = () => {
      if (canUse(s)) generate([structuredClone(paced(s))]);
    };
    if ($('fieldAppend')) $('fieldAppend').onclick = () => generate([structuredClone(paced(s))], true);
  };
  const refreshCount = () => {
    try {
      reel = makeReel([...chosen].map(paced), current.time);
    } catch {
      reel = [];
    }
    $('fieldCount').textContent =
      !reel.length && chosen.size
        ? t('已选超过时限，请减少镜头。', 'Over budget. Remove a shot.')
        : t('全场已选 ', 'Across all tabs · ') +
          chosen.size +
          t(' 镜头  ·  ', ' shots  ·  ') +
          Number((framesAt(reel) / fps).toFixed(1)) +
          ' s';
    saveState();
    $('fieldBuild').disabled = !reel.length;
    if (context) {
      const tray = $('pickedShots');
      tray.hidden = !chosen.size;
      tray.replaceChildren();
      for (const s of [...chosen].sort((a, b) => a.lap - b.lap)) {
        const el = document.createElement('button');
        const label = span(s) + '  ' + s.names.join(' / ');
        el.textContent = label + '  ×';
        el.title = t('移除 ', 'Remove ') + label;
        el.setAttribute('aria-label', el.title);
        el.onclick = () => {
          chosen.delete(s);
          render(false);
        };
        tray.append(el);
      }
    }
  };
  const render = (reset = true) => {
    const list = pool();
    const topics = entries.map(([k, label]) => [k, label, list.filter((s) => topic(s) === k).length]);
    if (!topics.some(([k, , n]) => k === current.topic && n))
      current.topic = topics.find((v) => v[2])?.[0] || 'pit';
    $('fieldTabs').innerHTML = topics
      .map(
        ([k, label, n]) =>
          `<button data-topic="${k}" aria-pressed="${current.topic === k}" ${n ? '' : 'disabled'}>${label}<span>${n}</span></button>`
      )
      .join('');
    available = list.filter((s) => topic(s) === current.topic);
    const pair = contrast(list);
    $('compareStops').hidden = !pair.length;
    $('compareStops').onclick = () => generate(pair.map((x) => structuredClone(paced(x))));
    if (current.topic === 'pit' && pair.length)
      available = [...pair, ...available.filter((v) => !pair.includes(v))];
    $('fieldRows').innerHTML = available
      .map((s) => {
        const i = all.indexOf(s),
          positive = isPit(s) && s.observed > 0;
        const status = isPit(s)
          ? positive
            ? 'win'
            : s.observed < 0
              ? 'loss'
              : 'level'
          : canUse(s)
            ? 'regular'
            : 'review';
        return `<div class="fieldItem ${status}">
      <input type="checkbox" aria-label="${span(s)} ${s.names.join(' / ')}" data-pick="${i}" ${chosen.has(s) ? 'checked' : ''} ${canUse(s) ? '' : 'disabled'}>
      <button data-case="${i}" aria-pressed="false"><span class="fieldRowFirst"><i>${span(s)}</i><b>${esc(title(s, lang))}</b></span>
       <span class="fieldRaceNames">${s.names.join(' <em>/</em> ')}<strong>${isPit(s) ? sign(s.observed) + ' s' : s.trace.group === 'duel' ? sec(s.trace.closest) + ' s' : s.trace.group === 'exchange' ? s.trace.turns + ' ×' : '›'}</strong></span></button>
      </div>`;
      })
      .join('');
    showProof(
      !reset && available.includes(all[current.selected]) ? all[current.selected] : available[0]
    );
    $('fieldRows').scrollTop = 0;
    const focus = $('fieldRows').querySelector('button[aria-pressed=true]');
    if (focus && !reset)
      $('fieldRows').scrollTop =
        focus.parentElement.offsetTop - ($('fieldRows').firstElementChild?.offsetTop || 0);
    refreshCount();
  };
  $('fieldPace').value = current.pace;
  $('fieldPace').onchange = (ev) => {
    current.pace = ev.target.value;
    render(false);
  };
  $('fieldDriver').value = current.hero;
  $('fieldBudget').value = current.time;
  $('fieldTabs').onclick = (ev) => {
    const el = ev.target.closest('button[data-topic]');
    if (!el) return;
    current.topic = el.dataset.topic;
    render();
  };
  $('fieldDriver').onchange = (ev) => {
    current.hero = ev.target.value;
    if (!context) chosen = auto();
    render();
  };
  $('fieldBudget').onchange = (ev) => {
    current.time = +ev.target.value;
    if (!context) chosen = auto();
    render(false);
  };
  $('fieldRows').onclick = (ev) => {
    const button = ev.target.closest('[data-case]');
    if (!button) return;
    showProof(all[+button.dataset.case]);
    if (innerWidth <= 800) $('fieldProof').scrollIntoView({ block: 'nearest' });
  };
  $('fieldRows').onchange = (ev) => {
    const s = all[+ev.target.dataset.pick];
    if (!s || !canUse(s)) return;
    if (ev.target.checked) chosen.add(s);
    else chosen.delete(s);
    refreshCount();
  };
  $('fieldReset').onclick = () => {
    chosen = auto();
    render(false);
  };
  $('fieldClear').onclick = () => {
    chosen.clear();
    render(false);
  };
  if ($('fieldHud'))
    $('fieldHud').onchange = (ev) => {
      current.hud = ev.target.checked;
      saveState();
    };
  $('fieldBuild').onclick = () => {
    if (reel.length) generate(structuredClone(reel));
  };
  $('fieldBack').onclick = back;
  $('fieldBatch').onclick = queue;
  $('fieldSample').onclick = () => site();
  $('fieldLoad').onclick = () => choose('.race.json,.json,.csv', load, true);
  $('fieldAbout').onclick = help;
  $('eventCSV').onclick = () => downloadCSV(all, field.race);
  $('getField').onclick = () =>
    save(
      new Blob([raw], { type: field.basis === 'entry' ? 'application/json' : 'text/csv' }),
      field.race + (field.basis === 'entry' ? '.race.json' : '.csv')
    );
  render(false);
}

function allClocks({ field, lang, modal, returnTo, hero }) {
  const tr = trFor(lang),
    stops = field.rows.filter((r) => r.pit);
  const number = new Map();
  const records = stops.map((row) => {
    const stop = 1 + (number.get(row.car) || 0);
    number.set(row.car, stop);
    return { ...row, stop };
  });
  const names = [...number.keys()].sort();
  modal(
    tr('整场停车表', 'All pit stops'),
    `<div id="stopDesk">
 <div class="fieldSelectors">
  <select id="stopHero" aria-label="${tr('车手', 'Driver')}"><option value="">${tr('所有车手', 'All drivers')}</option>${names.map((n) => `<option value="${n}">${n}</option>`).join('')}</select>
  <select id="stopSort" aria-label="${tr('排序', 'Order')}"><option value="lap">${tr('按进站圈', 'By lap')}</option><option value="stopMs">${tr('停车最快', 'Stationary time')}</option><option value="pitMs">${tr('过站最快', 'Lane total')}</option></select>
  <button id="returnField">${tr('返回识别', 'Back to analysis')}</button>
 </div>
 <p class="tiny">${tr('单位为秒。停车作业包含换胎和可能的额外维修。过站总计从维修区入口算到出口，已包含停车。虚线表示缺少记录。', 'Times in seconds. Stationary service can include repairs. Total pit-lane time includes the stop. A dash means no record.')}</p>
 <div id="pitSummary"></div>
 <div class="stopTable"><table><thead><tr><th>${tr('赛车', 'Car')}</th><th>${tr('进站圈', 'Lap')}</th><th>${tr('停车换胎', 'Stationary')}</th><th>${tr('过站总计', 'Lane time')}</th><th>${tr('通行', 'Transit')}</th></tr></thead><tbody id="pitRows"></tbody></table></div>
 <p class="tiny">${tr('通行 = 过站总计 − 静止作业。不能用整段过站时间直接当作进站损失。', 'Transit equals lane time less service. Lane time is different from the time lost relative to staying on track.')}</p></div>`
  );
  const paint = () => {
    const who = $('stopHero').value,
      key = $('stopSort').value;
    const clock = (r, k) =>
      r[k] == null ? '—' : clockText(r[k], k === 'pitMs' ? 'lane' : 'box', r.stopSource);
    const values = records
      .filter((r) => !who || r.car === who)
      .sort((a, b) => (a[key] ?? Infinity) - (b[key] ?? Infinity) || a.elapsed - b.elapsed);
    const best = (k) => values.filter((r) => r[k] != null).sort((a, b) => a[k] - b[k])[0];
    const service = best('stopMs'),
      lane = best('pitMs');
    const show = (r, k) => (r ? r.car + '  L' + r.lap + '   ' + clock(r, k) + ' s' : '—');
    $('pitSummary').innerHTML =
      `<div><span>${tr('最短停车', 'Quickest stop')}</span><b>${show(service, 'stopMs')}</b></div><div><span>${tr('最快过站', 'Quickest through lane')}</span><b>${show(lane, 'pitMs')}</b></div>`;
    $('pitRows').innerHTML = values
      .map(
        (r) =>
          `<tr><th>${r.car}<i> #${r.stop}</i></th><td>${r.lap}</td><td class="${r.stopMs && r.stopMs === service?.stopMs ? 'quick' : r.stopMs >= 5000 ? 'slow' : ''}">${clock(r, 'stopMs')}<small>${esc(r.stopSource === 'sample' ? tr('模拟', 'Demo') : r.stopSource || '')}</small></td><td class="${r.pitMs && r.pitMs === lane?.pitMs ? 'quick' : ''}">${clock(r, 'pitMs')}</td><td>${r.pitMs != null && r.stopMs != null ? sec(r.pitMs - r.stopMs) : '—'}</td></tr>`
      )
      .join('');
  };
  $('stopHero').value = names.includes(hero) ? hero : '';
  $('stopHero').onchange = $('stopSort').onchange = paint;
  $('returnField').onclick = returnTo;
  paint();
}

function makePreview(painter, lang, hud) {
  const tr = trFor(lang),
    host = $('fieldPreview'),
    canvas = $('shotPreview'),
    ctx = canvas.getContext('2d');
  const button = $('previewToggle'),
    progress = $('previewProgress');
  let selected = null,
    frame = 0,
    anchor = null,
    animation,
    last = -1;
  const draw = () => {
    if (!selected || selected.kind === 'review') return;
    painter.paint(ctx, selected, frame / (selected.frames - 1), { lang, labels: true, hud });
    progress.value = frame;
  };
  const pause = () => {
    if (animation != null) cancelAnimationFrame(animation);
    anchor = null;
    button.textContent = '▶  ' + tr('预览', 'Preview');
  };
  function tick(time) {
    if (anchor == null || !host.isConnected || !$('pop').open || document.hidden) return pause();
    frame = Math.min(selected.frames - 1, Math.floor(((time - anchor) * fps) / 1000));
    if (last !== frame) {
      draw();
      last = frame;
    }
    if (frame >= selected.frames - 1) return pause();
    animation = requestAnimationFrame(tick);
  }
  button.onclick = () => {
    if (anchor != null) return pause();
    if (frame >= selected.frames - 1) frame = 0;
    last = -1;
    anchor = performance.now() - (frame / fps) * 1000;
    button.textContent = 'Ⅱ  ' + tr('暂停', 'Pause');
    animation = requestAnimationFrame(tick);
  };
  progress.oninput = () => {
    pause();
    frame = +progress.value;
    draw();
  };
  return (s) => {
    pause();
    selected = s;
    last = -1;
    host.hidden = !s || s.kind === 'review';
    if (host.hidden) return;
    progress.max = s.frames - 1;
    frame = s.frames - 1;
    if (!isPit(s)) frame = Math.round(s.frames * 0.53);
    draw();
  };
}
