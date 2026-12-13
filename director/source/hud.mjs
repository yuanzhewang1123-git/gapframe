import { clamp, isPit } from './events.mjs';
import { hudReading } from './telemetry.mjs';
import { accent, mono, sans, txt, dot, stroke, rect } from './type.mjs';

// Preserve the camera path and direction. Reserve a little space above the
// moving envelope when the HUD is enabled, including during the pit closeup.
export function hudLens(lens, state, tall) {
  if (state.phase && lens.frame) {
    const [cx, , sx, sy] = lens.frame;
    return { ...lens, frame: [cx, tall ? 0.457 : 0.466, sx, Math.min(sy, tall ? 0.438 : 0.336)] };
  }
  if (!lens.ortho && ['follow', 'front'].includes(lens.mode)) {
    return { ...lens, frame: [0.5, tall ? 0.465 : 0.51, tall ? 0.87 : 0.91, tall ? 0.45 : 0.438] };
  }
  return lens;
}

// Project a conservative car envelope through the very same lens used for
// the frame. Plan view supplies already-transformed rectangles.
export function carBounds(view, W, H) {
  if (view?.bounds) return view.bounds;
  if (!view?.project) return [];
  const project = (x, y, z) => {
    const [u, v, visible] = view.project(x, y, z);
    return [(u * W) / view.canvas.width, (v * H) / view.canvas.height, visible];
  };
  const boxes = [];
  for (const [n, c] of view.st.cars.entries()) {
    const [x, y, visible] = project(c.wx, 0.87, c.wz);
    if (!visible || !Number.isFinite(x + y)) continue;
    const sin = Math.sin(c.angle),
      cos = Math.cos(c.angle);
    const b = { i: c.i ?? n, x, y, left: x, top: y, right: x, bottom: y };
    for (const u of [-2.79, 2.79])
      for (const v of [-1.02, 1.02])
        for (const height of [0, 1.02]) {
          const [px, py] = project(c.wx + cos * u - sin * v, height, c.wz + sin * u + cos * v);
          b.left = Math.min(b.left, px);
          b.right = Math.max(b.right, px);
          b.top = Math.min(b.top, py);
          b.bottom = Math.max(b.bottom, py);
        }
    boxes.push(b);
  }
  return boxes;
}

// Stateless placement makes seeks, preview, PNG, and video frames agree.
// Try the roof first, then a free side. Hide rather than cover the subject.
export function placeHud(car, boxes, { width, height, top, bottom }) {
  if (!car || car.x < 0 || car.x > width || car.y < 0 || car.y > height) return null;
  const tall = height > width,
    w = tall ? 322 : 318,
    h = tall ? 72 : 68;
  const left = clamp(car.x - w / 2, 24, width - w - 24);
  const fit = (x, y) => {
    x = clamp(x, 24, width - w - 24);
    if (
      y < top ||
      y + h > bottom ||
      boxes.some((b) => b.left < x + w + 9 && b.right > x - 9 && b.top < y + h + 9 && b.bottom > y - 9)
    )
      return null;
    return { x, y, w, h };
  };
  let y = Math.min(bottom - h, car.top - h - (tall ? 40 : 34));
  // Start moving away before a rival reaches the plate. A hard collision
  // switch can make the HUD jump the length of a car from one frame to the next.
  for (const b of boxes) {
    if (b === car || b.top >= car.top || b.bottom < y - 150) continue;
    const space = Math.max(b.left - left - w, left - b.right) - 12;
    const u = clamp(space / 160);
    y -= Math.max(0, y - (b.top - h - 24)) * (1 - u * u * (3 - 2 * u));
  }
  const above =
    fit(left, Math.max(top, y)) ||
    fit(left, Math.max(top, Math.min(...boxes.map((b) => b.top)) - h - 24));
  if (above) return above;
  const sides =
    car.x > width / 2 ? [car.left - w - 36, car.right + 36] : [car.right + 36, car.left - w - 36];
  for (const x of sides)
    for (const v of [car.top - 10, car.y - h / 2, car.bottom - h])
      if (fit(x, clamp(v, top, bottom - h))) return fit(x, clamp(v, top, bottom - h));
  return fit(left, Math.min(car.bottom + 29, bottom - h)) || fit(left, bottom - h);
}

