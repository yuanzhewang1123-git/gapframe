import { sec, strategic } from './events.mjs';
import { clockNote } from './service.mjs';

export function findingTitle(s, lang = 'zh') {
  const cn = lang === 'zh',
    t = s.trace;
  if (!t) return '';
  const tr = (a, b) => (cn ? a : b);
  if (t.group === 'pass' && s.archive)
    return tr('超车候选 · 守住两圈', 'Pass candidate · held for two laps');
  if (t.group === 'pit') {
    const after = strategic(s).after;
    return (
      (s.kind === 'under' ? tr('早停', 'Undercut') : tr('晚停', 'Overcut')) +
      tr(
        after > 0 ? '后领先' : after < 0 ? '未反超' : '后持平',
        after > 0 ? ' · ahead' : after < 0 ? ' · still behind' : ' · level'
      )
    );
  }
  if (t.group === 'offset' && t.cycle) {
    const label = {
      restored: ['追回原有位置', 'Position regained'],
      temporary: ['停完后优势消失', 'Temporary order'],
      open: ['停站尚未对齐', 'Open pit cycle'],
      changed: ['停完后顺序改变', 'Order changed'],
      unchanged: ['停完后次序不变', 'Order held'],
      level: ['对齐时有平手', 'Level reading'],
    };
    return label[t.cycle.verdict][cn ? 0 : 1];
  }
  const byCode = {
    signal: ['来回换位信号', 'Possible exchange'],
    team: ['队友换位', 'Team-mate swap'],
    order: ['顺序改变，原因待核', 'Unexplained swap'],
    inlap: ['进站前已换位', 'In-lap swap'],
    brief: ['换位观察期不足', 'Short-lived change'],
    mixed: ['进站与赛道变化交叠', 'Mixed pit and track evidence'],
    slow: ['停车异常', 'Long service'],
    abnormal: ['异常时间跳变', 'Unusual time loss'],
    pending: ['停站未对齐', 'Open pit cycle'],
    settled: ['少停一次的差距', 'Interim pit gap'],
    unequal: ['停站错位时换位', 'Off-cycle swap'],
    return: ['反超再被追回', 'Pass and repass'],
    sector: ['同圈反超与回击', 'Same-lap reply'],
    sustained: ['持续换位', 'Sustained gain'],
    close: ['持续缠斗', 'Close battle'],
    line: ['近距离冲线', 'Photo finish'],
  };
  if (t.turns > 2) return tr('来回交锋', 'Repeated exchanges');
  return (byCode[t.code] || ['待核实', 'Review'])[cn ? 0 : 1];
}
export function findingLine(s, lang = 'zh', short = false) {
  const cn = lang === 'zh',
    tr = (a, b) => (cn ? a : b),
    t = s.trace,
    [a, b] = s.names;
  if (!t) return '';
  const state = (x) =>
    x === 0
      ? tr('并列', 'level')
      : tr((x > 0 ? '领先' : '落后') + sec(x) + ' 秒', sec(x) + 's ' + (x > 0 ? 'ahead' : 'behind'));
  const move = tr(
    a + ' 从落后 ' + sec(s.deficit) + ' 秒到' + state(s.observed) + '。',
    a + ' went from ' + sec(s.deficit) + 's behind to ' + state(s.observed) + '.'
  );
  if (t.group === 'pit') {
    const first = s.names[t.early],
      late = s.names[1 - t.early];
    const stops = tr(
      first + ' 第 ' + s.lap + ' 圈停，' + late + ' 第 ' + t.lateLap + ' 圈停。',
      first + ' stopped on lap ' + s.lap + ', ' + late + ' on ' + t.lateLap + '. '
    );
    const result = tr(
      a + ' 原本落后 ' + sec(s.deficit) + ' 秒，第 ' + t.to + ' 圈末' + state(s.observed) + '。',
      a +
        ' trailed by ' +
        sec(s.deficit) +
        's and was ' +
        state(s.observed) +
        ' at the end of lap ' +
        t.to +
        '.'
    );
    const exit =
      t.code === 'exit' ? tr('出口附近另有换位信号。', ' A swap was logged near the exit.') : '';
    return (short ? '' : stops) + result + exit;
  }
  if (t.group === 'duel')
    return tr(
      a + ' 连续 ' + (t.to - t.from + 1) + ' 圈紧跟 ' + b + '，最近只差 ' + sec(t.closest) + ' 秒。',
      a +
        ' was within 1s of ' +
        b +
        ' for ' +
        (t.to - t.from + 1) +
        ' laps. Closest gap ' +
        sec(t.closest) +
        's.'
    );
  if (t.group === 'exchange') {
    if (t.code === 'signal')
      return tr(
        '同圈两条相反信号，计时点未证实中间次序。保留复核。',
        'Two opposite signals, no intervening timing line confirms the intermediate order.'
      );
    return tr(
      '两车换位 ' + t.turns + ' 次，最后 ' + (t.net ? a : b) + ' 在前。',
      t.turns + ' position exchanges. ' + (t.net ? a : b) + ' ended ahead.'
    );
  }
  if (t.group === 'offset') {
    if (t.code === 'unequal') {
      const p = t.cycle?.during;
      const movement = tr(
        '第 ' + s.lap + ' 圈，' + a + ' 排到 ' + b + ' 前面。',
        'Lap ' + s.lap + '. ' + a + ' moves ahead of ' + b + '. '
      );
      const count = p
        ? tr(
            '此时 ' + a + ' 已停 ' + p.a + ' 次，' + b + ' 已停 ' + p.b + ' 次。',
            a + ' has ' + p.a + ' stops, ' + b + ' has ' + p.b + '. '
          )
        : '';
      return (
        movement + count + (t.direct ? tr('同时有换位记录。', 'A matching exchange was recorded.') : '')
      );
    }
    return tr(
      a + ' 先停，第 ' + t.rawLap + ' 圈末' + state(s.rawFirst) + '。' + b + ' 此时尚未完成同轮停站。',
      a +
        ' stopped first and was ' +
        state(s.rawFirst) +
        ' on lap ' +
        t.rawLap +
        '. ' +
        b +
        ' had yet to complete its stop.'
    );
  }
  if (t.group === 'finish')
    return tr(
      a + ' 与 ' + b + ' 的末圈过线差 ' + sec(s.gap) + ' 秒。',
      'Final crossing gap ' + sec(s.gap) + 's.'
    );
  if (t.code === 'sustained')
    return (
      move +
      (short
        ? ''
        : s.confirmed
          ? tr('输入有已核实超车标记。', ' Pass marked in the input.')
          : tr(
              '换位记录与过线顺序吻合，原因待核。',
              ' The feed agrees with the order. Verify the cause.'
            ))
    );
  if (t.code === 'team')
    return move + tr('队友之间可能有车队指令。', ' Team instructions are possible.');
  if (t.code === 'inlap')
    return tr(
      '进站前第二计时段末，' + a + ' 已领先 ' + b + ' ' + sec(s.observed) + ' 秒。',
      'Before pit entry ' + a + ' already led ' + b + ' by ' + sec(s.observed) + 's at sector two.'
    );
  if (t.code === 'mixed' || t.code === 'slow')
    return tr(
      '两车在停站前后交换了状态，存在其他影响因素，无法单独归因。',
      'This window has competing evidence. Review the timing before attributing the outcome.'
    );
  return move;
}
export function findingReason(s, lang = 'zh') {
  const t = s.trace;
  if (!t) return '';
  const cn = lang === 'zh',
    tr = (a, b) => (cn ? a : b);
  const lines = [];
  if (t.group === 'pit') {
    lines.push(
      t.base === 'S2'
        ? tr(
            '首停圈内已换位，起点改用进站前的第二计时段末。',
            'Order changed on the in-lap. The baseline is the second sector before pit entry.'
          )
        : tr(
            '起点取先停车进站前的上一圈末。',
            'Baseline is the last full crossing before the first stop.'
          )
    );
    if (t.post > t.lateLap)
      lines.push(
        tr(
          '终点取后停车驶出维修区后第一次完成该圈时的共同过线差，不等同于出口瞬间。',
          'The comparison uses the completed out-lap, not the instant of pit exit.'
        )
      );
    if (s.archive?.follow) {
      const [lap, aa, bb] = s.archive.follow;
      const gap = bb - aa;
      lines.push(
        tr(
          '再看第 ' +
            lap +
            ' 圈末，' +
            (gap === 0
              ? '两车持平。'
              : s.names[0] + (gap > 0 ? ' 领先 ' : ' 落后 ') + sec(gap) + ' 秒。'),
          'At the next crossing on lap ' +
            lap +
            ', ' +
            (gap === 0
              ? 'the cars were level.'
              : s.names[0] + ' was ' + sec(gap) + 's ' + (gap > 0 ? 'ahead.' : 'behind.'))
        )
      );
    }
    if (t.spread > 1)
      lines.push(
        tr(
          '首停前相隔 ' + t.spread + ' 个名次，窗口后顺序反转并有出口换位信号。',
          'The pair were ' + t.spread + ' places apart. The order reversed with a rejoin signal.'
        )
      );
    if (t.slow)
      lines.push(
        tr(
          '至少一次停车作业达到 5 秒，请核实额外作业或延误。',
          'At least one stop lasted 5s or longer. Check for delays.'
        )
      );
    lines.push(
      tr(
        '只能判断窗口结束时谁在前，无法从计时确认车队意图或单独分离轮胎收益。',
        'The result describes running order. Intent and tyre effect need separate evidence.'
      )
    );
  } else if (t.group === 'offset') {
    lines.push(
      tr(
        '两车停站进度不同。此时的名次和差距不计为等停站次数下的净换位。',
        'Unequal stop counts. These gaps are excluded from the equal-cycle gains.'
      )
    );
    const v = t.cycle?.verdict;
    if (v === 'restored')
      lines.push(
        tr(
          '两车这轮进站前后顺序没变。中间可以发生真实赛道超车，整轮停站下来并没有多赢一个位置。',
          'The order before and after this cycle is the same. A track pass can recover a place without a net gain.'
        )
      );
    if (v === 'temporary')
      lines.push(
        tr(
          '临时排在前面的车在停站对齐后又回到了后面。',
          'The temporary leader was behind again once both stops counted.'
        )
      );
    if (v === 'changed')
      lines.push(
        tr(
          '这轮停站前后相对次序改变，原因仍需结合赛况核对。',
          'The order changed across the full cycle. Verify why before publishing.'
        )
      );
    if (v === 'open')
      lines.push(
        tr(
          '没有完整可比的前后计时，保留为未结算。',
          'No complete before and after comparison is available.'
        )
      );
    if (v === 'level')
      lines.push(tr('有一端读数相同，无法确认先后。', 'A tied reading leaves the order unresolved.'));
    if (t.cycle?.after)
      lines.push(
        tr(
          '第 ' + t.cycle.after.lap + ' 圈末恢复可比。',
          'Compare again at the end of lap ' + t.cycle.after.lap + '.'
        )
      );
  } else if (t.group === 'duel')
    lines.push(
      tr(
        '相邻、同停站次数，连续至少三圈的过线差不超过 1 秒。这是贴近的证据，无法证明每个弯都有攻防。',
        'Adjacent on equal stop counts for at least three crossings within 1s. Proximity alone cannot establish an attack.'
      )
    );
  else if (t.group === 'pass' || t.group === 'exchange' || t.group === 'review') {
    if (t.held != null)
      lines.push(
        tr(
          '随后有 ' + t.held + ' 个可比圈仍保持次序。',
          'Order held over ' + t.held + ' comparable subsequent crossings.'
        )
      );
    if (t.signals?.length)
      lines.push(
        tr(
          '同组换位信号 ' + t.signals.length + ' 条，已合并时间接近的跳动。',
          t.signals.length + ' raw signals for this pair. Sensor bursts are grouped.'
        )
      );
    if (t.code === 'slow')
      lines.push(
        tr(
          '停车静止超过 10 秒，可能涉及额外作业或故障。',
          'A stationary interval exceeded 10s. Check for extra work or a fault.'
        )
      );
    if (!s.confirmed)
      lines.push(
        tr(
          '名次信号不保证在赛道上完成超车，发布前对照赛报或录像。',
          'Position messages can include non-racing changes. Check the race report or footage.'
        )
      );
  }
  if (t.yellow)
    lines.push(
      tr('窗口附近有局部黄旗，需核对赛段和时间。', 'A local yellow was recorded. Check sector and time.')
    );
  return lines.join(cn ? '' : ' ');
}
export function findingNotes(s, lang = 'zh') {
  const t = s.trace;
  if (!t) return '';
  const proof = proofSamples(s).map((v) =>
    [
      v.label,
      v.posA ? 'P' + v.posA : '',
      s.names[0],
      sec(v.a) + (v.flags & 1 ? ' PIT' : ''),
      v.posB ? 'P' + v.posB : '',
      s.names[1],
      sec(v.b) + (v.flags & 2 ? ' PIT' : ''),
      (v.delta < 0 ? '−' : v.delta > 0 ? '+' : '') + sec(v.delta) + ' s',
    ]
      .filter(Boolean)
      .join('  ')
  );
  return [
    t.race + ' · ' + findingTitle(s, lang),
    findingLine(s, lang),
    findingReason(s, lang),
    t.group === 'pit' ? clockNote(s, lang) : '',
    ...proof,
  ]
    .filter(Boolean)
    .join('\n');
}

