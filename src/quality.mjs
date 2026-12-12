// Local consistency checks on racing data. No client or network calls.
import { analyze, secondsToMs } from './model.mjs';
import { makeWindow } from './window.mjs';
export function archived(s, now = Date.now()) {
  return (
    s.session_name === 'Race' &&
    !s.is_cancelled &&
    Number.isSafeInteger(s.session_key) &&
    Date.parse(s.date_end) + 30 * 60 * 1000 < now
  );
}
export function eligible(results) {
  const winner = results.find((r) => r.position === 1);
  if (!winner || !Number.isInteger(winner.number_of_laps) || winner.number_of_laps < 4) return [];
  return results
    .filter(
      (r) =>
        ![r.dsq, r.dns, r.dnf].some(Boolean) &&
        r.number_of_laps === winner.number_of_laps &&
        Number.isInteger(r.position) &&
        Number.isFinite(r.gap_to_leader) &&
        Number.isInteger(r.driver_number)
    )
    .sort((a, b) => a.position - b.position);
}
function noteForPair(r, first, second) {
  const cars = new Set();
  if (r.driver_number != null) cars.add(Number(r.driver_number));
  const groups = (r.message || '')
    .toUpperCase()
    .matchAll(/\bCARS?\s+(\d{1,3}\b(?:(?:\s*[,/&]\s*|\s+AND\s+)\d{1,3}\b)*)/g);
  for (const group of groups) for (const code of group[1].match(/\d+/g)) cars.add(Number(code));
  return cars.has(first) || cars.has(second);
}
// Use structured flags before text. A steward inquiry can mention a safety
// car without announcing a deployment, and some feeds abbreviate it to VSC.
export function intervention(r) {
  if (r.flag === 'RED' || /^RED FLAG\b/i.test(r.message)) return 'red';
  if (/^(?:VSC|VIRTUAL SAFETY CAR)\b/i.test(r.message)) return 'virtual';
  if (r.category === 'SafetyCar' || /^SAFETY CAR (?:DEPLOYED|IN THIS LAP|LIGHTS)/i.test(r.message))
    return 'safety';
  return '';
}
export function auditPair({ first, second, laps, results, pit, control }) {
  const rows = eligible(results);
  const a = rows.find((r) => r.driver_number === first),
    b = rows.find((r) => r.driver_number === second);
  if (!a || !b || first === second)
    throw Error('请选择两位同圈完赛的车手。 / Select two distinct finishers on the lead lap.');
  for (const group of [results, laps, control, pit]) {
    if (group.some((item) => item.session_key !== a.session_key)) throw Error('Mixed sessions.');
  }
  if (!control.length || !control.some((r) => /CHEQUERED FLAG|SESSION FINISHED/i.test(r.message)))
    throw Error('尚不能确认完赛。 / No end-of-session message.');
  const pairMessages = control.filter((r) => noteForPair(r, first, second));
  if (pairMessages.some((r) => /PENALTY|DISQUALIF|INVESTIGATED AFTER THE RACE/i.test(r.message)))
    throw Error(
      '有涉及所选车手的赛后调查或处罚记录。为避免混淆赛果和过线时间，请换一组车手或导入已核对的 CSV。 / Post-race inquiry or penalty flagged. Use verified crossings instead.'
    );
  const last = a.number_of_laps;
  const margin = secondsToMs(b.gap_to_leader) - secondsToMs(a.gap_to_leader);
  const pair = [first, second];
  const warnings = [];
  for (const count of [10, 5, 3]) {
    if (count >= last) continue;
    if (pit.some((p) => pair.includes(p.driver_number) && p.lap_number >= last - count)) continue;
    if (control.some((r) => r.lap_number >= last - count && intervention(r))) continue;
    try {
      const rows = makeWindow(laps, results, first, second, count, margin / 1000);
      if (pairMessages.some((r) => /DELETED/i.test(r.message) && r.lap_number >= last - count))
        warnings.push('deleted');
      if (count < 10) warnings.push('short');
      return { rows, warnings };
    } catch (e) {
      if (!/Absent or duplicate|nonpositive|Out-lap|Invalid seconds/.test(e.message)) throw e;
    }
  }
  throw Error(
    '末段有进站、中断或计时缺失，无法可靠反推。请换一组车手或导入 CSV。 / No clean closing window. Check stops, interruptions or missing laps.'
  );
}

// Only compare neighbours in the final classification. The shortlist is an
// editorial starting point, not an assertion of on-track proximity all race.
export function shortlist(data) {
  const finishers = eligible(data.results);
  for (const [i, driver] of finishers.entries()) {
    if (
      driver.position < 1 ||
      driver.gap_to_leader < 0 ||
      (i === 0 && (driver.position !== 1 || driver.gap_to_leader !== 0)) ||
      (i > 0 &&
        (driver.position === finishers[i - 1].position ||
          driver.gap_to_leader < finishers[i - 1].gap_to_leader))
    )
      throw Error('Check positions and classified margins. / 请核对赛果顺序与完赛差距。');
  }
  if (
    data.control.some(
      (row) => intervention(row) && (!Number.isSafeInteger(row.lap_number) || row.lap_number < 1)
    )
  )
    throw Error('Missing intervention lap. / 赛会干预消息缺少圈号。');
  const options = [];
  for (let i = 1; i < finishers.length; i++) {
    const a = finishers[i - 1],
      b = finishers[i];
    if (b.position !== a.position + 1) continue;
    const first = a.driver_number,
      second = b.driver_number;
    let sample;
    try {
      sample = auditPair({ ...data, first, second });
    } catch (e) {
      if (/penalty flagged|No clean closing window|No end-of-session/.test(e.message)) continue;
      throw e;
    }
    const analysis = analyze(sample.rows, sample.rows.length - 1);
    options.push({ first, second, position: a.position, analysis, warnings: sample.warnings });
  }
  // Give three different pairs a chance: the leaders, a reversal and a close gap.
  const picked = [];
  const choose = (item, story = 0) => {
    if (!item || picked.length === 3 || picked.some((x) => x.first === item.first)) return;
    picked.push({ ...item, story });
  };
  choose(options.find((o) => o.position === 1));
  const changes = options
    .filter((o) => o.analysis.stories[0].kind === 'flip')
    .sort((a, b) => b.analysis.stories[0].to.lap - a.analysis.stories[0].to.lap);
  for (const o of changes) {
    if (!picked.some((x) => x.first === o.first)) {
      choose(o);
      break;
    }
  }
  const close = [...options].sort(
    (a, b) => Math.abs(a.analysis.stories[2].change) - Math.abs(b.analysis.stories[2].change)
  );
  for (const o of close) {
    // Avoid two identical “closest on lap N” headlines for different pairs.
    const near = o.analysis.stories[2];
    const repeats = picked.some((item) => {
      const previous = item.analysis.stories[item.story];
      return previous.kind === 'near' && previous.to.lap === near.to.lap;
    });
    const angle = repeats ? o.analysis.stories.findIndex((s) => s.kind === 'span') : 2;
    choose(o, angle);
  }
  return picked;
}
