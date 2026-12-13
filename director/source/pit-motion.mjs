import { clamp, strategic } from './events.mjs';
import { serviceTiming } from './service.mjs';
import { ease, mix } from './motion.mjs';

// Local X is the direction of travel. Keep the subject near the origin for the
// shadow camera and move the circuit by -scroll. All distances are illustrative.
export const boxZ = -6.95,
  laneZ = -2.8;
function car(i, scroll, wx, wz, fresh, angle = 0, yaw = 0) {
  return { i, wx, wz, fresh, angle, yaw, travel: scroll + wx };
}

// Angle follows the path tangent. Front-wheel steering follows curvature, so
// the driver unwinds the lock before the car is stationary on the marks.
function follow(i, scroll, wx, path, fresh) {
  const x = scroll + wx,
    wz = path(x),
    f = path(x + 0.1),
    b = path(x - 0.1);
  const slope = (f - b) * 5,
    angle = Math.atan(slope);
  const yaw = Math.atan(((f + b - 2 * wz) * 270) / (1 + slope * slope) ** 1.5);
  return car(i, scroll, wx, wz, fresh, angle, yaw);
}

// Quintic easing makes both the heading and curvature continuous at
// each end of the turn. This avoids snapping the wheels to full lock.
function turn(start, end, x) {
  const q = clamp((x - start) / (end - start));
  return q * q * q * (10 - 15 * q + 6 * q * q);
}

function stop(i, t, late) {
  const approach = clamp(1 - t / 0.38),
    launch = clamp((t - 0.68) / 0.32),
    scroll = -20 * approach ** 1.52 + 19 * launch ** 1.64,
    path = (x) => mix(boxZ, laneZ, turn(0.35, x < 0 ? 20 : 19, Math.abs(x))),
    u = clamp((t - 0.38) / 0.3),
    raised = ease(0, 0.11, u) - ease(0.9, 1, u),
    off = 1.04 * (ease(0.11, 0.32, u) - ease(0.68, 0.9, u)),
    service = {
      focus: ease(0.18, 0.36, t) - ease(0.7, 0.87, t),
      lift: 0.094 * raised,
      off,
      arm: (1.04 - off) * raised,
      slide: ease(0.32, 0.68, u),
      go: t >= 0.68,
    };
  return {
    phase: 'box',
    t,
    late,
    scroll,
    service,
    R: 0,
    cars: [follow(i, scroll, 0, path, u >= 0.5)],
  };
}

export function pitState(s, p) {
  const { first, second, after } = strategic(s);
  if (p < 0.14) {
    const t = p / 0.14,
      scroll = mix(-139, -75, t),
      gap = 6.35 + 2.4 * clamp(s.deficit / 2000),
      cars = [0, 1].map((i) =>
        follow(
          i,
          scroll,
          (i - 0.5) * gap,
          (x) => (i === first ? mix(2.15, laneZ, turn(-125, -81, x)) : 2.15),
          false
        )
      );
    return { phase: 'split', t, scroll, cars, R: 0, first };
  }
  if (p < 0.39) return stop(first, serviceTiming(s, p).pose, false);
  if (p < 0.58) {
    const t = (p - 0.39) / 0.19,
      scroll = t * 88,
      R = 42,
      z = -1.45 + 4.45 * Math.sin(t * Math.PI) ** 2,
      angle = Math.atan((4.45 * Math.PI * Math.sin(2 * Math.PI * t)) / 88);
    return { phase: 'lap', t, scroll, R, cars: [car(first, scroll, 0, z, true, angle)] };
  }
  if (p < 0.77) return stop(second, serviceTiming(s, p).pose, true);

  // Integrate a speed ramp into the overhead hold. The early stopper is on
  // the straight, closing on the car leaving the pits. Preserve exact ties.
  const u = clamp((p - 0.84) / 0.09),
    slow = 0.09 * (u ** 3 - 0.5 * u ** 4) + Math.max(0, p - 0.93),
    scroll = 38 + 455 * (p - 0.77) - 396 * slow,
    target = Math.sign(after) * (3.1 + 3.4 * clamp(Math.abs(after) / 1400)),
    difference = mix(-8.4, first ? -target : target, ease(0.77, 0.88, p)),
    cars = [0, 1].map((i) =>
      follow(
        i,
        scroll,
        difference === 0 ? 0 : i === first ? difference / 2 : -difference / 2,
        (x) => mix(i === first ? 2.15 : laneZ, i === first ? 1.37 : -1.37, turn(51, 81, x)),
        true
      )
    );
  return { phase: 'rejoin', t: (p - 0.77) / 0.23, scroll, cars, R: 0 };
}

