import { pitGraphics } from './pit-graphics.mjs';
import { drawHud } from './hud.mjs';
import { exchangeView, battleBeat } from './broadcast.mjs';
import { subtitleAt } from './director.mjs';
import { makeWorld } from './world.mjs';
import { drawStrategy, diagram, loadPrints } from './strategy.mjs';
import {
  types,
  strategic,
  makeScript,
  sec,
  clamp,
  isPit,
  nameOf,
  finishPlan,
  locate,
  fps,
} from './events.mjs';
import { animState, stages, stepAt, ease, mix } from './motion.mjs';
import {
  txt,
  dot,
  stroke,
  light,
  ramp,
  rect,
  accent,
  clockLabel,
  mono,
  sans,
  subtitle,
} from './type.mjs';
function startLights(g, s, p, W, H) {
  const tall = H > W;
  const state = animState(s, p),
    n = state.lights;
  const x = tall ? W / 2 : W * 0.5,
    y = tall ? 315 : 118;
  if (p < 0.563) {
    const size = tall ? 29 : 26;
    rect(g, x - size * 6.65, y - size * 1.48, size * 13.3, size * 2.96, '#060b10f0');
    for (let i = 0; i < 5; i++) {
      const cx = x + (i - 2) * size * 2.57;
      if (i < n) {
        light(g, cx, y, size * 1.8, '#ff2212c2');
        dot(g, cx, y, size, '#ff260d');
        dot(g, cx, y, size * 0.66, '#ff4a30');
      } else {
        dot(g, cx, y, size, '#283038');
        dot(g, cx, y, size - 3, '#15191c');
      }
    }
  }
  return n;
}
function trackText(g, s, p, W, H, cn, world, caption, hud) {
  const timing = battleBeat(s, p);
  const tall = H > W,
    ink = s.style === 'ink' || !world,
    fg = ink ? '#0d181f' : '#fcfcfa',
    soft = ink ? '#3a434a' : '#e0e4e7',
    pad = 58;
  const lang = cn ? 'zh' : 'en',
    id = stepAt(s, p);
  const names = [nameOf(s, 0, lang), nameOf(s, 1, lang)],
    who = s.kind === 'finish' ? s.winner : 0;
  const fs = cn ? 56 : 53,
    main = accent(s, who, ink);
  const cap = stages(s, lang)[id][1];
  if (!ink) {
    rect(
      g,
      0,
      0,
      W,
      H,
      ramp(g, 0, 0, 0, H, [
        [0, '#060a11ee'],
        [0.134, '#0709126b'],
        [0.285, '#05070900'],
        [0.62, '#03050500'],
        [0.88, '#06091088'],
        [1, '#07090edb'],
      ])
    );
    if (!tall)
      rect(
        g,
        0,
        0,
        W,
        H,
        ramp(g, 0, 0, W * 0.38, 0, [
          [0, '#01030848'],
          [1, '#00000000'],
        ])
      );
  }
  const lap =
    s.source === 'script' && !s.lapGiven
      ? cn
        ? '解说示意'
        : 'ILLUSTRATION'
      : cn
        ? '第 ' + (timing?.lap ?? s.lap) + ' 圈'
        : 'LAP ' + (timing?.lap ?? s.lap);
  const kicker =
    s.trace?.group === 'exchange'
      ? 'POSITION EXCHANGE'
      : s.trace?.group === 'duel'
        ? 'CLOSE BATTLE'
        : s.trace?.group === 'pass'
          ? 'POSITION GAIN'
          : cn
            ? types[s.kind][1].toUpperCase()
            : 'RACE REPLAY';
  rect(g, pad, 55, 40, 6, main);
  txt(g, kicker + '   /   ' + lap, pad + 56, 67, 23, soft, 600, 'left', cn ? sans : mono, 0.45, 608);
  let title = cap,
    value = '',
    small = '';
  if (s.kind === 'pass') {
    title = cn
      ? [
          '紧跟前车',
          s.source === 'scan' ? '准备超车' : s.side > 0 ? '从右侧抽头' : '从左侧抽头',
          s.move === 'attempt' ? '逐渐逼近' : '两车并排',
          s.move === 'attempt'
            ? names[0] + '尝试超车'
            : s.move === 'held'
              ? names[1] + '守住位置'
              : s.move === 'level'
                ? '保持并排'
                : names[0] + '超到前面',
        ][id]
      : [
          'In pursuit',
          s.source === 'scan' ? 'Making a move' : s.side > 0 ? 'To the right' : 'To the left',
          s.move === 'attempt' ? 'Closing in' : 'Side by side',
          s.move === 'attempt'
            ? names[0] + ' tries to pass'
            : s.move === 'held'
              ? names[1] + ' holds on'
              : s.move === 'level'
                ? 'Still level'
                : names[0] + ' moves ahead',
        ][id];
  } else if (s.kind === 'finish') {
    const plan = finishPlan(s),
      now = p * plan.duration,
      first = Math.min(...plan.t),
      last = Math.max(...plan.t);
    const past = now + 1e-8 >= last,
      active = now + 1e-8 >= first;
    title = past
      ? s.gap
        ? cn
          ? names[who] + '先冲线'
          : names[who] + ' crosses first'
        : cn
          ? '同时过线'
          : 'Dead heat'
      : active
        ? cn
          ? '计时开始'
          : 'On the line'
        : cn
          ? '冲线瞬间'
          : 'At the line';
    if (active) {
      value = sec(past ? s.gap : Math.round(((now - first) * 1000) / plan.slow)) + ' s';
      small = past ? (cn ? '冲线差距' : 'FINISH MARGIN') : cn ? '正在计时' : 'INTERVAL';
    } else if (plan.slow > 1) {
      small = cn ? '冲线慢放' : 'SLOW MOTION';
      value = '1 / ' + plan.slow + ' ×';
    }
    if (world?.lens.mode === 'top') {
      let pos = world.project(0, 0.01, 0);
      const x = (pos[0] / world.canvas.width) * W,
        y = (pos[1] / world.canvas.height) * H;
      if (tall) stroke(g, [69, y, W - 69, y], main + 'bb', 3);
      else stroke(g, [x, 214, x, H - 155], main + 'c2', 3);
      for (let i = 0; i < 2; i++) {
        const c = world.st.cars[i],
          pr = world.project(c.x + 2.775, 0.21, c.z);
        const xx = (pr[0] / world.canvas.width) * W,
          yy = (pr[1] / world.canvas.height) * H;
        if (!c.passed || xx < 0 || xx > W || yy < 0 || yy > H) continue;
        let col = accent(s, i, ink);
        if (tall) {
          let xm = xx + (i === 0 ? 126 : -126);
          stroke(g, [xm, y, xm, yy], col, 4);
          stroke(g, [xm - 12, yy, xm + 12, yy], col, 4);
          dot(g, xm, y, 6, col);
        } else {
          let ym = yy + (i === 0 ? 99 : -99);
          stroke(g, [x, ym, xx, ym], col, 4);
          stroke(g, [xx, ym - 11, xx, ym + 11], col, 4);
          dot(g, x, ym, 6, col);
        }
      }
    }
  } else if (s.kind === 'start') {
    const n = startLights(g, s, p, W, H);
    if (tall || p >= 0.54)
      title = n === 0 ? (cn ? '五灯熄灭' : 'Lights out') : cn ? '等待起步' : 'On the grid';
    else title = cn ? '发车' : 'Start';
    if (id === 2) {
      title =
        s.reactA === s.reactB
          ? cn
            ? '同时起步'
            : 'Level start'
          : names[+(s.reactB < s.reactA)] + (cn ? '反应更快' : ' reacts first');
      small = cn ? '反应时间差' : 'REACTION GAP';
      value = Math.abs(s.reactB - s.reactA) + ' ms';
    }
  }
  if (s.kind === 'chase' || s.kind === 'bend') {
    title = s.kind === 'chase' && id === 0 ? (cn ? '锁定前车' : 'In the slipstream') : cap;
  }
  if (timing) {
    title = cn ? names[0] + ' 紧追 ' + names[1] : names[0] + ' follows ' + names[1];
    value = sec(timing.margin) + ' s';
    small = cn ? '本圈过线差' : 'GAP AT THE LINE';
    gapRibbon(g, s, timing, W, H, caption);
  } else if (s.trace?.group === 'pass') {
    title =
      p < 0.54
        ? cn
          ? names[0] + ' 紧跟 ' + names[1]
          : names[0] + ' follows ' + names[1]
        : cn
          ? names[0] + ' 已在前面'
          : names[0] + ' moves ahead';
    if (p < 0.36) {
      value = sec(s.deficit) + ' s';
      small = cn ? '上一圈末落后' : 'PREVIOUS DEFICIT';
    }
    if (p > 0.72) {
      value = sec(s.observed) + ' s';
      small = cn ? '本圈末领先' : 'LEAD AT THE LINE';
      const held = s.trace.held;
      if (held && p > 0.79) {
        const note = cn
          ? '随后 ' + held + ' 圈仍在前面'
          : 'Still ahead ' + held + (held === 1 ? ' lap later' : ' laps later');
        const y = tall ? (caption ? 1210 : 1330) : caption ? 651 : 760;
        rect(g, pad, y - 42, Math.min(495, W - pad * 2), 61, '#080c13dd');
        rect(g, pad, y - 42, 6, 61, main);
        txt(g, note, pad + 25, y, 30, '#f5f6f8', 650, 'left', sans, 0, 440);
      }
    }
  } else if (s.trace?.group === 'exchange') {
    title = cn ? names[0] + ' 向 ' + names[1] + ' 发起进攻' : names[0] + ' challenges ' + names[1];
    if (p > 0.68) title = cn ? names[0] + ' 超到前面' : names[0] + ' takes the place';
  }
  txt(g, title, pad, 145, fs, fg, 700, 'left', sans, cn ? -0.7 : -1.8, tall ? W - 2 * pad : 753);
  if (value) {
    if (tall) {
      txt(g, small, pad, 222, 27, soft, 570, 'left', sans, 0, 321);
      txt(g, value, W - pad, 227, 57, main, 700, 'right', sans, -1.6, 363);
    } else {
      txt(g, small, W - pad, 67, 24, soft, 600, 'right', cn ? sans : mono, 1, 350);
      txt(g, value, W - pad, 153, 78, main, 700, 'right', sans, -2, 565);
    }
  } else if (!tall && s.kind !== 'start') {
    for (let i = 0; i < 2; i++) {
      let color = accent(s, i, ink);
      const y = 71 + i * 45;
      rect(g, W - pad - 9, y - 27, 7, 28, color);
      txt(g, s.names[i], W - pad - 25, y - 2, 29, fg, 700, 'right', mono, 0, 174);
    }
  }
  if (!hud && s.kind === 'pass' && world && world.lens.mode === 'side' && !tall) {
    const pos = world.st.cars.map((c, i) => {
      let r = world.project(c.x, 0.91, c.z);
      return { x: (r[0] / world.canvas.width) * W, y: (r[1] / world.canvas.height) * H };
    });
    for (let i = 0; i < 2; i++) {
      let point = pos[i],
        right = point.x > pos[1 - i].x;
      const dist = Math.abs(pos[0].x - pos[1].x);
      if (dist < 46) continue;
      if (point.x < 72 || point.x > W - 72 || point.y < 205 || point.y > H - 80) continue;
      let col = accent(s, i, false),
        x = clamp(point.x + (right ? 186 : -186), 120, W - 120),
        y = clamp(Math.min(pos[0].y, pos[1].y) - 75, 176, 383);
      if (Math.abs(x - point.x) < 80) continue;
      g.save();
      g.globalAlpha = ease(46, 187, dist);
      stroke(g, [point.x, point.y, point.x + (right ? 68 : -68), y, x, y], '#fff9', 1.6);
      dot(g, point.x, point.y, 5, col);
      rect(g, x - 60, y - 21, 120, 42, '#080d12ee');
      rect(g, x - 60, y - 21, 5, 42, col);
      txt(g, s.names[i], x, y + 8, 26, fg, 680, 'center', mono, 1.5, 101);
      g.restore();
    }
  }
}
export async function makePainter() {
  await loadPrints();
  let world = null,
    reason = '';
  try {
    world = await makeWorld();
    world.renderer.domElement.addEventListener(
      'webglcontextlost',
      () => {
        world = null;
        reason = 'WebGL context lost. Switching to plan view.';
      },
      { once: true }
    );
  } catch (e) {
    reason = String(e);
    console.warn('Overhead mode:', reason);
  }
  const paint = (g, s, p, opt = {}) => {
    const w = g.canvas.width,
      h = g.canvas.height,
      tall = h > w,
      W = tall ? 900 : 1600,
      H = tall ? 1600 : 900,
      cn = opt.lang !== 'en',
      label = opt.labels !== false;
    g.save();
    g.setTransform(w / W, 0, 0, h / H, 0, 0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    const fullShot = s,
      fullTime = p;
    if (s.trace?.group === 'exchange') {
      const part = exchangeView(s, p);
      s = part.shot;
      p = part.p;
    }
    const paper = s.style === 'ink' || (!world && !isPit(s));
    let v = null;
    if (isPit(s)) {
      if (world && !paper) {
        v = world.drawPit(s, p, w, h, opt.hud);
        g.drawImage(v.canvas, 0, 0, W, H);
      } else v = drawStrategy(g, s, p, W, H, cn, false, opt.hud);
      if (label) pitGraphics(g, s, p, W, H, cn, v, opt.caption, opt.hud);
      else opt.pitOverlay?.(g, v, W, H);
    } else {
      if (paper) v = diagram(g, s, p, W, H, animState(s, p), label && !opt.hud);
      else {
        v = world.draw(s, p, w, h, opt.hud);
        g.drawImage(v.canvas, 0, 0, W, H);
      }
      if (label) trackText(g, s, p, W, H, cn, paper ? null : v, opt.caption, opt.hud);
      else if (s.kind === 'start') startLights(g, s, p, W, H);
    }
    const reading = opt.hud ? drawHud(g, fullShot, fullTime, v, W, H, cn, label, opt.caption) : null;
    if (opt.caption) {
      const cue = subtitleAt(fullShot, fullTime, cn ? 'zh' : 'en');
      if (cue.text && isPit(s) && label && !v) {
        rect(
          g,
          25,
          tall ? 1346 : 750,
          W - 50,
          tall ? 82 : 69,
          paper ? '#f3f1e9' : s.style === 'day' ? '#172129' : '#0c1016'
        );
      }
      subtitle(g, cue.text, W, H, cue.p, tall);
    }
    if (label || opt.stamp || opt.hud || s.source === 'sample' || s.source === 'scan')
      clockLabel(g, s, W, H, cn, paper && (!label || !isPit(s)), reading?.at);
    g.restore();
  };
  return {
    paint,
    get world() {
      return world;
    },
    get reason() {
      return reason;
    },
    draw(g, list, frame, opt) {
      let o = locate(list, frame);
      paint(g, o.s, o.p, opt);
      return o;
    },
  };
}

function gapRibbon(g, s, timing, W, H, caption) {
  const tall = H > W,
    rows = s.trace.proof;
  const columns = Math.min(tall ? 4 : 6, rows.length);
  const first = clamp(timing.at - columns + 1, 0, rows.length - columns);
  const pad = tall ? 49 : 67,
    y = tall ? (caption ? 1140 : 1250) : caption ? 606 : 699;
  const length = Math.min(W - 2 * pad, columns * 240),
    unit = length / columns;
  const base = (W - length) / 2;
  const hue = accent(s, 0, false);
  for (let k = 0; k < columns; k++) {
    const n = first + k,
      [lap, a, b] = rows[n],
      x = base + k * unit;
    const on = n === timing.at,
      reached = n <= timing.at;
    rect(g, x + 2, y, unit - 4, 106, on ? '#1c2532ed' : '#090d14d9');
    rect(g, x + 2, y, unit - 4, on ? 6 : 3, reached ? hue : '#505866');
    txt(
      g,
      'L' + lap,
      x + unit * 0.5,
      y + 40,
      25,
      on ? '#fff' : '#b3bdca',
      650,
      'center',
      mono,
      0,
      unit - 22
    );
    txt(
      g,
      reached ? sec(a - b) + ' s' : '· · ·',
      x + unit * 0.5,
      y + 83,
      33,
      on ? '#ffffff' : '#adb9c1',
      690,
      'center',
      mono,
      -1,
      unit - 18
    );
  }
}
