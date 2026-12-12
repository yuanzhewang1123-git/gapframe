// Pure timing model. Every margin is B's crossing time minus A's, in integer ms.
export function referenceURL(raw) {
  const value = raw.trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password)
      return url.href.replaceAll('(', '%28').replaceAll(')', '%29');
  } catch {
    /* Reject incomplete or non-HTTPS citations. */
  }
  throw Error('请使用不含登录信息的 HTTPS 网址。 / Supply an HTTPS source without credentials.');
}
export const sec = (ms) => (Math.abs(ms) / 1000).toFixed(3);
export const signed = (ms) => (ms < 0 ? '−' : ms > 0 ? '+' : '') + sec(ms);

export function secondsToMs(value, row = 0) {
  const s = typeof value === 'number' || typeof value === 'string' ? String(value).trim() : '';
  if (!/^[+-]?\d{1,5}(?:\.\d{1,3})?$/.test(s))
    throw Error('第 ' + row + ' 行秒数无效。请用数字，最多三位小数。 / Invalid seconds at row ' + row);
  return Math.round(Number(s) * 1000) || 0;
}

export function validateRows(rows) {
  if (!Array.isArray(rows) || rows.length < 3 || rows.length > 201)
    throw Error('需要 3–201 个连续圈末记录。 / Supply 3–201 consecutive crossings.');
  rows.forEach(({ lap, gap }, i) => {
    if (
      !Number.isSafeInteger(lap) ||
      lap < 1 ||
      lap > 999 ||
      !Number.isSafeInteger(gap) ||
      Math.abs(gap) >= 100000000
    )
      throw Error('记录无效 / Invalid data at row ' + (i + 2));
    if (i && lap !== rows[i - 1].lap + 1)
      throw Error('圈号缺失、重复或顺序错误。 / Check lap order at row ' + (i + 2));
  });
  return rows;
}

export function parseCSV(text) {
  if (text.length > 65536) throw Error('文件过大 / File exceeds 64 KB');
  const lines = text.trim().split(/\r\n|\n|\r/);
  if (lines.shift().toLowerCase().replace(/\s/g, '') !== 'lap,gap_s')
    throw Error('请使用表头 lap,gap_s / Expected header lap,gap_s');
  return validateRows(
    lines.map((line, i) => {
      const parts = line.split(',').map((s) => s.trim());
      if (parts.length !== 2 || !/^\d{1,3}$/.test(parts[0]))
        throw Error('检查圈号和列数 / Check row ' + (i + 2));
      return { lap: Number(parts[0]), gap: secondsToMs(parts[1], i + 2) };
    })
  );
}

// A known, unpenalized finish margin is the only anchor. L(n) links n-1 to n.
// Reconstruct only consecutive, matched laps. No infilling or start-time estimates.
export function backwards(pairs, finishMs) {
  if (pairs.length < 2 || pairs.length > 200) throw Error('Need 2–200 complete pairs.');
  const out = [{ lap: pairs.at(-1).lap, gap: finishMs }];
  for (const { lap, aMs, bMs } of [...pairs].reverse()) {
    if (lap !== out[0].lap || ![aMs, bMs].every((n) => Number.isSafeInteger(n) && n > 0))
      throw Error('Missing, nonpositive or misordered lap ' + lap);
    out.unshift({ lap: lap - 1, gap: out[0].gap - (bMs - aMs) });
  }
  return validateRows(out);
}

export function analyze(rows, count) {
  validateRows(rows);
  if (!Number.isInteger(count) || count < 2 || count >= rows.length)
    throw Error('Invalid interval count');
  const points = rows.slice(-count - 1);
  const intervals = points.slice(1).map((to, i) => ({
    from: points[i],
    to,
    change: to.gap - points[i].gap,
  }));
  const lastChange = intervals.filter((p) => p.from.gap * p.to.gap < 0).at(-1);
  // Latest lap wins identical magnitudes. A tie is not an overtake.
  const largest = intervals.reduce((a, b) => (Math.abs(a.change) > Math.abs(b.change) ? a : b));
  const closest = points.reduce((a, b) => (Math.abs(a.gap) < Math.abs(b.gap) ? a : b));
  const start = points[0],
    end = points.at(-1);
  const span = { kind: 'span', from: start, to: end, change: end.gap - start.gap };
  const peak = { ...(lastChange || largest), kind: lastChange ? 'flip' : 'peak' };
  const near = { kind: 'near', from: closest, to: closest, change: closest.gap };
  return { points, start, end, count, stories: lastChange ? [peak, span, near] : [span, peak, near] };
}

