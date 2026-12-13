import { sec, clamp, nameOf, strategic } from './events.mjs';
import { ease, mix, finishCenter } from './motion.mjs';
import { txt, rect, dot, stroke, ramp, accent, light, mono } from './type.mjs';
import { pitState, wheelPositions, boxZ } from './pit-motion.mjs';
import { pitBeat } from './broadcast.mjs';
import { pitGraphics } from './pit-graphics.mjs';
import { stopsFor } from './service.mjs';
const images = {};
export async function loadPrints() {
  const [A, B, C] = await Promise.all([
    import('./models/sf26-top.webp'),
    import('./models/w17-top.webp'),
    import('./models/mcl40-top.webp'),
  ]);
  await Promise.all(
    Object.entries({ sf26: A.default, w17: B.default, mcl40: C.default }).map(async ([key, url]) => {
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
  g.drawImage(artwork(s, car).whole, -w * 0.51, -h * 0.5, w, h);
  g.restore();
}

// Keep the public three-part cue for consumers that do not draw the HUD.
// The exit result is deliberately unavailable during the pit window.
export function strategyLine(s, p, cn) {
  const b = pitBeat(s, p),
    { first, second } = strategic(s);
  const names = [0, 1].map((i) => nameOf(s, i, cn ? 'zh' : 'en'));
  const [a, rival] = names;
  const pair = (left, right, who) => [left, right, who];
  if (!b.stage) return pair(cn ? a + '落后' + rival : a + ' trails ' + rival, sec(s.deficit) + ' s', 1);
  if (b.stage === 1)
    return pair(
      cn ? names[first] + '先换胎' : names[first] + ' pits first',
      cn ? names[second] + '留在赛道' : names[second] + ' stays out',
      second
    );
  if (b.stage === 2)
    return pair(
      cn ? names[second] + '尚未进站' : names[second] + ' still to stop',
      s.stint + (cn ? ' 圈' : s.stint === 1 ? ' lap' : ' laps'),
      second
    );
  if (b.stage === 3)
    return pair(
      cn ? names[second] + '进站换胎' : names[second] + ' now pits',
      cn ? names[first] + '在赛道上' : names[first] + ' on track',
      first
    );
  if (b.stage === 4)
    return cn ? ['两车汇合', '观察维修区出口', 2] : ['The pair converge', 'Watch the exit', 2];
  if (!b.verdict)
    return cn ? ['双方都已换胎', '两车并列', 2] : ['Both have stopped', 'Level on time', 2];
  const ahead = b.verdict > 0;
  return pair(
    cn ? a + (ahead ? '领先' : '仍落后') + rival : a + (ahead ? ' now leads' : ' still trails'),
    sec(b.verdict) + ' s',
    ahead ? 0 : 1
  );
}

// Preserve the old plan-view interlude without the HUD. With car data,
// follow the early stopper on fresh tyres, as in the 3D window.
export function pitPositions(s, p, W = 1600, H = 900, hud = false) {
  const beat = pitBeat(s, p),
    st = pitState(s, p),
    tall = H > W;
  const { phase, t, cars, service } = st,
    c = cars[0];
  const box = phase === 'box',
    lap = phase === 'lap',
    split = phase === 'split';
  if (lap && !hud) {
    c.i = 1 - c.i;
    c.fresh = false;
  }
  const cx = W * 0.5;
  let cy = H * (box ? (tall ? 0.435 : 0.421) : 0.453);
  const z = cars.length === 1 ? c.wz : (c.wz + cars[1].wz) / 2;
  let scale,
    roll = 0;
  if (split) {
    scale = tall ? 54 : mix(94, 55, ease(0.025, 0.78, t));
  } else if (box) {
    scale = tall ? 114 : mix(106, 84, service.focus);
    roll = -c.angle * 0.5;
  } else if (lap) {
    scale = (tall ? 112 : 123) + 9 * Math.sin(Math.PI * t);
    roll = mix(-0.31, 0.27, ease(0, 1, t));
  } else {
    const close = ease(0.12, 0.49, t),
      hold = ease(0.49, 1, t);
    scale = tall ? mix(53, 61, close) - 2.5 * hold : mix(54, 81, close) - 4.8 * hold;
  }
  scale *= Math.max(W, H) / 1600;
  const angle = roll - (tall ? Math.PI / 2 : 0);
  const co = Math.cos(angle),
    si = Math.sin(angle);
  if (hud) {
    const top = tall ? 375 : 265,
      bottom = tall ? 1088 : 577;
    const extents = cars.flatMap((c) => {
      const middle = c.wx * si + (c.wz - z) * co;
      const radius =
        Math.abs(Math.sin(angle + c.angle)) * 2.82 + Math.abs(Math.cos(angle + c.angle)) * 1.06;
      return [middle - radius, middle + radius];
    });
    const lo = Math.min(...extents),
      hi = Math.max(...extents);
    scale = Math.min(scale, (bottom - top) / (hi - lo));
    cy = clamp(cy, top - lo * scale, bottom - hi * scale);
  }
  function project(x, y, wz) {
    const u = cx + scale * (x * co - (wz - z) * si),
      v = cy + scale * (x * si + (wz - z) * co);
    return [u, v, u >= 0 && u <= W && v >= 0 && v <= H];
  }
  const pts = [
    [-1000, -1000, 0],
    [-1000, -1000, 0],
  ];
  for (const a of cars) pts[a.i] = [...project(a.wx, 0, a.wz).slice(0, 2), angle + a.angle];
  return { st, pts, stop: beat.car, project, cx, cy, z, angle, scale };
}

const ppm = 190.5; // Pixels per metre of the bundled 1080 x 421 plan views.
const tyreColor = {
  SOFT: '#ff4645',
  MEDIUM: '#ffda45',
  HARD: '#f1f5fa',
  INTERMEDIATE: '#3edf83',
  WET: '#58aaff',
};
const axles = [
  { x: 197.5, len: 143, depth: 89 },
  { x: 851.5, len: 141, depth: 76 },
];
const prints = new Map();
function plate() {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 421;
  return c;
}

// Keep the suspension, helmet and lighting of the original overhead, with
// a separate blank paint scheme for teams without a matching illustrated car.
function neutralPaint(g, hex) {
  g.save();
  g.globalCompositeOperation = 'source-atop';
  const carbon = ramp(g, 0, 25, 0, 397, [
    [0, '#0b121d'],
    [0.48, '#3a4550'],
    [1, '#101825'],
  ]);
  for (const [x, y, w, h] of [
    [48, 96, 97, 228],
    [271, 30, 490, 361],
    [145, 141, 793, 140],
    [937, 0, 143, 421],
  ])
    rect(g, x, y, w, h, carbon);
  const shape = (d, fill) => {
    g.fillStyle = fill;
    g.fill(new Path2D(d));
  };
  const base = ramp(g, 0, 42, 0, 379, [
    [0, '#060a15'],
    [0.16, hex],
    [0.45, hex],
    [0.8, hex],
    [1, '#0d121f'],
  ]);
  const shine = ramp(g, 0, 63, 0, 215, [
    [0, '#fff3'],
    [0.3, '#14212b17'],
    [0.75, '#11192354'],
    [1, '#fff5'],
  ]);
  const side = 'M263 190 Q339 106 445 85 L581 55 Q632 56 663 112 L705 165 L689 212 L262 212Z';
  const nose =
    'M142 198 Q294 180 401 143 Q525 102 655 153 L705 162 L1021 188 Q1053 190 1048 223 L1028 233 L709 259 Q573 317 402 280 Q293 236 142 223Z';
  shape(nose, base);
  for (const sign of [1, -1]) {
    g.save();
    if (sign < 0) {
      g.translate(0, 421);
      g.scale(1, -1);
    }
    shape(side, base);
    shape(side, shine);
    shape('M284 180 Q357 112 444 103 L603 66 L447 111 Q372 120 284 180Z', '#ffffffcf');
    shape('M418 103 L612 62 L592 79 L497 106Z', '#121b279c');
    shape('M224 197 L419 145 Q468 132 503 143 L361 170Z', '#ffffff58');
    shape('M687 171 L1019 193 L785 185Z', '#ffffffa1');
    for (let i = 0; i < 4; i++) shape('M' + (773 + i * 18) + ' 178 l8 0 l-13 14 l-7 -1Z', '#101b26b8');
    g.restore();
  }
  rect(g, 65, 101, 11, 218, hex);
  rect(g, 83, 101, 3, 218, '#c3d6df');
  for (const k of [0, 1, 2])
    shape('M' + (943 + k * 29) + ' 7 q91 209 0 407 l10 0 q91 -192 0 -407Z', k === 2 ? hex : '#9caec041');
  const cell =
    'M450 187 L462 186 Q475 145 500 148 Q566 134 615 172 Q661 211 615 249 Q566 287 500 273 Q475 277 462 235 L450 234Z';
  g.save();
  g.clip(new Path2D(cell));
  g.drawImage(images.sf26, 0, 0);
  g.restore();
  g.strokeStyle = '#0b1723';
  g.lineWidth = 5;
  g.stroke(new Path2D(cell));
  g.strokeStyle = '#eff9ffaa';
  g.lineWidth = 1.8;
  g.stroke(new Path2D(cell));
  g.restore();
}

// The four tread patches occupy the same rectangles on all three sheets.
// Separating them once permits a complete tyre swap without drawing over a
// second set of wheels or distorting the car in portrait.
function artwork(s, i) {
  const tint = s.neutral?.[i] && s.colors?.[i],
    key = tint || s.skins[i];
  if (prints.has(key)) return prints.get(key);
  const whole = plate(),
    g = whole.getContext('2d');
  g.drawImage(images[tint ? 'sf26' : key], 0, 0);
  if (tint) neutralPaint(g, tint);
  const body = plate(),
    b = body.getContext('2d');
  b.drawImage(whole, 0, 0);
  const wheels = [];
  for (const { x, len, depth } of axles)
    for (const side of [-1, 1]) {
      const left = Math.round(x - len / 2),
        top = side === -1 ? 6 : 421 - 6 - depth;
      wheels.push({ left, top, len, depth, side });
      b.clearRect(left, top, len, depth);
    }
  const art = { whole, body, wheels };
  if (prints.size >= 8) prints.delete(prints.keys().next().value);
  prints.set(key, art);
  return art;
}

function paintTyre(g, art, wheel, dx, dz, compound) {
  const { left, top, len, depth, side } = wheel;
  const x = left + dx * ppm,
    y = top + side * dz * ppm;
  g.drawImage(art.whole, left, top, len, depth, x, y, len, depth);
  const band = tyreColor[compound];
  if (band) rect(g, x + 13, y + (side === 1 ? depth - 11 : 6), len - 26, 5, band);
}

function racer(g, s, st, c, stop) {
  const matrix = g.getTransform(),
    px = Math.hypot(matrix.a, matrix.b);
  const art = artwork(s, c.i),
    service = st.service,
    raised = service?.lift || 0;
  const exchange = service && wheelPositions(service);
  g.save();
  if (exchange) {
    const spare = exchange[+!c.fresh];
    g.save();
    g.translate(-st.scroll, boxZ);
    g.scale(1 / ppm, 1 / ppm);
    g.translate(-540.5, -210.5);
    for (const wheel of art.wheels)
      paintTyre(g, art, wheel, spare.x, spare.z, c.fresh ? stop.before : stop.after);
    g.restore();
  }
  g.translate(c.wx, c.wz);
  g.rotate(c.angle);
  g.scale(1 / ppm, 1 / ppm);
  g.translate(-540.5, -210.5);
  g.shadowColor = s.style === 'ink' ? '#151b2033' : '#030609df';
  g.shadowBlur = px * (0.144 + raised * 0.84);
  g.shadowOffsetX = -px * 0.068;
  g.shadowOffsetY = px * (0.093 + raised * 0.69);
  g.drawImage(art.body, 0, 0);
  g.shadowBlur = px * 0.082;
  const on = exchange?.[+c.fresh];
  for (const wheel of art.wheels)
    paintTyre(g, art, wheel, on?.x || 0, on?.z || 0, c.fresh ? stop.after : stop.before);
  g.restore();
}

// World coordinates are metres. Pattern origins move with the road even
// while the orthographic camera tracks the car or reverses on a seek.
let grit;
function surface(g, x, paper) {
  if (!grit) {
    grit = document.createElement('canvas');
    grit.width = grit.height = 384;
    const ctx = grit.getContext('2d'),
      bits = ctx.createImageData(384, 384);
    let seed = 237;
    for (let i = 0; i < bits.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const v = seed >>> 31 ? 255 : 0;
      bits.data[i] = bits.data[i + 1] = bits.data[i + 2] = v;
      bits.data[i + 3] = (seed >>> 25) * 0.096;
    }
    ctx.putImageData(bits, 0, 0);
  }
  g.save();
  g.scale(1 / 86, 1 / 86);
  rect(g, (x - 24) * 86, -18 * 86, 48 * 86, 36 * 86, g.createPattern(grit, 'repeat'));
  g.restore();
  if (paper) {
    const tick = '#53636818';
    for (let q = Math.floor(x - 22); q <= x + 22; q++) rect(g, q, -14, 0.011, 28, tick);
    for (let z = -14; z <= 14; z++) rect(g, x - 22, z, 44, 0.011, tick);
  }
}
function scheme(style) {
  if (style === 'ink')
    return {
      paper: true,
      road: '#e5e4dc',
      edge: '#9ba39e',
      kerb: '#46525b',
      grass: '#c4d1cb',
      white: '#fafaf5',
      line: '#73817c',
      rubber: '#36423e13',
      pad: '#eaeae6',
      gold: '#a56a0c',
    };
  if (style === 'day')
    return {
      road: '#6a737e',
      edge: '#253448',
      kerb: '#bb3826',
      grass: '#2e7975',
      white: '#f4f0dd',
      line: '#f8f4e3',
      rubber: '#141b2736',
      pad: '#9da6ac',
      gold: '#ffd45d',
    };
  return {
    road: '#282f3b',
    edge: '#111722',
    kerb: '#cb3827',
    grass: '#194652',
    white: '#dadfe5',
    line: '#c8d2de',
    rubber: '#03071348',
    pad: '#464f5e',
    gold: '#ffc652',
  };
}

function ribbon(g, z, r, scroll, w, color, dash = []) {
  const span = 24;
  g.save();
  g.beginPath();
  g.moveTo(-span, z + span * span * r);
  g.quadraticCurveTo(0, z - span * span * r, span, z + span * span * r);
  g.strokeStyle = color;
  g.lineWidth = w;
  g.setLineDash(dash);
  g.lineDashOffset = scroll;
  g.stroke();
  g.restore();
}

function racingLine(g, st, pal) {
  const { phase, scroll } = st,
    lap = phase === 'lap',
    r = lap ? 1 / 36 : 0,
    width = lap ? 3.7 : 4.86;
  rect(g, -24, -18, 48, 36, pal.grass);
  const strip = (z, w, color, dash = []) => ribbon(g, z, r, scroll, w, color, dash);
  strip(0, width * 2, pal.road);
  for (const sign of [-1, 1]) {
    const edge = sign * width;
    strip(edge, 0.155, pal.edge);
    strip(edge + sign * 0.31, 0.56, pal.white);
    strip(edge + sign * 0.31, 0.56, pal.kerb, [1.7, 1.7]);
    strip(edge + sign * 0.31, 0.24, '#11172118');
    strip(edge + sign * 0.59, 0.038, pal.edge);
    strip(edge + sign * 0.77, 0.035, pal.white);
    strip(edge - sign * 0.071, 0.072, pal.line);
    strip(edge - sign * 0.42, 0.64, pal.rubber);
    strip(edge - sign * 0.39, 0.035, pal.white, [0.73, 3.56]);
    for (const k of [-1, 1]) {
      const z = sign * (lap ? 1.43 : 1.91) + k * 0.83;
      strip(z, 0.36, pal.rubber);
      strip(z, 0.13, pal.rubber, [3, 5.6]);
    }
  }
  g.save();
  g.translate(-scroll, 0);
  if (!lap) {
    // Dashed braking markers and a real hatched buffer terminating at
    // the pit-wall end make the entry and exit legible without labels.
    for (let x = Math.floor((scroll - 21) / 6) * 6; x <= scroll + 21; x += 6) {
      for (const k of [-1, 1]) {
        const z = k * (width - 0.72);
        stroke(g, [x - 0.59, z - 0.13, x, z, x - 0.59, z + 0.13], pal.line + '76', 0.041);
        rect(g, x + 0.16, z - 0.045, 0.82, 0.09, pal.line + '55');
      }
    }
    const entry = phase === 'split',
      tip = entry ? -96 : 72,
      end = entry ? -74 : 48;
    const side = entry ? 1 : -1,
      limit = tip + side * 49;
    const band = new Path2D();
    band.moveTo(tip, -0.18);
    band.lineTo(end, -0.81);
    band.lineTo(limit, -0.81);
    band.lineTo(limit, 0.45);
    band.lineTo(end, 0.45);
    band.closePath();
    g.fillStyle = pal.edge;
    g.fill(band);
    g.save();
    g.clip(band);
    for (let x = Math.min(tip, limit); x < Math.max(tip, limit) + 2; x += 1.38)
      stroke(g, [x, -0.95, x + 0.64, -0.18, x, 0.58], pal.white + 'b0', 0.15);
    g.restore();
    g.strokeStyle = pal.line;
    g.lineWidth = 0.06;
    g.stroke(band);
    const wall = Math.min(end, limit);
    rect(g, wall, -0.55, Math.abs(end - limit), 0.84, '#06091195');
    rect(g, wall, -0.62, Math.abs(end - limit), 0.81, pal.paper ? '#798689' : '#333d4b');
    rect(g, wall, -0.61, Math.abs(end - limit), 0.094, pal.gold);
    rect(g, wall, 0.1, Math.abs(end - limit), 0.08, pal.white);
    for (let i = 0; i < 7; i++) {
      const x = end + side * (0.27 + i * 0.32);
      stroke(g, [x - 0.09, -0.48, x + 0.08, 0.05], pal.gold, 0.14);
    }
    rect(g, end + side * 0.145 - 0.21, -0.58, 0.42, 0.718, '#10151d');
    const signal = entry ? '#ffc244' : '#5dffc5';
    dot(g, end + side * 0.145, -0.22, 0.11, signal);
    if (!pal.paper) light(g, end + side * 0.145, -0.22, 0.78, signal + '6f');
  }
  surface(g, scroll, pal.paper);
  if (!pal.paper) {
    for (let x = Math.floor((scroll - 26) / 14) * 14; x <= scroll + 25; x += 14) {
      light(g, x, -1, 8.1, '#bfdcff1c');
      light(g, x + 8, 3.6, 5.9, '#f7ecce10');
    }
  }
  g.restore();
}

function garage(g, st, pal, team) {
  const { scroll, service } = st,
    { paper, pad, gold, white } = pal;
  const steel = paper ? '#aab0ac' : '#293341',
    dark = paper ? '#49575f' : '#0c121d';
  g.save();
  g.translate(-scroll, boxZ);
  rect(g, scroll - 22, -18, 44, 36, pal.road);
  rect(g, scroll - 22, -10, 44, 12.69, pad);
  for (let y = -9; y <= 2; y += 2.25) rect(g, scroll - 22, y, 44, 0.018, pal.rubber);
  for (let x = Math.floor((scroll - 22) / 3.6) * 3.6; x <= scroll + 22; x += 3.6)
    rect(g, x, -9, 0.018, 11.65, pal.rubber);
  for (let k of [-1, 1]) {
    rect(g, scroll - 22, k * 0.81 - 0.17, 44, 0.34, pal.rubber);
    rect(g, scroll - 22, k * 0.81 - 0.068, 44, 0.136, pal.rubber);
  }
  rect(g, scroll - 22, 2.61, 44, 0.086, gold);
  rect(g, scroll - 22, 2.775, 44, 0.048, white);
  rect(g, scroll - 22, 6.15, 44, 0.062, white);
  rect(g, scroll - 22, 6.62, 44, 0.48, steel);
  for (let i = Math.floor((scroll - 21) / 4.5); i < (scroll + 21) / 4.5; i++) {
    const x = i * 4.5;
    rect(g, x, -6.3, 4.47, 3.1, dark);
    rect(g, x + 0.18, -5.66, 4.08, 2.21, steel);
    rect(g, x + 0.16, -3.42, 4.16, 0.1, i % 3 === 0 ? team : white);
    for (let q = 0; q < 12; q++) rect(g, x + 0.23 + q * 0.335, -5.65, 0.021, 2.1, pal.edge);
    stroke(g, [x - 0.4, 4.18, x + 0.035, 4.43, x - 0.4, 4.68], white + '96', 0.072);
  }
  surface(g, scroll, paper);
  // The parking marks are fixed to the ground. The four carriers move
  // with the same jack and actuator travel used in the WebGL shot.
  for (const k of [-1, 1]) {
    const x = k * 5.9;
    // Lines of the recessed tool cabinets and the feeding hoses outside
    // the driving corridor establish the size of the service bay.
    g.save();
    g.beginPath();
    g.moveTo(x, -1.75);
    g.bezierCurveTo(x - k * 1.05, -1.32, 3.86 * k, -2.72, 2.54 * k, -2.193);
    g.lineWidth = 0.065;
    g.strokeStyle = dark;
    g.stroke();
    g.translate(x, -1.91);
    rect(g, -1.03, -0.59, 2.06, 1.18, dark);
    rect(g, -0.966, -0.51, 1.932, 1.02, steel);
    for (let n = -4; n <= 4; n++) rect(g, n * 0.19 - 0.03, -0.5, 0.021, 1, dark);
    rect(g, -0.995, 0.46, 1.99, 0.078, team);
    rect(g, -0.54, -0.36, 1.08, 0.72, dark);
    for (const q of [-1, 1]) {
      dot(g, 0.24 * q, 0, 0.19, steel);
      dot(g, 0.24 * q, 0, 0.137, pal.edge);
      dot(g, 0.24 * q, 0, 0.075, team);
    }
    g.restore();
    for (let m = 0; m < 9; m++) {
      const a = k * (3.37 + 0.31 * m);
      stroke(g, [a, 2.48, a + k * 0.15, 2.17], gold + '7a', 0.083);
    }
  }
  const y0 = 1.37;
  for (const side of [-1, 1]) {
    rect(g, -3.23, side * y0 - 0.03, 6.46, 0.06, gold);
    for (const x of [-3.22, 3.22]) stroke(g, [x, side * 0.62, x, side * y0], white, 0.07);
    for (const x of [-1.798, 1.636]) {
      const z = side * 1.874,
        arm = service.arm;
      rect(g, x - 1.432, z - 0.417, 2.89, 0.89, '#00000043');
      rect(g, x - 1.42, z - 0.448, 2.84, 0.896, dark);
      rect(g, x - 1.33, z - 0.315, 2.65, 0.63, steel);
      for (let j = -4; j <= 4; j++)
        rect(g, x + 0.303 * j, z - 0.29, 0.035, 0.58, paper ? '#949e9e' : '#4e5969');
      for (const k of [-1, 1]) {
        rect(g, x - 1.31, z + 0.361 * k - 0.026, 2.62, 0.052, k === side ? team : pal.line);
        rect(g, x + k * 1.33 - 0.022, z - 0.38, 0.044, 0.76, pal.line);
      }
      if (arm > 0) {
        stroke(g, [x, z - side * 0.24, x, z - side * arm], dark, 0.36);
        stroke(g, [x, z - side * 0.24, x, z - side * arm], white, 0.207);
      }
    }
  }
  rect(g, -4.1, -0.031, 8.7, 0.062, white);
  rect(g, 1.6, -1.395, 0.074, 2.79, gold);
  const lit = service.go ? '#50fabe' : '#ff4932';
  rect(g, 3.34, -2.32, 0.49, 1.23, dark);
  rect(g, 3.38, -2.28, 0.41, 1.15, '#121722');
  for (const z of [-2.05, -1.71, -1.37]) {
    dot(g, 3.585, z, 0.12, lit);
    if (!paper) light(g, 3.585, z, 0.51, lit + '89');
  }
  if (!paper) light(g, 0, 0, 6, '#d5e2f520');
  g.restore();
}

function wake(g, s, st, c, paper) {
  const other = st.cars.find((a) => a !== c);
  let len = st.phase === 'lap' ? 5 : 4.3;
  if (other && c.wx > other.wx && Math.abs(c.wz - other.wz) < 1.66)
    len = Math.min(len, c.wx - other.wx - 5.45);
  if (len < 0.18) return;
  const color = accent(s, c.i, paper);
  g.save();
  g.translate(c.wx, c.wz);
  g.rotate(c.angle);
  const band = ramp(g, -2.5 - len, 0, -2.44, 0, [
    [0, color + '00'],
    [1, color + (paper ? '49' : '76')],
  ]);
  g.beginPath();
  g.moveTo(-2.4, -0.465);
  g.lineTo(-2.4 - len, -0.31);
  g.lineTo(-2.4 - len, 0.31);
  g.lineTo(-2.4, 0.465);
  g.closePath();
  g.fillStyle = band;
  g.fill();
  rect(
    g,
    -2.5 - len,
    -0.023,
    len + 0.1,
    0.046,
    ramp(g, -2.5 - len, 0, -2.5, 0, [
      [0, color + '00'],
      [1, color + 'e1'],
    ])
  );
  g.restore();
}

export function drawStrategy(g, s, p, W, H, cn, labels = true, hud = false) {
  const { st, scale, cx, cy, angle, z, project } = pitPositions(s, p, W, H, hud),
    pal = scheme(s.style);
  const stops = stopsFor(s);
  g.save();
  g.translate(cx, cy);
  g.rotate(angle);
  g.scale(scale, scale);
  g.translate(0, -z);
  if (st.service) garage(g, st, pal, accent(s, st.cars[0].i, pal.paper));
  else {
    racingLine(g, st, pal);
    for (const c of st.cars) wake(g, s, st, c, pal.paper);
  }
  for (const c of st.cars) racer(g, s, st, c, stops[c.i]);
  g.restore();
  const canvas = g.canvas;
  const view = {
    canvas,
    st,
    project(x, y, z) {
      const [u, v, visible] = project(x, y, z);
      return [(u * canvas.width) / W, (v * canvas.height) / H, visible];
    },
  };
  if (labels) pitGraphics(g, s, p, W, H, cn, view, false);
  return view;
}

export function diagram(g, s, p, W, H, st, prints = true) {
  const tall = H > W;
  const bounds = [];
  rect(g, 0, 0, W, H, '#eeece4');
  for (let y = 0; y < H; y += 48) stroke(g, [0, y, W, y], '#6a777a16');
  for (let x = 0; x < W; x += 48) stroke(g, [x, 0, x, H], '#6a777a16');
  g.save();
  const evidence = tall && ['duel', 'pass'].includes(s.trace?.group);
  g.translate(W / 2, H * (evidence ? 0.433 : 0.504));
  if (tall) g.rotate(-Math.PI / 2);
  let scale = 1600 / (s.kind === 'finish' ? 19 : evidence ? 32 : 28),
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
    const x = W / 2 + (tall ? yy : xx),
      y = H * (evidence ? 0.433 : 0.504) + (tall ? -xx : yy);
    const a = c.angle - (tall ? Math.PI / 2 : 0);
    const dx = scale * (2.8 * Math.abs(Math.cos(a)) + 1.05 * Math.abs(Math.sin(a)));
    const dy = scale * (2.8 * Math.abs(Math.sin(a)) + 1.05 * Math.abs(Math.cos(a)));
    bounds.push({ x, y, i, left: x - dx, right: x + dx, top: y - dy, bottom: y + dy });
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
  return { bounds };
}
