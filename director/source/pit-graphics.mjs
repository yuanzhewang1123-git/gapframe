import { clamp, strategic, nameOf, sec } from './events.mjs';
import { ease, mix } from './motion.mjs';
import { clockText, clockSplit, stopsFor } from './service.mjs';
import { pitBeat } from './broadcast.mjs';
import { txt, rect, dot, stroke, ramp, mono, sans, accent } from './type.mjs';

const white = '#fafbfb',
  dim = '#c0c9d1',
  gold = '#ffca54',
  green = '#60edbd',
  coral = '#ff815c';
const signed = (x) => (x < 0 ? '−' : x > 0 ? '+' : '') + sec(x);
const colour = (s, i) => accent(s, i, false);
const spare = (ms) => (ms == null ? '—' : sec(ms) + ' s');
function badge(g, x, y, w, text, color, size = 25) {
  g.save();
  g.translate(x, y);
  g.transform(1, 0, -0.08, 1, 0, 0);
  rect(g, -w / 2, -23, w, 42, '#0b1019ef');
  rect(g, -w / 2, -23, 6, 42, color);
  g.restore();
  txt(g, text, x + 3, y + 7, size, white, 750, 'center', mono, 0.6, w - 23);
}
function tyres(g, stop, x, y) {
  const bands = {
    SOFT: '#ff4347',
    MEDIUM: '#ffd355',
    HARD: '#f4f6f9',
    INTERMEDIATE: '#47d46d',
    WET: '#5491ff',
  };
  if (!bands[stop.before] || !bands[stop.after]) return;
  for (const [i, key] of [stop.before, stop.after].entries()) {
    const xx = x - 104 + i * 104;
    dot(g, xx, y, 26, '#0b0e14');
    dot(g, xx, y, 23, bands[key], true, 4);
    txt(g, key[0], xx, y + 9, 26, bands[key], 800, 'center', mono);
  }
  stroke(g, [x - 69, y, x - 36, y, x - 44, y - 7], white, 3);
  stroke(g, [x - 44, y + 7, x - 36, y], white, 3);
}
export function trackingLabels(g, view, s, W, H, stage, cn, focus = null) {
  if (!view || ![0, 4, 5].includes(stage)) return;
  const tall = H > W,
    points = [];
  for (const c of view.st.cars) {
    const [xx, yy, visible] = view.project(c.wx, 0.67, c.wz);
    if (!visible) continue;
    const x = (xx * W) / view.canvas.width,
      y = (yy * H) / view.canvas.height;
    if (x < 0 || x > W || y < 0 || y > H) continue;
    points.push({ x, y, i: c.i });
  }
  const width = tall ? 126 : 134;
  const sort = tall ? 'x' : 'y';
  points.sort((a, b) => a[sort] - b[sort]);
  for (const [n, pt] of points.entries()) {
    const { x, y, i } = pt;
    const direction = n === 0 ? -1 : 1;
    const color = colour(s, i);
    const side = x >= W / 2 ? -1 : 1;
    let xx = tall ? x + direction * 168 : x + side * 356;
    let yy = tall ? y + (n ? 105 : -105) : y + direction * 60;
    xx = clamp(xx, width * 0.5 + 21, W - width * 0.5 - 21);
    yy = clamp(yy, tall ? 333 : 204, tall ? 1090 : 629);
    const dx = xx - x,
      dy = yy - y;
    if (Math.abs(dx) < 65 && Math.abs(dy) < 55) continue;
    g.save();
    g.shadowColor = '#040609';
    g.shadowBlur = 6;
    const bx = x + dx * (tall ? 0.33 : stage === 0 ? 0.12 : 0.5),
      by = y + dy * (tall ? 0.16 : 0.35);
    stroke(g, [bx, by, xx, yy], white + 'cf', 1.7);
    dot(g, bx, by, 4.7, color);
    g.restore();
    if (focus === i) rect(g, xx - width / 2 - 3, yy - 26, width + 6, 48, color);
    badge(g, xx, yy, width, nameOf(s, i, cn ? 'zh' : 'en'), color, tall ? 29 : 27);
  }
}
function serviceBoard(g, s, b, W, H, cn, caption) {
  const tall = H > W,
    stops = stopsFor(s),
    first = strategic(s).first;
  const order = [first, 1 - first];
  const pad = tall ? 44 : 61,
    wide = W - 2 * pad,
    base = tall ? 1120 : caption ? 595 : 664,
    ht = tall ? 246 : 152;
  // The two clocks are nested. The lane figure is never added to service.
  const laneX = pad + wide * 0.95,
    boxX = pad + wide * (tall ? 0.57 : 0.56);
  g.save();
  rect(g, pad, base, wide, ht, '#080d15e5');
  rect(g, pad, base, wide, 2, '#ffffff43');
  const head = base + (tall ? 42 : 32);
  txt(
    g,
    cn ? '停站顺序' : 'ORDER',
    pad + 24,
    head,
    tall ? 24 : 22,
    dim,
    600,
    'left',
    cn ? sans : mono,
    0.1
  );
  txt(
    g,
    cn ? '静止作业' : 'STATIONARY',
    boxX,
    head,
    tall ? 25 : 22,
    dim,
    600,
    'right',
    cn ? sans : mono,
    0.2
  );
  txt(
    g,
    cn ? '过站总计 · 含静止' : 'LANE TOTAL · INCL. STOP',
    laneX,
    head,
    tall ? 25 : 22,
    dim,
    600,
    'right',
    cn ? sans : mono,
    0.2,
    tall ? 272 : 441
  );
  for (const [row, i] of order.entries()) {
    const active = i === b.car,
      shown = b.stage === 3 || row === 0,
      c = colour(s, i),
      r = stops[i],
      live = active && b.t < 1,
      done = shown && (!live || b.t >= 1);
    const y = head + (tall ? 75 : 52) + row * (tall ? 85 : 51);
    if (active) rect(g, pad, y - (tall ? 49 : 35), wide, tall ? 68 : 46, c + '15');
    rect(g, pad, y - (tall ? 48 : 33), 7, tall ? 65 : 44, shown ? c : '#474d52');
    const fg = shown ? white : '#959ca4',
      font = tall ? 39 : 34;
    txt(
      g,
      String(row + 1).padStart(2, '0'),
      pad + 24,
      y,
      tall ? 25 : 23,
      shown ? c : dim,
      600,
      'left',
      mono
    );
    txt(
      g,
      nameOf(s, i, cn ? 'zh' : 'en'),
      pad + (tall ? 82 : 99),
      y,
      font,
      fg,
      740,
      'left',
      cn && !s.customNames ? sans : mono,
      -0.5,
      tall ? 132 : 225
    );
    const clock = live ? b.box : r.box;
    const value =
      clock == null
        ? '—'
        : (live ? (clock / 1000).toFixed(2) : clockText(clock, 'box', r.source)) + ' s';
    txt(
      g,
      shown ? value : '—',
      boxX,
      y,
      font,
      active && b.t > 0 ? green : fg,
      700,
      'right',
      mono,
      -0.7,
      tall ? 201 : 306
    );
    txt(g, done ? spare(r.lane) : '—', laneX, y, font, fg, 700, 'right', mono, -0.7, tall ? 240 : 360);
    if (!tall && r.before && r.after) tyresSmall(g, r, pad + 410, y - 12);
  }
  g.restore();
}
function tyresSmall(g, r, x, y) {
  g.save();
  g.translate(x, y);
  g.scale(0.61, 0.61);
  tyres(g, r, 0, 0);
  g.restore();
}
function comparison(g, s, p, W, H, cn, caption, stage) {
  const tall = H > W,
    pad = tall ? 50 : 68,
    y = tall ? 1250 : caption ? 691 : 750,
    L = pad,
    R = W - pad;
  const plan = strategic(s),
    after = plan.after,
    show = stage === 5;
  const tone = after > 0 ? green : after < 0 ? coral : gold;
  const domain = Math.max(100, Math.abs(after), s.deficit) * 1.11;
  const base = W * 0.5,
    len = (R - L) * 0.5;
  const xx = (v) => base + (v / domain) * len;
  const start = xx(-s.deficit),
    end = xx(after);
  const q = stage >= 4 ? ease(0.78, 0.91, p) : 0;
  const x = mix(start, end, q);
  const ft = tall ? 32 : 28;
  const left = cn ? '进站前落后 ' + sec(s.deficit) + ' 秒' : 'BEFORE  −' + sec(s.deficit) + ' s';
  const right = show
    ? cn
      ? (plan.total < 0 ? '又损失 ' : '追回 ') + sec(plan.total) + ' 秒'
      : (plan.total < 0 ? 'LOST  ' : 'GAINED  ') + sec(plan.total) + ' s'
    : cn
      ? '追到此线才持平'
      : 'BREAK-EVEN';
  const ink = show ? tone : white;
  txt(g, left, L, y - 47, ft, white, 600, 'left', cn ? sans : mono, -0.3, len * 0.91);
  txt(g, right, R, y - 47, ft, ink, 670, 'right', cn ? sans : mono, -0.3, len * 0.9);
  rect(g, L, y - 3, R - L, 6, '#ffffff45');
  for (let k = 0; k <= 32; k++) {
    const h = k % 4 ? 5 : 13;
    rect(g, L + ((R - L) * k) / 32, y + 9, 1.5, h, '#d7dee263');
  }
  rect(g, base - 1.5, y - 26, 3, 54, white);
  rect(g, Math.min(start, x), y - 6, Math.abs(x - start), 12, ink);
  dot(g, start, y, 7, dim);
  dot(g, x, y, 14, ink);
  dot(g, x, y, 21, ink, true, 2);
  txt(
    g,
    cn ? '持平' : 'LEVEL',
    base,
    y + (tall ? 64 : 50),
    tall ? 25 : 20,
    dim,
    550,
    'center',
    cn ? sans : mono,
    1
  );
}
export function pitGraphics(g, s, p, W, H, cn, view, caption, hud = false) {
  const tall = H > W,
    layout = pitBeat(s, p),
    { stage, lap, verdict } = layout,
    plan = strategic(s);
  const tr = (a, b) => (cn ? a : b),
    word = s.kind === 'under',
    pad = tall ? 49 : 61;
  const names = [0, 1].map((i) => nameOf(s, i, cn ? 'zh' : 'en'));
  const a = names[0],
    b = names[1],
    first = names[plan.first],
    second = names[plan.second];
  const stop = stopsFor(s)[layout.car],
    pit = stage === 1 || stage === 3;
  const tone = verdict == null ? white : verdict > 0 ? green : verdict < 0 ? coral : gold;
  const phaseColor = stage === 5 ? tone : colour(s, pit ? layout.car : stage === 2 ? plan.first : 0);
  const lead = word ? tr('抢先停站', 'Undercut') : tr('延后停站', 'Overcut');
  const name = word ? 'UNDERCUT' : 'OVERCUT';
  const atLine = s.trace && (stage === 5 || stage === 2 || (stage === 0 && s.trace.base === 'line'));
  const line = tr('第 ' + lap + ' 圈' + (atLine ? '末' : ''), (atLine ? 'END OF LAP ' : 'LAP ') + lap);
  const tag =
    (s.trace?.base === 'S2' && stage === 0 ? 'S2  /  ' : '') + name + (lap ? '   /   ' + line : '');
  const caution =
    s.source === 'scan'
      ? s.trace?.code === 'exit' && stage === 5
        ? tr('出口有换位信号', 'EXIT SWAP')
        : tr('计时推断', 'INFERRED')
      : '';
  const face =
    verdict > 0
      ? tr(word ? '早停后领先' : '晚停后领先', 'Ahead after both stops')
      : verdict < 0
        ? tr(word ? '早停未反超' : '晚停未反超', 'Still behind')
        : tr('时间持平', 'Level on time');
  const headline = [
    tr(a + ' 能反超吗？', 'Can ' + a + ' get ahead?'),
    tr(first + ' 先停换胎', first + ' pits first'),
    tr(second + ' 尚未停完', second + ' still to stop'),
    tr(second + ' 进站', second + ' pits'),
    tr('看两车汇合', 'Watch the rejoin'),
    face,
  ][stage];
  const watch = layout.provisional;
  let hint = '',
    number = '',
    metricInk = white;
  if (stage === 0) {
    hint = tr(a + ' 落后 ' + b, a + ' trails ' + b);
    number = sec(s.deficit) + ' s';
  } else if (pit) {
    hint =
      layout.t < 1
        ? tr('停车换胎 · 时间压缩', 'STATIONARY · TIME COMPRESSED')
        : tr('停车作业用时', 'STATIONARY');
    number =
      layout.box == null
        ? '—'
        : (layout.t < 1 ? (layout.box / 1000).toFixed(2) : clockText(layout.box, 'box', stop.source)) +
          ' s';
    if (layout.t === 1) metricInk = green;
  } else if (stage === 2) {
    hint =
      watch == null
        ? tr('停站错开', 'STOP OFFSET')
        : tr(
            a + (watch > 0 ? ' 暂时领先' : ' 暂时落后'),
            a + (watch > 0 ? ' ahead for now' : ' behind for now')
          );
    number = watch == null ? s.stint + tr(' 圈', s.stint === 1 ? ' LAP' : ' LAPS') : sec(watch) + ' s';
    metricInk = gold;
  } else if (stage === 4) {
    const lane = clockSplit(s).lane;
    hint =
      lane == null ? tr('两车都已停站', 'BOTH STOPPED') : tr(a + ' 的过站净差', a + ' · LANE DELTA');
    number = lane == null ? lead : signed(lane) + ' s';
  } else {
    hint =
      verdict === 0
        ? tr('双方用时相同', 'NO ADVANTAGE')
        : a + (verdict > 0 ? tr(' 领先 ', ' leads ') : tr(' 落后 ', ' trails ')) + b;
    number = sec(verdict) + ' s';
    metricInk = tone;
  }
  g.save();
  rect(
    g,
    0,
    0,
    W,
    H,
    ramp(
      g,
      0,
      0,
      0,
      H,
      s.style === 'ink'
        ? [
            [0, '#04070afa'],
            [0.17, '#04070adb'],
            [0.333, '#05070a00'],
            [0.56, '#03070800'],
            [0.713, '#05070ae0'],
            [1, '#05070afa'],
          ]
        : [
            [0, '#04070af8'],
            [0.11, '#04070ac5'],
            [0.305, '#05070a00'],
            [0.57, '#03070800'],
            [0.76, '#05070aad'],
            [0.93, '#05070aea'],
            [1, '#05070af8'],
          ]
    )
  );
  if (!hud && (p <= 0.14 || stage >= 4)) trackingLabels(g, view, s, W, H, stage, cn);
  const titleY = tall ? 155 : 148;
  rect(g, pad, 55, 43, 6, phaseColor);
  txt(
    g,
    tag + (caution ? '   /   ' + caution : ''),
    pad + 56,
    67,
    tall ? 23 : 22,
    dim,
    680,
    'left',
    cn ? sans : mono,
    0.7,
    W * 0.51
  );
  txt(
    g,
    headline,
    pad,
    titleY,
    tall ? 65 : 68,
    stage === 5 ? tone : white,
    740,
    'left',
    sans,
    -1.7,
    tall ? W - 2 * pad : 855
  );
  if (tall) {
    txt(g, hint, pad, 239, 32, dim, 650, 'left', sans, 0, 385);
    txt(g, number, W - pad, 248, 66, metricInk, 720, 'right', mono, -2, 394);
    if (pit) tyres(g, stop, W - pad - 29, 121);
  } else {
    txt(g, hint, W - pad, 66, 27, dim, 600, 'right', cn ? sans : mono, 0.25, 584);
    txt(g, number, W - pad, 151, 73, metricInk, 710, 'right', mono, -2.4, 632);
    if (pit) tyres(g, stop, Math.min(841, 215 + headline.length * 61), 121);
  }
  if (pit) serviceBoard(g, s, layout, W, H, cn, caption);
  else if (stage === 2) {
    const y = tall ? 1220 : caption ? 664 : 738;
    const firstText = tr(
      '进站次数不同，眼前的差距只是暂时的。',
      'Different stop counts. This gap is temporary.'
    );
    txt(g, firstText, pad, y, tall ? 41 : 39, white, 680, 'left', sans, -0.5, W - 2 * pad);
    const detail = tr(
      '等 ' + second + ' 停完，再比两车谁在前。',
      'Compare again after ' + second + ' stops.'
    );
    txt(g, detail, pad, y + (tall ? 66 : 54), tall ? 31 : 28, dim, 510, 'left', sans, 0, W - 2 * pad);
  } else if (stage === 4 && clockSplit(s).box != null) {
    const split = clockSplit(s);
    const y = tall ? 1240 : caption ? 681 : 751;
    const who = (n) => names[n > 0 ? 0 : 1];
    const msg = (v, k) =>
      v === 0
        ? tr('两车' + k + '相同', k + ' · equal')
        : tr(who(v) + ' ' + k + '快 ' + sec(v) + ' 秒', who(v) + ' ' + sec(v) + 's faster ' + k);
    const a = msg(split.box, tr('停车', 'in the box'));
    const b = split.lane == null ? '' : msg(split.lane, tr('过站', 'in the lane'));
    if (tall) {
      txt(g, a, pad, y - 32, 37, white, 650, 'left', sans, 0, W - 2 * pad);
      txt(g, b, pad, y + 28, 37, green, 650, 'left', sans, 0, W - 2 * pad);
    } else {
      txt(g, a, pad, y + 10, 35, white, 650, 'left', sans, 0, W * 0.42);
      txt(g, b, W - pad, y + 10, 35, green, 650, 'right', sans, 0, W * 0.42);
    }
  } else comparison(g, s, p, W, H, cn, caption, stage);
  const end = tall ? H - 27 : H - 9;
  let n = 0;
  for (const [start, finish] of [
    [0, 0.14],
    [0.14, 0.39],
    [0.39, 0.58],
    [0.58, 0.77],
    [0.77, 0.88],
    [0.88, 1],
  ]) {
    const width = (W - 2 * pad - 5 * 7) * (finish - start);
    rect(g, pad + n, end, width, 4, '#ffffff2b');
    rect(g, pad + n, end, width * clamp((p - start) / (finish - start)), 4, phaseColor);
    n += width + 7;
  }
  g.restore();
}