export function writeStory(race, analysis, story, lang) {
  const cn = lang === 'zh',
    tr = (z, e) => (cn ? z : e);
  const { a, b } = race,
    { count, start, end } = analysis;
  const { from, to, change, kind } = story;
  const who = (x) => (x > 0 ? a : b);
  const other = (x) => (x > 0 ? b : a);
  const label = (x) => (x === 0 ? tr('持平', 'Level') : who(x) + ' ' + sec(x) + 's');
  const status = (p) =>
    p.gap === 0
      ? tr('两车持平', 'the pair were level')
      : tr(who(p.gap) + ' 领先 ' + sec(p.gap) + ' 秒', who(p.gap) + ' led by ' + sec(p.gap) + 's');
  const at = (p) =>
    tr('第 ' + p.lap + ' 圈结束时，' + status(p) + '。', 'After lap ' + p.lap + ', ' + status(p) + '.');
  const delta = sec(change);
  const gain =
    change === 0
      ? tr('两车用时相同', 'Both took the same time')
      : tr(who(change) + ' 累计快了 ' + delta + ' 秒', who(change) + ' gained ' + delta + 's');
  const closer = Math.abs(end.gap) < Math.abs(start.gap);
  let title, tag, metric, deck, cues, news;
  const detail = (p) => 'L' + p.lap + '  ' + label(p.gap);
  const between = detail(from) + '   →   ' + detail(to);
  const interval = tr(
    '第 ' + (start.lap + 1) + ' 至 ' + end.lap + ' 圈',
    'Laps ' + (start.lap + 1) + '–' + end.lap
  );
  if (kind === 'flip') {
    tag = tr('顺序反转', 'Order change');
    title = tr(
      '第 ' + to.lap + ' 圈，' + who(change) + ' 由落后到领先',
      who(change) + ' turns it around on lap ' + to.lap
    );
    metric = tr('单圈净优势', 'One-lap gain');
    deck = between;
    cues = [
      at(from),
      tr(
        '第 ' + to.lap + ' 圈，' + who(change) + ' 快了 ' + delta + ' 秒。',
        who(change) + ' was ' + delta + 's quicker on lap ' + to.lap + '.'
      ),
      tr(
        '这一圈结束时，' + who(change) + ' 已领先 ' + sec(to.gap) + ' 秒。',
        'At the line, ' + who(change) + ' was ' + sec(to.gap) + 's ahead.'
      ),
    ];
    news = tr(
      who(change) +
        ' 在第 ' +
        to.lap +
        ' 圈比 ' +
        other(change) +
        ' 快了 ' +
        delta +
        ' 秒，过线时从落后 ' +
        sec(from.gap) +
        ' 秒变为领先 ' +
        sec(to.gap) +
        ' 秒。',
      who(change) +
        ' outpaced ' +
        other(change) +
        ' by ' +
        delta +
        's on lap ' +
        to.lap +
        ', turning a ' +
        sec(from.gap) +
        's deficit into a ' +
        sec(to.gap) +
        's lead at the line.'
    );
  } else if (kind === 'span') {
    tag = tr('区间走势', 'Window trend');
    const reversal = start.gap * end.gap < 0;
    title = !change
      ? tr(count + ' 圈过后，差距不变', 'Same gap after ' + count + ' laps')
      : reversal
        ? tr(
            '这 ' + count + ' 圈，' + who(change) + ' 追回多少？',
            'How much did ' + who(change) + ' gain in ' + count + ' laps?'
          )
        : tr(
            count + ' 圈里，' + who(change) + (closer ? ' 缩小差距' : ' 拉开差距'),
            who(change) + (closer ? ' closes in' : ' pulls away') + ' over ' + count + ' laps'
          );
    metric = tr(count + ' 圈净变化', 'Net ' + count + '-lap change');
    deck = between;
    cues = [
      at(start),
      tr('接下来 ' + count + ' 圈，' + gain + '。', gain + ' over the next ' + count + ' laps.'),
      at(end),
    ];
    news = tr(
      interval + '，' + gain + '。' + at(start) + at(end),
      gain + ' over laps ' + (start.lap + 1) + '–' + end.lap + '. ' + at(start) + ' ' + at(end)
    );
    if (closer && !reversal && end.gap !== 0 && change) {
      const remainedAhead = analysis.points.every((p) => p.gap * end.gap > 0);
      title = remainedAhead
        ? tr(
            count + ' 圈追击，' + who(end.gap) + ' 仍领先',
            who(end.gap) + ' stays ahead after ' + count + ' laps'
          )
        : tr(
            '第 ' + end.lap + ' 圈末，' + who(end.gap) + ' 领先',
            who(end.gap) + ' leads at the end of lap ' + end.lap
          );
      metric = tr(who(change) + ' 追回', who(change) + ' gained');
      cues = [
        at(start),
        tr(
          '随后 ' + count + ' 圈，' + who(change) + ' 追回 ' + delta + ' 秒。',
          gain + ' over the next ' + count + ' laps.'
        ),
        tr(
          '到第 ' + end.lap + ' 圈末，差距为 ' + sec(end.gap) + ' 秒。',
          'By lap ' + end.lap + ', the gap was ' + sec(end.gap) + 's.'
        ),
      ];
      news = tr(
        interval +
          '，' +
          who(change) +
          ' 将与 ' +
          who(end.gap) +
          ' 的差距从 ' +
          sec(start.gap) +
          ' 秒缩小到 ' +
          sec(end.gap) +
          ' 秒，追回 ' +
          delta +
          ' 秒。',
        who(change) +
          ' cut ' +
          who(end.gap) +
          '’s advantage from ' +
          sec(start.gap) +
          's to ' +
          sec(end.gap) +
          's over laps ' +
          (start.lap + 1) +
          '–' +
          end.lap +
          ', gaining ' +
          delta +
          's.'
      );
    }
  } else if (kind === 'peak') {
    tag = tr('单圈变化', 'Biggest swing');
    title = change
      ? tr('第 ' + to.lap + ' 圈，差距变化最大', 'Biggest swing on lap ' + to.lap)
      : tr('各圈差距相同', 'No change at the line');
    metric = tr('最大单圈变化', 'Largest one-lap swing');
    deck = between;
    cues = [
      at(from),
      tr(
        '第 ' +
          to.lap +
          ' 圈，' +
          (change ? who(change) + ' 快了 ' + delta + ' 秒' : '两车用时相同') +
          '。',
        gain + ' on lap ' + to.lap + '.'
      ),
      at(to),
    ];
    news = tr(
      interval +
        '中，单圈差距变化的最大值为 ' +
        delta +
        ' 秒。第 ' +
        to.lap +
        ' 圈，' +
        (change ? who(change) + ' 快了 ' + delta + ' 秒' : '两车用时相同') +
        '。',
      'Across laps ' +
        (start.lap + 1) +
        '–' +
        end.lap +
        ', the largest single-lap swing was ' +
        delta +
        's. ' +
        gain +
        ' on lap ' +
        to.lap +
        '.'
    );
  } else {
    tag = tr('最小差距', 'Closest gap');
    title = tr('第 ' + to.lap + ' 圈，两车差距最小', 'Closest at the line on lap ' + to.lap);
    metric = tr('最小过线差距', 'Closest margin');
    deck = 'L' + start.lap + '–' + end.lap + '   /   ' + detail(to);
    cues = [
      tr(
        '比较第 ' + start.lap + ' 到第 ' + end.lap + ' 圈的过线记录。',
        'Compare the crossings from lap ' + start.lap + ' through ' + end.lap + '.'
      ),
      tr(
        '两车的圈末差距在第 ' + to.lap + ' 圈最小。',
        'The closest crossing was at the end of lap ' + to.lap + '.'
      ),
      tr('这次过线时，' + status(to) + '。', 'At that crossing, ' + status(to) + '.'),
    ];
    news = tr(
      '在第 ' +
        start.lap +
        ' 至 ' +
        end.lap +
        ' 圈的过线记录中，两车的最小差距为 ' +
        delta +
        ' 秒。' +
        at(to),
      'The closest gap at the line from lap ' +
        start.lap +
        ' through ' +
        end.lap +
        ' was ' +
        delta +
        's. ' +
        at(to)
    );
  }
  const formula =
    kind === 'near'
      ? 'min |' + tr('过线差', 'gap') + '| = ' + delta + ' s'
      : '(' + signed(to.gap) + ') − (' + signed(from.gap) + ') = ' + signed(change) + ' s';
  return { kind, title, tag, metric, deck, delta, cues, news, formula, label, status, detail };
}

export function subtitle(cues) {
  const stamp = (n) => '00:00:' + String(n).padStart(2, '0') + ',000';
  return cues
    .map((line, i) => [i + 1, stamp(i * 5) + ' --> ' + stamp((i + 1) * 5), line, ''].join('\n'))
    .join('\n');
}
