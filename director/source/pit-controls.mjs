import { clockText, stopsFor, clockSplit, editStop, pairedExample } from './service.mjs';
import { nameOf, strategic, sec } from './events.mjs';
const $ = (id) => document.getElementById(id);
const choose = (lang) => (zh, en) => (lang === 'zh' ? zh : en);
const signed = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + sec(x);
export function pitPanel(s, lang) {
  const tr = choose(lang),
    lab = stopsFor(s),
    math = clockSplit(s);
  const both = lab.every((d) => d.lane != null);
  const demo = s.source === 'sample' && s.kind === 'under';
  return `<section class="pitLab">
    <div class="labTitle">${tr('进站用时 · 秒', 'Pit clocks · seconds')}<button id="editClocks">${tr('调整计时', 'Edit clocks')}</button></div>
    <div id="pitClocks"><span>${tr('赛车', 'Car')}</span><span>${tr('停车换胎', 'Stationary')}</span><span>${tr('过站总计', 'Lane total')}</span>
    ${lab.map((d, i) => `<b>${nameOf(s, i, lang)}</b><b>${clockText(d.box, 'box', d.source)}</b><b>${clockText(d.lane)}</b>`).join('')}</div>
    <small>${both ? tr('过站已含停车作业。', 'Lane time includes service. ') + nameOf(s, 0, lang) + tr(' 过站净优势 ', ' lane advantage ') + signed(math.lane) + ' s' : tr('未提供的时间显示为横线。', 'Missing clocks are left blank.')}</small>
    ${s.kind === 'under' && !s.trace && !s.imported && !s.caption && s.source !== 'script' ? `<div class="labChoice"><button id="showWin" aria-pressed="${demo && strategic(s).after > 0}">${tr('示例 · 早停成功', 'Demo · ahead')}</button><button id="showLoss" aria-pressed="${demo && strategic(s).after < 0}">${tr('示例 · 早停失败', 'Demo · behind')}</button></div>` : ''}
    </section>`;
}

export function editClocks(s, lang, modal, apply) {
  const tr = choose(lang),
    base = stopsFor(s);
  let draft = structuredClone(s),
    editing = null;
  const names = [nameOf(s, 0, lang), nameOf(s, 1, lang)];
  const input = (r, i, k) =>
    `<label>${k === 'box' ? tr('停车换胎', 'Stationary') : tr('过站总时间', 'Lane total')}<input type="number" min="0.001" max="1800" step="0.001" id="${k}${i}" inputmode="decimal" data-clock="${k}" data-who="${i}" value="${r[k] == null ? '' : r[k] / 1000}"></label>`;
  modal(
    tr('换胎快一秒，结果会变吗？', 'What if the stop were one second faster?'),
    `
  <p>${tr('车停稳到再次起步是静止时间，可能还包括维修。过站总时间从维修区入口计到出口，已经包含静止时间。', 'Stationary time runs from stopping to moving again and can include repairs. Total time between pit entry and exit includes that service.')}</p>
  <div class="clockEdit" id="clockEdit">${base.map((r, i) => `<b>${names[i]}</b>${input(r, i, 'box')}${input(r, i, 'lane')}`).join('')}</div>
  <div class="clockEditPreview" id="clockEstimate" aria-live="polite"></div>
  <p class="tiny" style="margin-top:14px">${tr('单位为秒。修改静止时间时保持其他通行时间不变，过站总计会随之更新。可直接修正过站总计。修改将创建假设情景，不会改写原始导入。', 'Enter seconds. Changing service preserves the remaining transit time. Override the lane total if necessary. Edits create a scenario and leave the original import untouched.')}</p>
  <div class="bodyactions"><button class="alt" id="clockDemo">${tr('填入模拟值', 'Sample clocks')}</button><button class="primary" id="saveClocks">${tr('应用并看结果', 'Apply and see result')}</button></div>`
  );
  let dirty = false;
  function show() {
    const r = strategic(draft),
      m = clockSplit(draft);
    const note =
      m.lane == null
        ? tr('两车都有过站时间后才能比较。', 'Enter both lane times to compare.')
        : tr('过站净差 ', 'Lane advantage ') +
          signed(m.lane) +
          ' s  ·  ' +
          tr('其余时段 ', 'Remaining swing ') +
          signed(m.rest) +
          ' s';
    $('clockEstimate').textContent =
      note +
      '   →   ' +
      names[0] +
      ' ' +
      (r.after > 0 ? tr('领先', 'ahead') : r.after < 0 ? tr('落后', 'behind') : tr('持平', 'level')) +
      ' ' +
      sec(r.after) +
      ' s';
    $('saveClocks').disabled = !dirty;
  }
  function change(el) {
    if (!el.dataset.clock) return;
    const i = +el.dataset.who;
    try {
      if (!el.value || !el.validity.valid) throw Error();
      const next = structuredClone(editing?.el === el ? editing.shot : draft);
      editStop(next, i, el.dataset.clock, Math.round(Number(el.value) * 1000));
      draft = next;
      const lane = draft.stops[i].lane;
      if (lane != null && el.dataset.clock === 'box') {
        $('lane' + i).value = String(lane / 1000);
        $('lane' + i).removeAttribute('aria-invalid');
      }
      el.removeAttribute('aria-invalid');
      dirty = true;
      show();
      if ($('clockEdit').querySelector('[aria-invalid]')) $('saveClocks').disabled = true;
    } catch {
      el.setAttribute('aria-invalid', 'true');
      $('clockEstimate').textContent = tr(
        '请输入有效秒数，过站总时间须包含停车作业。',
        'Enter valid seconds. Lane total cannot be shorter than service.'
      );
      $('saveClocks').disabled = true;
    }
  }
  // Re-evaluate the entire digit sequence against the value at focus.
  // Otherwise the leading '2' in 24.3 can lock in an invented baseline.
  $('clockEdit').addEventListener('focusin', (ev) => {
    editing = { el: ev.target, shot: structuredClone(draft) };
  });
  $('clockEdit').oninput = (ev) => change(ev.target);
  $('clockEdit').onchange = (ev) => change(ev.target);
  $('clockDemo').onclick = () => {
    editing = null;
    const sample = pairedExample().stops;
    for (const i of [0, 1])
      for (const k of ['box', 'lane']) {
        const el = $(k + i);
        el.value = String(sample[i][k] / 1000);
        change(el);
      }
  };
  $('saveClocks').onclick = () => {
    if (dirty && !$('saveClocks').disabled) apply(draft);
  };
  show();
}
