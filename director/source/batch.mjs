import { fps, framesAt, readRace, scanRace } from './events.mjs';
import { demoStopClocks } from './service.mjs';
import { parseField, detectField } from './field.mjs';
import { formatCaptions, makeReel, shortlist, sourceNotes } from './director.mjs';
import { movie, save } from './encode.mjs';
import { zipFiles } from './archive.mjs';

const secondsOf = (frames) => Number((frames / fps).toFixed(3));
const maxFrames = 180 * fps;
const languages = (lang) => (zh, en) => (lang === 'en' ? en : zh);
const stemOf = (race) =>
  /^[A-Z0-9]/.test(race) && !/^(CON|PRN|AUX|NUL|COM\d|LPT\d)$/.test(race) ? race : 'Race-' + race;

// Hold only the detected moments after scanning. An explicit "all complete"
// override is local to this export. A filename or a session label never affects
// either the crossing calculation or the archive paths.
export function prepareBatch(library) {
  const drivers = new Set();
  const races = library.map((entry) => {
    const field = entry.csv.trimStart().startsWith('{') ? parseField(entry.csv) : null;
    const rows = field?.rows || readRace(entry.csv);
    const race = rows[0].race;
    const complete = entry.complete === true;
    const imported = entry.imported !== false;
    rows.forEach((row) => drivers.add(row.car));
    const candidates = (field ? detectField(field, { complete }) : scanRace(rows, { complete })).filter(
      (s) => s.kind !== 'review'
    );
    return { race, complete, imported, candidates, stem: stemOf(race) };
  });
  const reserved = new Set(races.map((r) => r.stem.toUpperCase()));
  const used = new Set();
  for (const race of races) {
    const root = race.stem;
    if (used.has(root.toUpperCase())) {
      let suffix = 2;
      do {
        race.stem = root + '-' + suffix++;
      } while (reserved.has(race.stem.toUpperCase()) || used.has(race.stem.toUpperCase()));
    }
    used.add(race.stem.toUpperCase());
  }

  function select({ seconds = 180, driver = '', onlyConfirmed = false, allComplete = false } = {}) {
    const sessions = races.map((r, index) => {
      const complete = r.complete || allComplete;
      if (complete && !r.complete && !r.full) {
        const raw = library[index].csv;
        r.full = (
          raw.trimStart().startsWith('{')
            ? detectField(parseField(raw), { complete: true })
            : scanRace(readRace(raw), { complete: true })
        ).filter((s) => s.kind !== 'review');
      }
      const candidates = (complete && !r.complete ? r.full : r.candidates).filter(
        (s) => (!driver || s.names.includes(driver)) && (!onlyConfirmed || s.confirmed)
      );
      const selected = shortlist(candidates, { seconds });
      const list = makeReel(selected, seconds).map((s) =>
        demoStopClocks({ ...s, imported: r.imported })
      );
      return {
        race: r.race,
        stem: r.stem,
        imported: r.imported,
        complete,
        count: candidates.length,
        list,
        frames: framesAt(list),
      };
    });
    const active = sessions.filter((r) => r.frames > 0);
    const total = active.reduce((n, r) => n + r.frames, 0);
    return { sessions, active, total, overLimit: total > maxFrames };
  }
  return { drivers: [...drivers].sort(), select };
}

const sourceLabel = (r, tr) =>
  [
    r.imported ? tr('导入计时', 'Imported timing') : tr('模拟比赛', 'Fictional sample'),
    r.complete ? tr('已勾选含终点', 'Finish included') : tr('未检查终点', 'Finish excluded'),
  ].join(' · ');

function detail(r, tr, withDuration = true) {
  if (!r.frames) return tr('跳过，未选出有效片段', 'Skipped, no eligible shots');
  return (
    tr(
      `${r.count} 个候选 → ${r.list.length} 个镜头`,
      `${r.count} eligible → ${r.list.length} selected`
    ) + (withDuration ? ' · ' + secondsOf(r.frames) + ' s' : '')
  );
}

function check(signal) {
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
}