export function drawHud(g, s, p, view, W, H, cn, labels, caption) {
  const reading = hudReading(s, p),
    tall = H > W;
  const boxes = carBounds(view, W, H);
  // exchangeView reorders the models on every reply. The attacker is slot 0.
  const target = boxes.find((b) => b.i === (s.trace?.group === 'exchange' ? 0 : reading.i));
  const avoid = boxes.slice();
  if (s.kind === 'start' && p < 0.563)
    avoid.push({ left: W / 2 - 198, right: W / 2 + 198, top: 0, bottom: tall ? 367 : 166 });
  const confined = isPit(s) || s.trace?.group === 'duel' || s.trace?.group === 'pass';
  const area = {
    width: W,
    height: H,
    top: labels ? (tall ? 271 : 171) : 35,
    bottom:
      labels && confined
        ? tall
          ? 1100
          : caption
            ? 580
            : 646
        : tall
          ? caption
            ? 1340
            : 1450
          : caption
            ? 710
            : 800,
  };
  const plate = placeHud(target, avoid, area);
  if (!plate) return null;
  const { x, y, w, h } = plate;
  const muted = reading.mode === 'missing',
    demo = reading.mode === 'simulated';
  const color = accent(s, reading.i, false);
  const bx = clamp(target.x, x + 5, x + w - 5),
    by = clamp(target.y, y + 3, y + h - 3);
  const nx = target.x - bx,
    ny = target.y - by;
  // End at the vehicle silhouette, clear of the cockpit and the wheels.
  const r = Math.min(
    Math.abs(((nx >= 0 ? target.left : target.right) - target.x) / (nx || 0.001)),
    Math.abs(((ny >= 0 ? target.top : target.bottom) - target.y) / (ny || 0.001)),
    0.88
  );
  const tx = target.x - nx * r,
    ty = target.y - ny * r;
  g.save();
  g.lineJoin = 'round';
  let line = [bx, by, tx, ty];
  const obstructed = boxes.find(
    (b) =>
      b !== target &&
      [0.1, 0.25, 0.5, 0.75, 1].some((q) => {
        const px = bx + (tx - bx) * q,
          py = by + (ty - by) * q;
        return px > b.left && px < b.right && py > b.top && py < b.bottom;
      })
  );
  // In a rear shot the leader may sit directly above the attacker. Route the
  // stem around the leader and end beside the correct chassis.
  if (view?.lens?.mode === 'side') {
    // Wheel-to-wheel in a side pan, project onto the visible cockpit of
    // the foreground car. A lateral route would cross its entire wing.
    line = [bx, by, target.x, target.y - 9];
  } else if (obstructed) {
    const left = obstructed.left - 19;
    const right = obstructed.right + 19;
    const useLeft = right > W - 12 || (left >= 12 && target.x <= obstructed.x);
    const outside = clamp(useLeft ? left : right, 12, W - 12);
    // The safety envelope includes the ends of both wings. Anchor the dot
    // at the cockpit shoulder, not at an empty corner of that envelope.
    const edge = clamp(
      target.x + (useLeft ? -1 : 1) * Math.min(67, (target.right - target.left) * 0.15),
      12,
      W - 12
    );
    const level = clamp(target.y, target.top + 10, target.bottom - 8);
    line = [
      clamp(outside, x + 12, x + w - 12),
      y + h / 2,
      outside,
      y + h / 2,
      outside,
      level - 30,
      edge,
      level,
    ];
  }
  stroke(g, line, '#02060a9e', 5);
  stroke(g, line, '#ffffffd9', 2);
  dot(g, line.at(-2), line.at(-1), 7, '#080d14');
  dot(g, line.at(-2), line.at(-1), 5, color);
  g.translate(x, y);
  g.fillStyle = '#080e17f5';
  g.shadowColor = '#0009';
  g.shadowBlur = 12;
  g.shadowOffsetY = 3;
  g.beginPath();
  g.roundRect(0, 0, w, h, 11);
  g.fill();
  g.shadowColor = 'transparent';
  g.strokeStyle = '#ffffff4d';
  g.lineWidth = 1.3;
  g.stroke();
  rect(g, 0, 10, 6, h - 20, color);
  const mid = h / 2;
  txt(g, reading.code, 53, mid + 2, 29, '#fff', 760, 'center', sans, 0.2, 77);
  const tag = muted ? (cn ? '缺测' : 'NO DATA') : demo ? (cn ? '模拟' : 'SIM') : cn ? '实测' : 'DATA';
  txt(
    g,
    tag,
    53,
    mid + 23,
    16,
    muted ? '#b9c0cb' : demo ? '#ffbf83' : '#83f5cd',
    700,
    'center',
    cn ? sans : mono,
    1.2,
    80
  );
  rect(g, 99, 13, 1.5, h - 26, '#ffffff35');
  txt(g, String(reading.speed ?? '—'), 183, mid + 14, 42, '#fff', 720, 'right', sans, -1, 77);
  txt(g, 'km/h', 191, mid + 12, 19, '#bdcbd6', 580, 'left', sans, 0, 47);
  rect(g, 248, 13, 1.5, h - 26, '#ffffff35');
  const gear = reading.gear === 0 ? 'N' : reading.gear == null ? '—' : 'G' + reading.gear;
  txt(g, gear, 282, mid + 11, 31, '#fff', 720, 'center', mono, -1, 55);
  g.restore();
  return reading;
}
