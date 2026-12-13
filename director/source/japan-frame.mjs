import { ramp, rect, txt, sans, mono, accent } from './type.mjs';
import { trackingLabels } from './pit-graphics.mjs';
import { seconds, stopTime, storyAt } from './japan.mjs';

function gain(value, cn) {
  if (value === 0) return cn ? '差距不变' : 'No change';
  return (
    (cn ? (value > 0 ? '追回 ' : '差距扩大 ') : value > 0 ? 'Closed by ' : 'Grew by ') +
    seconds(value) +
    ' s'
  );
}
export function headline(x, cn) {
  const { phase, focus: a, other: b, laneEdge, gap } = x;
  if (phase === 0 || phase === 5 || phase === 2) {
    const adjective =
      gap == null
        ? cn
          ? '无读数'
          : 'No reading'
        : cn
          ? gap > 0
            ? '领先'
            : '落后'
          : gap > 0
            ? 'ahead'
            : 'behind';
    return {
      name: a.code,
      label: (x.temporary ? (cn ? '暂时' : 'Temporary · ') : '') + adjective,
      value: seconds(gap),
      unit: gap == null ? '' : 's',
      detail:
        phase === 5
          ? gain(x.closing, cn)
          : phase === 2
            ? cn
              ? '停站不同步'
              : 'Out of sequence'
            : (cn ? '相对 ' : 'vs ') + b.code,
    };
  }
  if (phase === 4) {
    return {
      name: a.code,
      label: cn ? '过站总计' : 'Pit lane total',
      value: seconds(a.lane),
      unit: 's',
      detail:
        laneEdge === 0
          ? cn
            ? '相同'
            : 'Equal'
          : (cn ? (laneEdge > 0 ? '快 ' : '慢 ') : laneEdge > 0 ? 'Quicker by ' : 'Slower by ') +
            seconds(laneEdge) +
            ' s',
    };
  }
  return {
    name: a.code,
    label: cn ? '静止换胎' : 'Stationary',
    value: stopTime(a),
    unit: a.box === null ? '' : 's',
    detail: 'L' + a.lap + ' · ' + (cn ? '过站共 ' : 'lane total ') + seconds(a.lane) + ' s',
  };
}

// The same 16:9 graphic is painted onto the player and the encoded frames.
// A focus change affects comparison labels, never the underlying service order.
export function storyFrame(g, painter, s, frame, focus, lang, cues) {
  const x = storyAt(s, frame, focus),
    cn = lang === 'zh';
  // At the wheel change, the large clock belongs to the car on screen.
  // The persistent comparison panel and the smaller line retain the focus.
  const primary = x.active ?? focus;
  const h = headline(primary === focus ? x : storyAt(s, frame, primary), cn);
  const status = cn
    ? ['进站前', '第一次停站', '临时差距', '第二次停站', '过站对比', '双方停完']
    : [
        'BEFORE THE STOPS',
        'FIRST STOP',
        'TEMPORARY GAP',
        'SECOND STOP',
        'PIT LANE TOTAL',
        'BOTH THROUGH',
      ];
  painter.paint(g, s, x.p, {
    lang,
    labels: false,
    pitOverlay(ctx, v, W, H) {
      const bright = '#fcfcfa',
        faint = '#d9e0e8',
        colour = accent(s, focus, false);
      rect(
        ctx,
        0,
        0,
        W,
        H,
        ramp(ctx, 0, 0, 0, H, [
          [0, '#06090ff8'],
          [0.22, '#07091083'],
          [0.39, '#070b1400'],
          [0.61, '#070b1400'],
          [0.79, '#070910ce'],
          [1, '#070910fa'],
        ])
      );
      trackingLabels(ctx, v, s, W, H, x.phase, cn, focus);
      rect(ctx, 64, 56, 7, 115, colour);
      txt(
        ctx,
        'SUZUKA   /   ' + s.archive.year + '     ·     ' + status[x.phase],
        94,
        81,
        26,
        faint,
        650,
        'left',
        cn ? sans : mono,
        1.1,
        645
      );
      const title =
        x.phase === 0
          ? cn
            ? '早停一圈，能反超吗？'
            : 'A lap earlier. Enough?'
          : x.phase === 2
            ? cn
              ? '先别看名次'
              : 'Too soon to call'
            : x.phase === 4
              ? cn
                ? '换胎已经算在内'
                : 'One clock inside another'
              : x.phase === 5
                ? cn
                  ? '差距还没抹掉'
                  : 'Still behind'
                : x.drivers[x.active].code + (cn ? ' 进入维修区' : ' pits');
      txt(ctx, title, 93, 157, 59, bright, 780, 'left', sans, -1.5, 682);
      txt(
        ctx,
        'L' + (x.phase === 4 ? x.focus.lap : x.lap) + '   /   ' + h.name + '   ' + h.label,
        1530,
        80,
        29,
        accent(s, primary, false),
        720,
        'right',
        cn ? sans : mono,
        0.5,
        692
      );
      txt(
        ctx,
        h.value + (h.unit ? ' ' + h.unit : ''),
        1534,
        165,
        82,
        bright,
        740,
        'right',
        mono,
        -3,
        604
      );
      if (x.phase === 5 || x.phase === 4 || x.active !== null) {
        let detail =
          x.phase === 5
            ? gain(x.closing, cn)
            : x.phase === 4
              ? h.detail
              : primary === focus
                ? h.name + '   ' + (cn ? '过站共 ' : 'lane total ') + seconds(x.focus.lane) + ' s'
                : (cn ? '对比 ' : 'Compare ') +
                  x.focus.code +
                  ' · L' +
                  x.focus.lap +
                  '   ' +
                  stopTime(x.focus) +
                  (x.focus.box == null ? '' : ' s');
        txt(
          ctx,
          detail,
          1532,
          209,
          28,
          primary === focus ? bright : colour,
          630,
          'right',
          sans,
          0.5,
          560
        );
      }
      const q = cues[x.phase];
      // Keep labels still while the cars move. The thin rail measures narrative time.
      rect(ctx, 64, H - 210, W - 128, 3, '#ffffff44');
      rect(ctx, 64, H - 210, (W - 128) * x.p, 3, colour);
      txt(ctx, q.text, W / 2, H - 130, cn ? 46 : 43, bright, 710, 'center', sans, -0.3, W - 136);
    },
  });
  return x;
}