// Render sequentially. Only the encoded result is retained between races.
// Cancellation before the final save discards the entire partial archive.
export async function buildBatch({
  plan,
  options,
  video,
  painter,
  signal = new AbortController().signal,
  progress = () => {},
}) {
  const lang = options.lang,
    tr = languages(lang);
  const files = Object.create(null);
  const summary = plan.sessions.map((r) => [r.stem, sourceLabel(r, tr), detail(r, tr)].join('    '));
  if (!plan.active.length) throw Error(tr('没有可导出的镜头。', 'No shots to export.'));
  if (video && plan.overLimit)
    throw Error(tr('含视频时合计不能超过 180 秒。', 'Keep the total video time within 180 seconds.'));
  let done = 0,
    bytes = 0;
  for (const [index, r] of plan.active.entries()) {
    check(signal);
    const report = (f) => progress(((done + f * r.frames) / plan.total) * 0.96, r.stem, index + 1);
    report(0);
    await new Promise((resolve) => setTimeout(resolve, 0));
    check(signal);
    const { stem, list } = r;
    // Deliberately whitelist settings. Voice buffers and editor state are
    // unrelated to the races and must not be included in the new projects.
    const settings = {
      lang,
      quick: !!options.quick,
      tall: !!options.tall,
      sound: options.sound !== false,
      labels: options.labels !== false,
      caption: !!options.caption,
    };
    files[stem + '.srt'] = formatCaptions(list, lang);
    files[stem + '.gfd.json'] = JSON.stringify(
      { format: 'gapframe-director-1', list, options: settings },
      null,
      2
    );
    files[stem + '.notes.txt'] = [
      r.race,
      sourceLabel(r, tr),
      detail(r, tr),
      '',
      sourceNotes(list, lang),
    ].join('\n');
    if (video) {
      const result = await movie(painter, list, settings, report, signal);
      check(signal);
      bytes += result.blob.size;
      if (bytes > 250 * 1024 * 1024)
        throw Error(
          tr(
            '视频合计超过 250 MB，请缩短每场时长或仅导出工程。',
            'Videos exceed 250 MB. Shorten the cuts or export without video.'
          )
        );
      files[stem + '.' + result.ext] = result.blob;
    }
    report(1);
    done += r.frames;
  }
  files['batch-summary.txt'] = summary.join('\n') + '\n';
  progress(0.97);
  check(signal);
  const zip = await zipFiles(files);
  check(signal);
  return zip;
}

