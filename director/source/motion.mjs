import { battleBeat } from './broadcast.mjs';
import { clamp, finishPlan, fps, isPit, strategic } from './events.mjs';
export const mix = (a, b, p) => a + (b - a) * p;
export function ease(s, e, t) {
  const u = clamp((t - s) / (e - s));
  return u * u * (3 - 2 * u);
}
export const arc = (s, z, r) =>
  r ? [(r - z) * Math.sin(s / r), r - (r - z) * Math.cos(s / r)] : [s, z];
export function stages(s, lang = 'zh') {
  const ui = (a, b) => (lang === 'zh' ? a : b),
    sets = {
      pass: [
        [0, ui('尾流跟车', 'Close in')],
        [0.23, ui('抽头', 'Pull out')],
        [0.43, s.move === 'attempt' ? ui('靠近', 'Closing') : ui('并排', 'Side by side')],
        [
          0.7,
          s.move === 'attempt'
            ? ui('尝试超车', 'Attempt')
            : s.move === 'held'
              ? ui('守住位置', 'Defended')
              : s.move === 'level'
                ? ui('保持并排', 'Level')
                : ui('完成超越', 'Move ahead'),
        ],
      ],
      bend: [
        [0, ui('入弯', 'Turn in')],
        [0.36, ui('弯心', 'Apex')],
        [0.68, ui('出弯', 'Exit')],
      ],
      chase: [
        [0, ui('直道跟车', 'Follow')],
        [0.43, ui('尾流追击', 'Close in')],
      ],
      start: [
        [0, ui('五灯依次亮起', 'Five lights')],
        [0.43, ui('熄灯', 'Lights out')],
        [0.56, ui('起步加速', 'Launch')],
      ],
      finish: [
        [0, ui('接近计时线', 'Approach')],
        [0.36, ui('冲线慢放', 'Slow motion')],
        [0.79, ui('定格对比', 'Hold')],
      ],
    };
  if (s.trace?.group === 'exchange') {
    return Array.from({ length: s.trace.turns }, (_, i) => {
      const driver = s.names[i % 2],
        lap = s.trace.turnLaps?.[i] ?? s.lap;
      return [
        i / s.trace.turns,
        'L' + lap + ' ' + driver + (i ? ui(' 回击', ' replies') : ui(' 进攻', ' attacks')),
      ];
    });
  }
  if (isPit(s)) {
    let r = strategic(s);
    return [
      [0, ui('进站前', 'Before')],
      [0.14, r.first ? ui('前车先进站', 'Leader pits') : ui('后车先进站', 'Chaser pits')],
      [0.39, ui('停站窗口', 'Pit window')],
      [0.58, r.first ? ui('后车进站', 'Chaser pits') : ui('前车进站', 'Leader pits')],
      [0.77, ui('重新汇合', 'Rejoin')],
      [0.88, ui('换位结果', 'Outcome')],
    ];
  }
  return sets[s.kind];
}
export function stepAt(s, p) {
  return stages(s).findLastIndex((a) => a[0] <= p);
}
export function animState(s, p) {
  const t = (p * (s.frames - 1)) / fps,
    q = s.side === -1 ? -1 : 1;
  const A = { x: 0, z: 1, yaw: 0 },
    B = { x: 0, z: -1, yaw: 0 },
    cars = [A, B];
  let scroll = 0,
    R = 0,
    rate = 1,
    lights = -1,
    nose = 2.775;
  if (s.kind === 'pass') {
    // Leave the slipstream before overlap. Return only after 5.33 m of clearance.
    const held = s.move === 'held',
      level = s.move === 'level' || s.move === 'attempt';
    let move = ease(0.061, 0.333, p),
      back = level ? 0 : held ? ease(0.824, 1, p) : ease(0.738, 0.982, p);
    A.z = q * (-1.03 + 3.04 * (move - back));
    B.z = -1.03 * q;
    const dx = held
      ? mix(-11.5, -0.85, ease(0, 0.58, p)) - 7.2 * ease(0.62, 0.92, p)
      : level
        ? mix(-11.5, s.move === 'attempt' ? -3.4 : 0, ease(0, s.move === 'attempt' ? 0.97 : 0.596, p))
        : 23 * (p - 0.5);
    A.x = dx * 0.55;
    B.x = -dx * 0.45;
    A.yaw =
      q *
      (0.043 * Math.sin(Math.PI * clamp((p - 0.061) / 0.272)) -
        (level
          ? 0
          : 0.052 * Math.sin(Math.PI * clamp(held ? (p - 0.824) / 0.176 : (p - 0.738) / 0.244))));
    scroll = t * 40;
    rate = 1;
  } else if (s.kind === 'finish') {
    const plan = finishPlan(s),
      last = Math.max(...plan.t);
    // Real gaps can be very large. Fit the line, never change the order.
    const span = plan.dt,
      velocity = Math.min(9.9, 3.35 / Math.max(span, 0.05));
    const now = t;
    let travel = now - last,
      tail = 0.14;
    if (travel > 0) {
      let u = clamp(travel / tail);
      travel = tail * (u - (u * u) / 2);
    }
    const localTime = last + travel;
    const pre = Math.max(0, Math.min(...plan.t) - now);
    cars.forEach((ob, i) => {
      const d = localTime - plan.t[i];
      // Travel in a moving reference frame. The painted timing line stays at world x=0.
      ob.x = d * velocity - nose - (1.55 * pre * pre) / (1 + pre * 0.55);
      ob.z = i ? -1.48 : 1.48;
      ob.passed = now + 1e-8 >= plan.t[i];
    });
    rate = plan.slow;
  } else if (s.kind === 'start') {
    const go = ((s.frames - 1) / fps) * 0.43;
    lights = t < go ? Math.min(5, 1 + Math.floor((t / go) * 6.25)) : 0;
    const vec = [s.reactA, s.reactB].map((ms) => {
      const reaction = Math.min(1, ((s.frames - 1) / fps) * 0.36);
      let d = Math.max(0, t - go - (ms / 1000) * reaction);
      return (4.25 * d * d) / (1 + 0.16 * d);
    });
    scroll = (vec[0] + vec[1]) / 2;
    cars.forEach((a, i) => {
      a.x = vec[i] - scroll;
      a.z = i ? -1.62 : 1.62;
    });
  } else if (s.kind === 'bend') {
    R = 42;
    scroll = t * 26;
    const u = ease(0, 1, p),
      gap = mix(s.initial, s.closing, u);
    A.x = -gap / 2;
    B.x = gap / 2;
    for (const [i, o] of cars.entries()) {
      let phase = p + (i ? 0.055 : -0.045);
      o.z = -2.12 + 4.65 * Math.sin(phase * Math.PI) ** 2;
      o.yaw = 0.104 * Math.sin(2 * phase * Math.PI);
    }
  } else {
    scroll = t * 48;
    const timing = battleBeat(s, p);
    const gap = timing
      ? 6.4 + 4.1 * clamp(timing.spacing / 1000)
      : mix(s.initial, s.closing, ease(0, 0.96, p));
    A.x = -gap / 2;
    B.x = gap / 2;
    A.z = timing ? 0.35 + q * 0.7 * Math.sin(p * 2.8) ** 2 : 0.3 + q * 1.8 * ease(0.57, 1, p);
    B.z = -0.21;
  }
  for (const [i, o] of cars.entries()) {
    o.travel = scroll + o.x;
    o.angle = (R ? o.x / R : 0) + o.yaw;
    [o.wx, o.wz] = arc(o.x, o.z, R);
  }
  return { cars, scroll, R, rate, lights, t };
}
export function finishCenter(st) {
  // Follow the pack until both noses are in view. Ease to the fixed line for the finish.
  const center = 0.5 * (st.cars[0].x + st.cars[1].x);
  return mix(center + 0.85, -0.95, ease(-9, -3.75, center));
}
export function camAt(s, p, st, tall) {
  const a = st.cars[0],
    b = st.cars[1],
    q = s.side;
  let mode = s.cam;
  if (mode === 'auto') {
    if (s.kind === 'finish')
      mode =
        p < Math.min(0.25, ((Math.min(...finishPlan(s).t) * fps) / (s.frames - 1)) * 0.61)
          ? 'line'
          : 'top';
    else if (s.kind === 'pass')
      mode =
        p < 0.29
          ? 'follow'
          : p < 0.72
            ? 'side'
            : s.move === 'held'
              ? 'follow'
              : s.move === 'level' || s.move === 'attempt'
                ? 'top'
                : 'front';
    else if (s.kind === 'bend') mode = p < 0.45 ? 'crane' : 'bend';
    else if (s.kind === 'start') mode = p < 0.54 ? 'front' : 'lift';
    else if (s.trace?.group === 'duel') mode = p < 0.34 ? 'follow' : p < 0.73 ? 'side' : 'top';
    else mode = p < 0.53 ? 'follow' : 'hero';
  }
  const orient = tall ? 1 : 0,
    dim = tall ? 1.58 : 1;
  const at = (x, y, z, tx, ty, tz, d, roll = 0) => ({
    eye: [x, y, z],
    look: [tx, ty, tz],
    fov: d,
    roll,
    mode,
  });
  if (mode === 'line') {
    const center = finishCenter(st);
    return tall
      ? at(center + 8.3, 9, 6.62, center - 0.28, 0.5, 0, 60, -0.016)
      : at(center + 6.1 - 4.2 * p, 3.18 + 1.1 * p, 13.6, center - 0.22, 0.57, 0, 26.1, 0.019);
  }
  if (mode === 'top') {
    if (s.kind === 'finish') {
      let center = finishCenter(st);
      return {
        eye: [center, 21, 0],
        look: [center, 0, 0],
        up: tall ? [1, 0, 0] : [0, 0, -1],
        ortho: (tall ? 18.2 : 18.7) * (1 - 0.106 * ease(0.51, 1, p)),
        mode,
      };
    }
    const evidence = tall && ['pass', 'duel'].includes(s.trace?.group);
    const center = evidence ? -2.15 : 0;
    return {
      eye: [center, 25, 0],
      look: [center, 0, 0],
      up: tall ? [1, 0, 0] : [0, 0, -1],
      ortho: Math.max(evidence ? 32 : 22.4, Math.abs(a.x - b.x) + 8.2),
      mode,
    };
  }
  if (mode === 'follow') {
    const back = tall ? 12.25 : 9.2;
    return at(
      a.x - back,
      2.05 + 0.7 * Math.cos(3 * p),
      a.z + q * (tall ? 1.56 : 3.4),
      a.x + 3.15,
      0.56,
      a.z * 0.33,
      tall ? 47.5 : 27,
      -0.025 * q
    );
  }
  if (mode === 'front') {
    const head = Math.max(a.x, b.x),
      x = head + (tall ? 13.7 : 11.5) + 2.1 * Math.sin(3 * p);
    const side = s.kind === 'start' ? -1 : q;
    return at(
      x,
      0.88 + 1.28 * (1 - p),
      side * (tall ? 1.9 : 4.65),
      head - 2.7,
      0.62,
      tall ? (a.z + b.z) / 2 : 0.1,
      tall ? 43 : 21,
      side * 0.012
    );
  }
  if (mode === 'lift') {
    return at(12 + 9 * p, 4.8 + 5 * p, -5.5, 0, 0.52, 0, tall ? 49 : 24, -0.025);
  }
  if (mode === 'crane') {
    if (tall) return at(13.4 - 3 * p, 14.8 - 7 * p, -5.6 - 4 * p, 0, 0.25, 0.68, 58, 0.06);
    return at(9.1 - 12 * p, 15.2 - 9 * p, -10.5, 0, 0, 0.7, 38, 0.048);
  }
  if (mode === 'bend') {
    return at(
      15.7,
      2.4 + 0.4 * Math.sin(4 * p),
      8.35 - 13 * (p - 0.5),
      3.3,
      0.32,
      0.2,
      tall ? 54 : 23,
      0.045
    );
  }
  if (mode === 'hero') {
    return at(a.x + 8.85, 1.15 + 0.68 * p, a.z + 7.6, a.x, 0.46, a.z, tall ? 51 : 20, 0.018);
  }
  if (mode === 'side') {
    const width = Math.max(0, Math.abs(a.x - b.x) - 5);
    if (tall && s.kind === 'pass')
      return at(
        11.6 - 3.4 * (p - 0.3),
        10.1,
        q * (5.94 - 1.3 * (p - 0.3)),
        0,
        0.45,
        0.55 * q,
        51.3 + 1.2 * Math.min(4, Math.abs(a.x - b.x)) + 0.88 * width,
        -0.063 * q
      );
    return at(
      7.2 - 12 * (p - 0.3),
      2.08 + 1.9 * Math.sin(p * 3.14159),
      q * ((14.5 + width * 1.05) * dim),
      0,
      0.52,
      0.18,
      tall ? 53.5 : 27.4,
      -0.022 * q
    );
  }
  return at(13, 1.35, 3.6, 0, 0.52, 0, 24);
}
