import { makeArchive } from './openf1.mjs';
import { normalizeHistory } from './history.mjs';
import { parseField } from './field.mjs';
import { telemetryRequests, collectTelemetry } from './telemetry.mjs';

const $ = (id) => document.getElementById(id);
let client;
export const archive = () => (client ??= makeArchive());
const names = {
  Bahrain: '巴林',
  'Saudi Arabia': '沙特阿拉伯',
  Australia: '澳大利亚',
  Japan: '日本',
  China: '中国',
  'United States': '美国',
  USA: '美国',
  Italy: '意大利',
  Monaco: '摩纳哥',
  Canada: '加拿大',
  Spain: '西班牙',
  Austria: '奥地利',
  'Great Britain': '英国',
  'United Kingdom': '英国',
  Hungary: '匈牙利',
  Belgium: '比利时',
  Netherlands: '荷兰',
  Azerbaijan: '阿塞拜疆',
  Singapore: '新加坡',
  Mexico: '墨西哥',
  Brazil: '巴西',
  Qatar: '卡塔尔',
  'United Arab Emirates': '阿联酋',
  UAE: '阿联酋',
  Portugal: '葡萄牙',
  Turkey: '土耳其',
};
function eventName(event, tr) {
  const country = event.country_name || '',
    circuit = event.circuit_short_name || event.location || '';
  const local = Object.hasOwn(names, country) ? names[country] + ' · ' + country : country;
  return [tr(local, country), circuit, event.date_start.slice(5, 10) + ' UTC']
    .filter(Boolean)
    .join('   /   ');
}
export function message(e, t) {
  const hint = {
    rate: t(
      '达到 OpenF1 请求上限。请在 ' + e.retry + ' 秒后重试。',
      'OpenF1 rate limit. Retry in ' + e.retry + ' s.'
    ),
    empty: t(
      '没有符合条件的正赛或缺少必要计时。试试其他分站或年份。',
      'No archived races or timing found. Try a different race or year.'
    ),
    invalid: t(
      '计时数据不完整或场次不一致。请换一站或导入文件。',
      'Session or clock mismatch. Choose another race or import a file.'
    ),
    unavailable: t(
      '这场比赛暂未开放历史访问。请换一站或稍后再试。',
      'This session is unavailable. Try another race or come back later.'
    ),
    timeout: t(
      '读取 OpenF1 超时。检查网络后重试。',
      'OpenF1 timed out. Check your connection and retry.'
    ),
    network: t(
      '无法连接 OpenF1。请检查网络或浏览器跨域限制，也可以导入本机文件。',
      'Cannot reach OpenF1. Check your network and browser restrictions or import a local file.'
    ),
    size: t(
      '响应过大，已停止读取。请换一站或导入计时文件。',
      'Response too large. Choose another race or import a timing file.'
    ),
    server: t(
      'OpenF1 暂时无法提供数据。稍后重试或使用本机计时文件。',
      'OpenF1 is temporarily unavailable. Retry later or import a file.'
    ),
  };
  return (
    hint[e.code] ||
    t(
      '无法可靠对齐本场计时，请选择其他分站或导入文件。',
      'Could not align the race clocks. Choose another race or import a file.'
    )
  );
}

// A dialog owns its current request. Closing it, cancelling or changing
// screens must never let a late response replace the user's new selection.
export function scope(id) {
  const root = $(id),
    pop = $('pop');
  let current = null,
    countdown;
  function cancel() {
    clearTimeout(countdown);
    current?.abort();
    current = null;
  }
  const leave = () => {
    cancel();
    pop.removeEventListener('close', leave);
  };
  pop.addEventListener('close', leave);
  return {
    leave,
    cancel,
    start() {
      cancel();
      current = new AbortController();
      return current.signal;
    },
    active: (signal) => root.isConnected && pop.open && !signal.aborted && signal === current?.signal,
    retry(button, e) {
      button.hidden = false;
      button.disabled = e.code === 'rate';
      if (button.disabled)
        countdown = setTimeout(
          () => {
            button.disabled = false;
          },
          Math.min(2147483647, e.retry * 1000 + 100)
        );
    },
  };
}