// Recompose from a fresh lens in portrait. For the timing hold the road
// runs toward screen right in landscape and toward the top in portrait.
export function pitLens(st, tall) {
  const { phase, t, cars, late } = st;
  const c = cars[0],
    z = c.wz;
  const at = (eye, look, fov, pan, roll = 0, frame = [0.5, 0.462, 0.875, tall ? 0.515 : 0.472]) => ({
    eye,
    look,
    fov,
    pan,
    roll,
    frame,
  });
  if (phase === 'split') {
    const direction = st.first ? 1 : -1;
    const mid = (z + st.cars[1].wz) / 2;
    return tall
      ? at([-14, 5.8 + 9 * t, mid + 1.2], [0, 0.55, mid], 42, 0.5)
      : at([direction * (14 - 5 * t), 2.5 + 7 * t, mid + 8 + 5 * t], [0, 0.47, mid], 19, 0.68, -0.022);
  }
  if (phase === 'box') {
    const braking = ease(0.03, 0.46, t),
      departing = ease(0.67, 1, t),
      pan = 0.42 * (1 - ease(0.03, 0.38, t) + ease(0.68, 1, t)),
      x = late
        ? 9 - 4.1 * braking - 7 * departing - 3.15 * t
        : 7 - 7.7 * braking - 3.5 * departing - 3.35 * t;
    // Let the chase rig follow some of the steering, particularly in portrait.
    const a = c.angle * (tall ? 0.72 : 0.43),
      co = Math.cos(a),
      si = Math.sin(a);
    const rig = (dx, y, dz) => [co * dx - si * dz, y, z + si * dx + co * dz];
    if (tall)
      return at(
        rig(late ? 7.9 : -7.9, 5.9 + 4.2 * braking - 5 * departing, 3.2 - 2.65 * t),
        [0, 0.35, z],
        40,
        pan,
        0,
        [0.5, 0.439, 0.855, 0.496 - 0.04 * (braking - departing)]
      );
    return at(
      rig(x, (late ? 3.9 : 5.9) - 1.6 * braking + 1.6 * departing - 0.59 * t, 6.4 + 3 * braking),
      [0, 0.38, z],
      22,
      pan,
      -0.016,
      [0.5, 0.42, 0.73 - 0.078 * (braking - departing), 0.46]
    );
  }
  if (phase === 'lap') {
    const x = 10.9 - 4.2 * t;
    return tall
      ? at([x, 2.4 + 2 * t, z + 3.5], [0, 0.42, z], 37, 0.92, 0.042, [0.5, 0.46, 0.876, 0.49])
      : at([x, 1.32 + 0.83 * t, z + 6.1], [0, 0.42, z], 18, 0.93, 0.033, [0.598, 0.465, 0.68, 0.48]);
  }
  const close = ease(0.08, 0.11 / 0.23, t),
    rise = ease(0.28, 1, t),
    height = (tall ? 15.6 : 15.3) + 3.2 * rise,
    side = (1 - close) * (tall ? 14 : 15);
  const lens = at(
    tall ? [-side, height, 0] : [0, height, side],
    [0, 0.35, 0],
    tall ? 50 : 25,
    0.74 - 0.63 * close
  );
  lens.frame = [0.5, 0.46, 0.87, (tall ? 0.519 : 0.467) - 0.036 * ease(0.11 / 0.23, 1, t)];
  lens.up = tall ? [1, 0, 0] : [0, 0, -1];
  return lens;
}

// The two tyres are side by side on the carrier, offset longitudinally.
// Only one can travel along the axle at a time.
export function wheelPositions({ off, slide }) {
  return [
    { x: -0.96 * slide, z: slide <= 0.5 ? off : 1.04 },
    { x: 0.96 * (1 - slide), z: slide >= 0.5 ? off : 1.04 },
  ];
}