export function findingOutcome(s, lang = 'zh') {
  const cn = lang === 'zh',
    t = s.trace;
  if (!t) return null;
  if (t.group === 'exchange') {
    const leader = t.net ? 0 : 1;
    return {
      leader,
      title: s.names[leader] + (cn ? ' 最终在前' : ' ended ahead'),
      value: 'L' + (t.turnLaps?.at(-1) ?? s.lap),
    };
  }
  if (t.group === 'duel') {
    return {
      leader: 1,
      title: 'L' + t.from + '–' + t.to + (cn ? ' 最小过线差' : ' closest'),
      value: sec(t.closest) + ' s',
    };
  }
  if (t.group === 'pass' && !s.confirmed) {
    return {
      leader: 0,
      title: s.names[0] + (cn ? ' 圈末在前' : ' ahead at the line'),
      value: 'L' + s.lap,
    };
  }
  if (t.group === 'pit') {
    const after = strategic(s).after;
    return {
      leader: after === 0 ? null : after > 0 ? 0 : 1,
      title:
        'L' +
        t.to +
        ' ' +
        s.names[0] +
        (cn
          ? after > 0
            ? ' 领先'
            : after < 0
              ? ' 落后'
              : ' 持平'
          : after > 0
            ? ' ahead'
            : after < 0
              ? ' behind'
              : ' level'),
      value: sec(after) + ' s',
    };
  }
  return null;
}

export function proofSamples(s) {
  const t = s.trace;
  const rows = t.proof.map(([lap, a, b, flags, countA, countB, posA, posB]) => ({
    lap,
    label: 'L' + lap,
    a,
    b,
    delta: b - a,
    flags,
    countA,
    countB,
    posA,
    posB,
  }));
  const point = t.baseTime || t.sectorTime;
  if (point) {
    const [a, b] = point,
      sector = t.baseTime ? 'S2' : t.sector.toUpperCase();
    const i = rows.findIndex((r) => r.lap === s.lap);
    rows.splice(i < 0 ? 1 : i, 0, {
      lap: s.lap,
      label: 'L' + s.lap + ' ' + sector,
      a,
      b,
      delta: b - a,
      flags: 0,
    });
  }
  return rows;
}