export function openArchive({ tr: t, modal, ready, local, sample, resume, video }) {
  const current = new Date().getUTCFullYear();
  modal(
    t('真实比赛', 'Real races'),
    `
  <section id="realDesk">
    <div class="archiveIntro">
      <div class="archiveEyebrow">OPENF1  /  RACE ARCHIVE</div>
      <h3>${t('选一场正赛，挑出值得讲的镜头', 'Pick a Grand Prix. Find the turning points.')}</h3>
      <p>${t('按圈筛选超车、持续缠斗和早停攻防。勾选片段后再生成动画。', 'Find passes, battles and undercuts by lap. Select the moments to animate.')}</p>
      <svg aria-hidden="true" viewBox="0 0 220 126" fill="none">
        <path d="M-30 120C42 106 47 18 128 17H248M-24 132C50 118 54 30 131 29H246M-17 145C65 123 63 42 132 41H249M-12 157C76 136 70 54 135 53H249" stroke="#53443e" stroke-width="2"/>
        <path d="M50 95C74 65 90 29 131 29H215" stroke="#ff7147" stroke-width="3" stroke-linecap="round"/>
        <path d="M72 104C98 66 110 53 135 53H216" stroke="#87ebd4" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M130 29h26m-39 27 23-3" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
      </svg>
    </div>
    <div class="archiveFields">
      <label><span>01</span> ${t('赛季', 'Season')}<select id="raceYear"><option value="">${t('选择年份', 'Select year')}</option>
        ${Array.from({ length: Math.max(0, current - 2022) }, (_, i) => `<option value="${current - i}">${current - i}</option>`).join('')}
      </select></label>
      <label><span>02</span> ${t('分站 · 已结束的正赛', 'Grand Prix · completed races')}
        <select id="raceRound" disabled><option value="">${t('先选择年份', 'Choose a year first')}</option></select>
      </label>
    </div>
    <div id="archiveStatus" role="status" aria-live="polite"></div>
    <progress id="archiveProgress" hidden></progress>
    <div class="archiveActions">
      <button id="retryRace" class="alt" hidden>${t('重试', 'Retry')}</button>
      <button id="cancelFetch" hidden>${t('取消读取', 'Cancel')}</button>
      <button id="loadRace" class="primary" disabled>${t('识别比赛片段', 'Find moments')}  →</button>
    </div>
    <div class="archiveNote">
      <p>${t('选择年份时向 OpenF1 请求赛历，点击识别才读取该站计时。仅限 2023 年起结束超过 30 分钟的正赛。部分场次、停车计时和遥测可能缺失。', 'Selecting a year requests the OpenF1 calendar. Find moments loads one race. Coverage starts in 2023, at least 30 minutes after the session ends. Some races, service times and telemetry may be missing.')}</p>
      <p>${t('个人学习、研究及非商业使用。仅在本页暂存，不上传本机文件。', 'For personal study, research and non-commercial use. Cached in this tab. Local files stay on your device.')}
      <a href="https://openf1.org/docs/" target="_blank" rel="noopener noreferrer">${t('数据说明', 'Data guide')} ↗</a>
      <a href="https://openf1.org/" target="_blank" rel="noopener noreferrer">${t('使用范围', 'Usage terms')} ↗</a></p>
    </div>
    <div class="archiveLinks">
      ${resume ? `<button id="resumeRace">← ${t('返回选片', 'Back to selection')}</button>` : ''}
      ${video ? `<button id="realCut">${t('剪比赛录像', 'Cut footage')}</button>` : ''}
      <button id="realImport">${t('导入本机文件', 'Import file')}</button>
      <button id="realSample">${t('试用模拟赛', 'Try a simulation')}</button>
    </div>
  </section>`
  );
  const view = scope('realDesk'),
    year = $('raceYear'),
    round = $('raceRound'),
    load = $('loadRace'),
    retry = $('retryRace'),
    cancel = $('cancelFetch'),
    status = $('archiveStatus'),
    bar = $('archiveProgress');
  let events = [],
    reload;
  const event = () => events.find((r) => r.session_key === +round.value);
  const text = (value, problem = false) => {
    status.textContent = value;
    status.classList.toggle('problem', problem);
  };
  function loading(on) {
    year.disabled = on;
    round.disabled = on || !events.length;
    load.disabled = on || !event();
    cancel.hidden = !on;
    bar.hidden = !on;
    retry.hidden = true;
    if (on) bar.removeAttribute('value');
  }
  const attempt = async (fn) => {
    reload = fn;
    const signal = view.start();
    loading(true);
    try {
      await fn(signal);
      if (view.active(signal)) loading(false);
    } catch (e) {
      if (!view.active(signal)) return;
      loading(false);
      text(message(e, t), true);
      load.disabled = true;
      view.retry(retry, e);
    }
  };
  const calendar = async (signal) => {
    text(t('正在读取赛历…', 'Loading the calendar…'));
    const entries = await archive().races(+year.value, { signal });
    if (!view.active(signal)) return;
    events = entries;
    round.replaceChildren(
      new Option(t('选择分站', 'Select a Grand Prix'), ''),
      ...events.map((r) => new Option(eventName(r, t), String(r.session_key)))
    );
    text(
      events.length +
        t(' 场已归档正赛。选择分站后点击识别。', ' archived races. Choose one to analyse.')
    );
  };
  const analyze = async (signal) => {
    const selected = event();
    const names = {
      session_result: t('完赛成绩', 'Results'),
      drivers: t('车手', 'Drivers'),
      laps: t('圈速与分段', 'Laps and sectors'),
      pit: t('停车与过站', 'Pit stops'),
      race_control: t('赛会指令', 'Race control'),
      stints: t('轮胎与赛段', 'Tyre stints'),
      overtakes: t('换位信号', 'Swap signals'),
    };
    const progress = (key, i, n) => {
      if (!view.active(signal)) return;
      if (key === 'wait') return text(t('等待请求额度 ', 'Pacing requests · ') + i + ' s');
      text(i + ' / ' + n + '   ·   ' + names[key]);
      bar.max = n;
      bar.value = i - 0.5;
    };
    const data = await archive().timing(selected, { signal, progress });
    if (!view.active(signal)) return;
    const ctx = { event: selected, ...normalizeHistory(selected, data) };
    const raw = JSON.stringify(ctx.race);
    parseField(raw);
    ready(ctx, raw);
    view.leave();
  };
  year.onchange = () => {
    view.cancel();
    events = [];
    loading(false);
    round.replaceChildren(new Option(t('请选择分站', 'Choose a Grand Prix'), ''));
    if (year.value) attempt(calendar);
    else text('');
  };
  round.onchange = () => {
    view.cancel();
    loading(false);
    text(
      event()
        ? t(
            '只读取所选正赛，暂不请求车载数据。',
            'Only this race will load. Car data is fetched later.'
          )
        : ''
    );
  };
  load.onclick = () => {
    if (event()) attempt(analyze);
  };
  retry.onclick = () => attempt(reload);
  cancel.onclick = () => {
    view.cancel();
    loading(false);
    text(t('已取消。可重新选择或继续读取。', 'Cancelled. Choose a race or try again.'));
  };
  $('realSample').onclick = () => {
    view.leave();
    sample();
  };
  if (video)
    $('realCut').onclick = () => {
      view.leave();
      video();
    };
  $('realImport').onclick = () => {
    view.cancel();
    loading(false);
    text('');
    local();
  };
  if (resume)
    $('resumeRace').onclick = () => {
      view.leave();
      resume();
    };
}

