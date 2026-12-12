import { cars, sec, clamp, nameOf, strategic, types } from './events.mjs';
import { ease, mix, stepAt, finishCenter } from './motion.mjs';
import { txt, rect, dot, stroke, ramp, accent, light, mono, sans } from './type.mjs';
import A from './models/sf26-top.webp';
import B from './models/w17-top.webp';
import C from './models/mcl40-top.webp';
const images = {};
export async function loadPrints() {
  await Promise.all(
    Object.entries({ sf26: A, w17: B, mcl40: C }).map(async ([key, url]) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      images[key] = img;
    })
  );
}
function car(g, s, car, x, y, w, angle, trail = true, ink = false) {
  const color = accent(s, car, ink);
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  const h = (w * 421) / 1080;
  if (trail) {
    const fade = ramp(g, -w * 1.8, 0, -0.23 * w, 0, [
      [0, color + '00'],
      [1, color + (ink ? '5d' : 'a0')],
    ]);
    rect(g, -w * 1.8, -h * 0.24, w * 1.49, h * 0.48, fade);
    rect(g, -w * 1.8, -2, w * 1.5, 4, color + '65');
  }
  if (!ink) {
    g.shadowColor = '#000c';
    g.shadowBlur = w * 0.066;
    g.shadowOffsetY = h * 0.18;
    g.shadowOffsetX = -7;
  }
  g.drawImage(images[s.skins[car]], -w * 0.51, -h * 0.5, w, h);
  g.restore();
}
export function strategyLine(s, p, cn) {
  const id = stepAt(s, p),
    o = strategic(s),
    k = (i) => nameOf(s, i, cn ? 'zh' : 'en'),
    a = k(0),
    b = k(1),
    early = k(o.first),
    late = k(o.second);
  const type = s.kind === 'under';
  const v = sec(s.gain),
    e = sec(o.after),
    yes = o.after > 0;
  if (!id)
    return cn
      ? [a + '落后' + b, sec(s.deficit) + ' s', 1]
      : [a + ' trails ' + b, sec(s.deficit) + ' s', 1];
  if (id === 1)
    return cn
      ? [early + '先换胎', late + '留在赛道', o.second]
      : [early + ' pits first', late + ' stays out', o.second];
  if (id === 2) {
    const d =
      s.lossKnown === false
        ? cn
          ? '停站窗口净变化'
          : 'Net change'
        : type
          ? cn
            ? '先停后的时间差'
            : 'After the early stop'
          : cn
            ? '多跑的这段时间'
            : 'Staying out';
    return cn
      ? [d, a + (s.gain >= 0 ? '追回 ' : '损失 ') + v + ' 秒', 0]
      : [d, a + (s.gain >= 0 ? ' gains ' : ' loses ') + v + 's', 0];
  }
  if (id === 3 && p > 0.79)
    return cn ? ['两车正在汇合', '观察维修区出口', 2] : ['The pair converge', 'Watch the exit', 2];
  if (id === 3)
    return cn
      ? [late + '进站换胎', early + '正驶向出口', o.first]
      : [late + ' now pits', early + ' approaches', o.first];
  if (!o.after) return cn ? ['双方都已换胎', '两车并列', 2] : ['Both have stopped', 'Level on time', 2];
  return cn
    ? [yes ? a + '反超' + b : a + '仍落后' + b, e + ' s', yes ? 0 : 1]
    : [yes ? a + ' now leads' : a + ' still trails', e + ' s', yes ? 0 : 1];
}
function course(g, paper, day, shift = 0) {
  const road = paper ? '#deded6' : day ? '#5c6469' : '#343943',
    mark = paper ? '#a9aaa4' : '#c1c8d0',
    mid = paper ? '#ecebe4' : '#242b34';
  const path = () => {
    g.beginPath();
    g.moveTo(280, 466);
    g.bezierCurveTo(465, 469, 481, 646, 689, 646);
    g.lineTo(952, 646);
    g.bezierCurveTo(1154, 646, 1162, 478, 1350, 466);
  };
  g.save();
  g.lineCap = 'butt';
  for (let [w, c] of [
    [176, paper ? '#b9bbb3' : '#12181e'],
    [163, mark],
    [156, road],
  ]) {
    path();
    g.strokeStyle = c;
    g.lineWidth = w;
    g.stroke();
  }
  const r = ramp(g, 0, 278, 0, 533, [
    [0, day ? '#484f54' : '#222832'],
    [0.34, road],
    [0.54, day ? '#686f72' : '#393f4a'],
    [1, day ? '#434b50' : '#222832'],
  ]);
  rect(g, -150, 265, 1900, 281, paper ? '#b9bbb3' : '#11171f');
  rect(g, -150, 271, 1900, 270, mark);
  rect(g, -150, 275, 1900, 262, paper ? road : r);
  rect(g, 320, 532, 148, 9, road);
  rect(g, 1170, 532, 157, 9, road);
  for (let i = -3; i < 52; i++) {
    let x = i * 36 - (shift % 72);
    rect(g, x, 255, 36, 10, i % 2 ? (paper ? '#555953' : '#dc452c') : paper ? '#bebfb1' : '#dddcd4');
    rect(g, x, 548, 36, 8, i % 2 ? '#bdbab5' : '#40444a');
  }
  stroke(g, [-10, 406, 1610, 406], paper ? '#838881' : '#ffffff59', 2.5, [37, 25]);
  g.strokeStyle = paper ? '#989c96' : '#f5f2dd78';
  g.setLineDash([12, 12]);
  g.lineWidth = 2;
  path();
  g.stroke();
  g.setLineDash([]);
  rect(g, 671, 550, 270, 12, paper ? '#424845' : '#0c1118');
  rect(g, 668, 566, 266, 7, '#fabe3c');
  rect(g, 668, 719, 266, 6, '#fabe3c');
  for (const xx of [668, 934]) for (let i = 0; i < 2; i++) rect(g, xx, 569 + i * 113, 4, 42, '#fabe3c');
  for (let i = 0; i < 6; i++) {
    rect(g, 735 + i * 22, 630, 12, 32, paper ? '#b2b5ad' : '#ccd5de57');
  }
  const chevron = (x, y) =>
    stroke(g, [x - 9, y - 13, x + 3, y, x - 9, y + 13], paper ? '#838880' : '#d7dede8a', 4);
  for (let x = 60; x < 1580; x += 245) {
    chevron(x, 313);
    chevron(x + 42, 490);
  }
  txt(g, 'P I T', 800, 608, 21, paper ? '#797d74' : '#f1eed797', 700, 'center', mono, 2);
  if (!paper) {
    for (let i = 0; i < 2; i++) {
      light(g, 454 + i * 770, 460, 495, '#b4cdf610');
      for (const y of [292, 370, 452, 518]) {
        rect(
          g,
          -100,
          y,
          1800,
          17,
          ramp(g, 0, y, 0, y + 17, [
            [0, '#0000'],
            [0.47, '#00000011'],
            [1, '#0000'],
          ])
        );
      }
    }
  }
  g.restore();
}
function crew(g, s, who, p, lo, hi) {
  if (p < lo || p > hi) return;
  const t = (p - lo) / (hi - lo),
    m = ease(0, 0.29, t) - ease(0.72, 1, t);
  const col = accent(s, who);
  for (const k of [-1, 1])
    for (const dx of [-77, 72]) {
      const x = 801 + dx,
        y = 646 + k * (88 - 36 * m);
      g.save();
      g.globalAlpha = m;
      g.translate(x, y);
      rect(g, -16, -15, 32, 30, '#0c1013');
      dot(g, 0, 0, 11, col);
      dot(g, 0, 0, 5, '#111721');
      g.restore();
    }
  g.lineWidth = 6;
  g.strokeStyle = col;
  g.beginPath();
  g.arc(801, 646, 103, -1.57, Math.PI * 2 * t - 1.57);
  g.stroke();
}
export function pitPositions(s, p) {
  const a = strategic(s),
    early = a.first,
    late = a.second;
  let xs = [0, 0],
    stop = p < 0.51 ? early : late,
    other = 1 - stop;
  if (p < 0.14) {
    xs[0] = mix(96, 269, p / 0.14);
    xs[1] = xs[0] + 190;
  } else if (p < 0.51) {
    const q = (p - 0.14) / 0.37;
    const start = stop === 0 ? 269 : 459;
    xs[stop] = mix(start, 800, ease(0, 0.357, q)) + 1130 * ease(0.612, 1, q);
    xs[other] = mix(stop === 0 ? 459 : 269, 2250, q);
  } else {
    const z = clamp((p - 0.567) / 0.433);
    const dif = a.after === 0 ? 0 : Math.sign(a.after) * mix(82, 242, clamp(Math.abs(a.after) / 1800));
    const target = [1250 + dif * 0.5, 1250 - dif * 0.5];
    const release = ease(0.777, 0.914, p);
    xs[stop] = mix(-100, 800, ease(0.563, 0.701, p)) + (target[stop] - 800) * release;
    xs[other] = mix(-280, 105, ease(0.64, 0.763, p)) + (target[other] - 105) * ease(0.741, 0.907, p);
    const shift = 88 * ease(0.914, 1, p);
    xs[0] += shift;
    xs[1] += shift;
  }
  const pts = xs.map((x, i) => {
    const u = x;
    const route = (t) => ease(335, 693, t) - ease(894, 1178, t);
    const y = i === stop ? 466 + 180 * route(u) : 342;
    const angle = i === stop ? Math.atan((route(u + 2) - route(u - 2)) * 45) : 0;
    return [x, y, angle];
  });
  return { pts, stop };
}
function ledger(g, s, p, cn, ink, fg, muted, labels) {
  let adv = strategic(s),
    how = adv.total,
    now = ease(0.411, 0.556, p),
    base = adv.initial,
    end = adv.after;
  const start = 800 - (Math.max(0.1, -base) * 490) / Math.max(1, Math.abs(base), Math.abs(end)),
    stop = 800 + (end * 490) / Math.max(1, Math.abs(base), Math.abs(end)),
    x = mix(start, stop, now);
  const col = accent(s, 0, ink);
  g.save();
  rect(g, 0, 238, 1600, 520, ink ? '#f3f1e9' : '#10151c');
  for (let i = 0; i < 33; i++)
    stroke(g, [160 + i * 40, 456, 160 + i * 40, 456 + (i % 4 ? 11 : 28)], muted, 1);
  stroke(g, [800, 315, 800, 658], muted, 2, [6, 6]);
  if (labels) {
    txt(g, cn ? '两车持平' : 'LEVEL', 800, 302, 24, muted, 550, 'center');
    txt(g, cn ? '落后' : 'BEHIND', 158, 437, 26, muted);
    txt(g, cn ? '领先' : 'AHEAD', 1440, 437, 26, muted, 550, 'right');
  }
  rect(g, 160, 503, 1280, 4, muted);
  rect(g, Math.min(x, start), 496, Math.abs(x - start), 18, col);
  dot(g, start, 505, 12, fg);
  dot(g, x, 505, 18, col);
  dot(g, x, 505, 29, col, true, 2);
  car(g, s, 0, x, 397, 210, 0, true, ink);
  if (!labels) {
    g.restore();
    return;
  }
  const startLabel = '−' + sec(s.deficit) + 's',
    endLabel = (end > 0 ? '+' : end < 0 ? '−' : '') + sec(end) + 's';
  txt(g, startLabel, start, 567, 32, fg, 550, 'center', mono, 0, 245);
  if (now > 0.7) {
    const pushed = Math.abs(stop - start) < 260;
    txt(g, endLabel, stop, pushed ? 632 : 567, 34, col, 700, 'center', mono, 0, 260);
  }
  const note = cn
    ? s.lossKnown === false
      ? '只计算总变化，未拆分换胎损耗'
      : s.pitAdv
        ? '已计入两车停站损耗之差 ' + (s.pitAdv > 0 ? '+' : '−') + sec(s.pitAdv) + ' 秒'
        : '两车进站损失相同，比较净差距'
    : s.lossKnown === false
      ? 'Combined swing. Stop costs unavailable.'
      : s.pitAdv
        ? 'Includes the stop cost difference of ' + (s.pitAdv > 0 ? '+' : '−') + sec(s.pitAdv) + 's'
        : 'Equal pit losses. Comparing the net gap.';
  txt(g, note, 800, 702, 26, muted, 500, 'center', sans, 0, 1250);
  g.restore();
}
function explain(s, id, cn) {
  const r = strategic(s),
    n = (i) => nameOf(s, i, cn ? 'zh' : 'en'),
    a = n(0),
    b = n(1);
  const pos = r.after > 0,
    under = s.kind === 'under';
  const lines = cn
    ? [
        s.source === 'scan'
          ? a + '和' + b + '的进站相隔 ' + s.stint + ' 圈'
          : a + '想借换胎顺序超过' + b,
        under
          ? s.source === 'scan'
            ? a + '先进站，' + b + '继续跑 ' + s.stint + ' 圈'
            : a + '先停，争取用新胎跑得更快'
          : b + '进站，' + a + '继续跑 ' + s.stint + ' 圈',
        r.total === s.deficit
          ? '收益刚好抵消原来的差距'
          : pos
            ? '这段时间足够补回落后的 ' + sec(s.deficit) + ' 秒'
            : '这段时间还不够弥补之前的差距',
        under ? b + '换完胎，出口见分晓' : a + '换完胎，出口见分晓',
        !r.after
          ? '两车打平，没有领先方'
          : pos
            ? '两车都停完，' + a + '排在前面'
            : '两车都停完，' + b + '守住了位置',
      ]
    : [
        a + ' is chasing ' + b + ' into the pit window.',
        under
          ? s.source === 'scan'
            ? a + ' stops first. ' + b + ' continues.'
            : a + ' stops first to try the fresh tyres.'
          : b +
            ' pits. ' +
            a +
            ' stays out for ' +
            s.stint +
            ' more ' +
            (s.stint === 1 ? 'lap.' : 'laps.'),
        r.total === s.deficit
          ? 'The gain cancels out the deficit.'
          : pos
            ? 'Enough time gained to erase the deficit.'
            : 'The gain is short of the deficit.',
        'Watch the pit exit as ' + n(r.second) + ' rejoins.',
        !r.after
          ? 'All square after both stops.'
          : pos
            ? 'Both have stopped. ' + a + ' is ahead.'
            : b + ' keeps the position after both stops.',
      ];
  return lines[id];
}
export function drawStrategy(g, s, p, W, H, cn, labels = true) {
  const r = strategic(s),
    tall = W === 900,
    ink = s.style === 'ink',
    day = s.style === 'day',
    a = accent(s, 0, ink),
    b = accent(s, 1, ink);
  const fg = ink ? '#12181c' : '#fbfafa',
    muted = ink ? '#555c59' : '#bbc6d1',
    bg = ink ? '#f3f1e9' : day ? '#172129' : '#0c1016';
  rect(g, 0, 0, W, H, bg);
  for (let i = 0; i < H; i += 44) stroke(g, [0, i, W, i], ink ? '#2f352810' : '#d3edff0b');
  for (let i = 0; i < W; i += 44) stroke(g, [i, 0, i, H], ink ? '#2f352810' : '#d3edff0b');
  const id = stepAt(s, p),
    stack = strategyLine(s, p, cn),
    color = stack[2] === 2 ? fg : accent(s, stack[2], ink);
  const over = s.kind === 'over';
  const lyr = p >= 0.6 ? s.lap + s.stint : s.lap;
  const word =
    (cn ? (over ? '延后停站' : '抢先停站') : over ? 'Overcut' : 'Undercut') +
    (s.source === 'scan' ? (cn ? ' · 推测' : ' · possible') : '');
  const title = cn ? types[s.kind][1].toUpperCase() : 'PIT STRATEGY';
  g.save();
  if (tall) {
    g.beginPath();
    g.rect(0, 275, W, 1040);
    g.clip();
    g.translate(453, 795);
    g.rotate(-Math.PI / 2);
    g.scale(0.644, 1.04);
    g.translate(-800, -470);
  }
  course(g, ink, day, 0);
  const { pts, stop } = pitPositions(s, p);
  for (const [i, [x, y, angle]] of pts.entries()) {
    const col = accent(s, i, ink);
    const busy = i === stop && y > 602;
    if (x < -110 || x > 1710) continue;
    car(g, s, i, x, y, 228, angle, !busy, ink);
    if (labels) {
      if (!tall) {
        const px = clamp(x - 62, 15, 1454),
          py = i !== stop ? 276 : y > 541 ? 546 : 410;
        rect(g, px, py - 26, 125, 33, ink ? '#f3f1e9' : '#070a0f');
        rect(g, px, py - 26, 6, 33, col);
        txt(g, s.names[i], px + 66, py, 24, col, 750, 'center', mono, 1, 104);
      } else {
        g.save();
        g.translate(x, y + (i === stop ? 120 : -123));
        g.rotate(Math.PI / 2);
        rect(g, -59, -27, 118, 51, ink ? '#f7f5ef' : '#0b1017');
        txt(g, s.names[i], 0, 10, 31, col, 750, 'center', mono, 1, 110);
        g.restore();
      }
    }
  }
  crew(g, s, stop, p, 0.244, 0.387);
  crew(g, s, stop, p, 0.704, 0.823);
  g.restore();
  const fade = ease(0.369, 0.415, p) - ease(0.56, 0.609, p);
  if (fade > 0) {
    g.save();
    g.globalAlpha = fade;
    if (tall) {
      rect(g, 0, 275, W, 1040, ink ? '#f3f1e9' : '#10151c');
      g.translate(0, 474);
      g.scale(0.5625, 0.681);
    }
    ledger(g, s, p, cn, ink, fg, muted, labels);
    g.restore();
  }
  if (!labels) return;
  const pad = tall ? 50 : 64;
  if (!ink) light(g, 0, 0, 660, (over ? b : a) + '13');
  rect(g, pad, 54, 42, 6, over ? b : a);
  txt(
    g,
    title + (s.source === 'script' && !s.lapGiven ? '' : '   /   L' + String(lyr).padStart(2, '0')),
    pad + 59,
    66,
    22,
    muted,
    600,
    'left',
    mono,
    0.45
  );
  if (tall) {
    txt(g, word, pad, 149, 65, fg, 700, 'left', sans, -1.9, 561);
    txt(g, stack[0], pad, 226, 35, fg, 600, 'left', sans, 0, 358);
    txt(g, stack[1], W - pad, 230, 49, color, 690, 'right', sans, -0.75, 419);
    txt(g, explain(s, id, cn), W / 2, 1399, 32, fg, 550, 'center', sans, 0, 801);
  } else {
    txt(g, word, pad, 161, 73, fg, 680, 'left', sans, -2.2, 625);
    txt(g, stack[0], W - pad, 73, 32, muted, 610, 'right', sans, 0, 590);
    txt(g, stack[1], W - pad, 164, 75, color, 680, 'right', sans, -2, 747);
    txt(g, explain(s, id, cn), W / 2, 795, 34, fg, 560, 'center', sans, 0, 1430);
  }
  const by = tall ? 1458 : 846;
  for (let i = 0; i < 5; i++)
    rect(g, W * 0.5 + (i - 2.5) * 47 + 3, by, 40, 5, i === id ? color : ink ? '#aeb3ac' : '#494f55');
}
export function diagram(g, s, p, W, H, st, prints = true) {
  const tall = H > W;
  rect(g, 0, 0, W, H, '#eeece4');
  for (let y = 0; y < H; y += 48) stroke(g, [0, y, W, y], '#6a777a16');
  for (let x = 0; x < W; x += 48) stroke(g, [x, 0, x, H], '#6a777a16');
  g.save();
  g.translate(W / 2, H * 0.504);
  if (tall) g.rotate(-Math.PI / 2);
  let scale = 1600 / (s.kind === 'finish' ? 19 : 28),
    x0 = s.kind === 'finish' ? -finishCenter(st) : 0;
  const curve = (x) => (st.R ? (Math.pow(x / scale, 2) * scale) / 85 - 141 : 0);
  const strip = (width, color, z = 0, dash = []) => {
    let points = [];
    for (let x = -900; x < 925; x += 12) points.push(x, curve(x) + z);
    stroke(g, points, color, width, dash);
  };
  strip(540, '#a9aaa4');
  strip(529, '#f1f2ed');
  strip(519, '#d3d5cf');
  strip(2, '#939d9b', 0, [30, 17]);
  strip(3, '#999e98', -232);
  strip(3, '#999e98', 232);
  for (let i = -4; i < 5; i++) {
    const x = i * 240 + (((x0 - st.scroll) * scale) % 240);
    let y = curve(x);
    stroke(g, [x - 30, y - 184, x, y - 154, x - 30, y - 124], '#adafa8', 7);
    stroke(g, [x - 30, y + 124, x, y + 154, x - 30, y + 184], '#adafa8', 7);
  }
  if (s.kind === 'finish') {
    g.save();
    g.globalAlpha = tall ? ease(800, 483, x0 * scale) : 1;
    let x = x0 * scale;
    for (let i = -15; i < 15; i++)
      for (let n = 0; n < 2; n++)
        rect(g, x - 18 * (n + 1), i * 17.5, 18, 17.5, (i + n) % 2 ? '#fff' : '#151b20');
    rect(g, x, -275, 3, 550, '#fa4823');
    g.restore();
  }
  for (const i of [1, 0]) {
    const c = st.cars[i],
      xx = (x0 + c.wx) * scale,
      yy = st.R ? (c.wz - 2) * 51 : c.z * (s.kind === 'pass' ? 78 : 82);
    car(g, s, i, xx, yy, 5.54 * scale, c.angle, true, true);
    if (prints) {
      const xx1 = clamp(xx, -665, 665);
      g.save();
      g.translate(xx1, yy + (c.z >= 0 ? 1 : -1) * scale * 1.32);
      if (tall) g.rotate(Math.PI / 2);
      const c0 = accent(s, i, true);
      rect(g, -54, -19, 108, 38, c0);
      txt(g, s.names[i], 0, 8, 22, '#fff', 700, 'center', mono, 0, 97);
      g.restore();
    }
  }
  g.restore();
}