export function openBatch({
  library,
  settings = {},
  options = {},
  lang = 'zh',
  painter,
  modal,
  back,
  busy,
  inform,
}) {
  const tr = languages(lang),
    by = (id) => document.getElementById(id);
  let prepared;
  try {
    prepared = prepareBatch(library);
  } catch (error) {
    inform(error.message);
    return;
  }
  const cap = [15, 30, 60, 180].includes(settings.seconds) ? settings.seconds : 180;
  // Driver names come only from readRace's validated alphanumeric codes.
  const drivers = prepared.drivers
    .map((d) => `<option ${settings.driver === d ? 'selected' : ''} value="${d}">${d}</option>`)
    .join('');
  const limits = [15, 30, 60, 180]
    .map((s) => `<option value="${s}" ${cap === s ? 'selected' : ''}>${s} s</option>`)
    .join('');
  modal(
    tr('批量成片', 'Batch export'),
    `
    <p>${tr('每场单独自动选片，按比赛顺序剪辑。一个 ZIP 包含各场的工程、字幕和取材依据，可选附带视频。', 'Auto-pick shots separately for each race in lap order. Download one ZIP with projects, SRT files, source notes and optional videos.')}</p>
    <div class="fields filter">
      <label class="field">${tr('导出内容', 'Export')}<select id="batchMode">
        <option value="video">${tr('视频和工程', 'Videos & projects')}</option>
        <option value="project">${tr('仅工程和字幕', 'Projects & subtitles')}</option>
      </select></label>
      <label class="field">${tr('分辨率', 'Resolution')}<select id="batchQuality">
        <option value="720">720p</option><option value="1080">1080p</option>
      </select></label>
      <label class="field">${tr('每场最长', 'Limit per race')}<select id="batchSeconds">${limits}</select></label>
      <label class="field">${tr('主角', 'Focus')}<select id="batchDriver">
        <option value="">${tr('全部车手', 'All drivers')}</option>${drivers}
      </select></label>
    </div>
    <div class="choiceRow">
      <label class="toggle"><input type="checkbox" id="batchConfirmed" ${settings.onlyConfirmed ? 'checked' : ''}>${tr('只选有明确记录的动作', 'Recorded events only')}</label>
      <label class="toggle"><input type="checkbox" id="batchComplete">${tr('所有文件都含比赛终点', 'All files include the finish')}</label>
    </div>
    <p class="tiny">${tr('不勾选时沿用各场的终点设置。只对包含终点的比赛筛选冲线镜头。', 'Leave unchecked to keep each race’s finish setting. Only races marked complete get finish shots.')}</p>
    <div id="batchRows" style="max-height:min(230px,30dvh);overflow:auto;padding-right:4px"></div>
    <p class="tiny">${options.tall ? '9:16' : '16:9'} · 24 fps · ${tr('视频默认 MP4，必要时使用 MOV。沿用当前画面与音效设置，不混入编辑器配音。', 'MP4 or MOV. Uses current label, caption and sound settings. No voiceover is added.')}</p>
    <div id="batchSummary" aria-live="polite"></div>
    <p class="warning tiny" id="batchWarning" hidden></p>
    <progress id="batchProgress" max="100" value="0" hidden></progress>
    <p id="batchStatus" class="tiny" role="status" hidden></p>
    <div class="bodyactions">
      <button class="alt" id="batchCancel">${tr('返回扫描', 'Back to scan')}</button>
      <button class="primary" id="batchRender">${tr('导出 ZIP', 'Export ZIP')}</button>
    </div>`
  );
  const mode = by('batchMode'),
    quality = by('batchQuality'),
    confirmed = by('batchConfirmed'),
    duration = by('batchSeconds'),
    focus = by('batchDriver'),
    complete = by('batchComplete'),
    rows = by('batchRows'),
    warning = by('batchWarning'),
    summary = by('batchSummary'),
    start = by('batchRender'),
    cancel = by('batchCancel'),
    status = by('batchStatus'),
    bar = by('batchProgress');
  const controls = [mode, quality, confirmed, duration, focus, complete];
  let plan,
    controller = null;

  function enable() {
    const over = mode.value === 'video' && plan.overLimit;
    controls.forEach((el) => (el.disabled = !!controller));
    quality.disabled = !!controller || mode.value !== 'video';
    start.disabled = !!controller || over || !plan.active.length;
    warning.hidden = !over && !!plan.active.length;
    warning.textContent = over
      ? tr(
          '视频总长最多 180 秒。请缩短每场时长，或选择「仅工程和字幕」。',
          'Videos are limited to 180 seconds total. Shorten each race or select Projects & subtitles.'
        )
      : tr('没有符合条件的镜头。请调整筛选条件。', 'No eligible shots. Change the filters.');
    cancel.textContent = controller ? tr('取消导出', 'Cancel export') : tr('返回扫描', 'Back to scan');
    cancel.disabled = false;
  }

  function refresh() {
    if (controller) return;
    status.hidden = bar.hidden = true;
    const previous = by('modalMessage');
    if (previous) previous.hidden = true;
    plan = prepared.select({
      seconds: Number(duration.value),
      driver: focus.value,
      onlyConfirmed: confirmed.checked,
      allComplete: complete.checked,
    });
    rows.innerHTML = plan.sessions
      .map(
        (r) => `<div class="race-row" style="grid-template-columns:minmax(0,1fr) auto">
      <div><b style="overflow-wrap:anywhere">${r.stem}</b><p>${sourceLabel(r, tr)}</p>
      <p>${detail(r, tr, false)}</p></div>
      <span class="faded">${r.frames ? secondsOf(r.frames) + ' s' : tr('跳过', 'Skip')}</span>
      </div>`
      )
      .join('');
    const count = plan.active.length,
      n = plan.sessions.length;
    summary.textContent = tr(
      `导出 ${count} / ${n} 场，合计 ${secondsOf(plan.total)} 秒`,
      `Export ${count} of ${n} races · ${secondsOf(plan.total)} s total`
    );
    enable();
  }
  controls.forEach((control) => (control.onchange = refresh));
  cancel.onclick = () => {
    if (!controller) {
      back();
      return;
    }
    controller.abort();
    cancel.textContent = tr('正在取消', 'Stopping');
    cancel.disabled = true;
  };
  start.onclick = async () => {
    if (controller || start.disabled) return;
    const video = mode.value === 'video';
    controller = new AbortController();
    const signal = controller.signal;
    const progress = (fraction, stem, index) => {
      if (signal.aborted) return;
      const percent = Math.min(100, Math.floor(fraction * 100));
      bar.value = percent;
      const step = stem ? `${index} / ${plan.active.length} · ${stem}` : tr('正在打包', 'Packing ZIP');
      status.textContent = step + ' · ' + percent + '%';
    };
    let outcome;
    try {
      busy(true);
      enable();
      bar.hidden = status.hidden = false;
      const message = by('modalMessage');
      if (message) message.hidden = true;
      const zip = await buildBatch({
        plan,
        painter,
        video,
        signal,
        progress,
        options: { ...options, lang, quick: video ? quality.value === '720' : !!options.quick },
      });
      check(signal);
      save(zip, 'Gapframe-batch.zip');
      bar.value = 100;
      outcome = tr(
        `已打包 ${plan.active.length} 场比赛，下载文件为 Gapframe-batch.zip。`,
        `Packed ${plan.active.length} races in Gapframe-batch.zip.`
      );
    } catch (error) {
      bar.hidden = true;
      outcome =
        error?.name === 'AbortError' || signal.aborted
          ? tr('导出已取消，没有保存未完成的文件。', 'Export cancelled. No partial archive was saved.')
          : tr('导出失败。', 'Export failed. ') + String(error?.message || error).slice(0, 240);
    } finally {
      controller = null;
      busy(false);
      enable();
      status.textContent = outcome;
    }
  };
  refresh();
}