export function loadHud({ tr: t, modal, shots, context, ready, back }) {
  const jobs = telemetryRequests(shots, context);
  if (!jobs.length) return ready(true);
  modal(
    t('载入车顶数据', 'Load car HUD'),
    `
   <section id="hudDesk">
     <div class="archiveEyebrow">OPENF1  /  CAR DATA</div>
     <h3 id="hudStep"></h3>
     <progress id="hudProgress" max="${jobs.length}" value="0"></progress>
     <p id="hudStatus" aria-live="polite" role="status"></p>
     <p class="tiny">${t('仅查询已选片段的车手和时间窗。最近样本超过 0.45 秒时显示缺测，动画仍可生成。', 'Only the selected cars and time windows are queried. If no sample is within 0.45s, the reading is blank and the shot still plays.')}</p>
     <div class="archiveLinks"><button id="hudBack">← ${t('返回选片', 'Back to selection')}</button><button id="retryHud" class="alt" hidden>${t('重试', 'Retry')}</button>
      <button id="skipHud" class="primary">${t('跳过剩余数据，继续生成', 'Skip remaining data')}</button>
     </div>
   </section>`
  );
  const view = scope('hudDesk'),
    retry = $('retryHud'),
    status = $('hudStatus');
  const finish = () => {
    view.leave();
    ready(jobs.some((job) => !job.s.telemetry?.some((x) => x.part === job.part)));
  };
  const run = async () => {
    const signal = view.start();
    status.classList.remove('problem');
    retry.hidden = true;
    const progress = (job, i, n) => {
      if (!view.active(signal)) return;
      if (job === 'wait') {
        status.textContent = t('等待请求额度 ', 'Pacing requests · ') + i + ' s';
        return;
      }
      const car = job.s.names[job.s.archive.numbers.indexOf(job.number)];
      $('hudStep').textContent =
        i + ' / ' + n + '   ·   ' + car + '   /   ' + t('速度和挡位', 'Speed and gear');
      $('hudProgress').value = i - 0.5;
      status.textContent =
        new Date(job.from).toISOString().slice(11, 19) +
        ' – ' +
        new Date(job.to).toISOString().slice(11, 19) +
        ' UTC';
    };
    try {
      await collectTelemetry(jobs, archive(), context, { signal, progress });
      if (view.active(signal)) finish();
    } catch (e) {
      if (!view.active(signal)) return;
      status.classList.add('problem');
      status.textContent =
        message(e, t) + ' ' + t('已选镜头已保留。', 'Your shots are still selected.');
      view.retry(retry, e);
    }
  };
  $('hudBack').onclick = () => {
    view.leave();
    back();
  };
  $('skipHud').onclick = finish;
  retry.onclick = run;
  run();
}
