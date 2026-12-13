import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carBounds, placeHud } from './hud.mjs';
const box = (i, x, y, w, h) => ({
  i,
  x,
  y,
  left: x - w / 2,
  right: x + w / 2,
  top: y - h / 2,
  bottom: y + h / 2,
});
test('follow the subject above its roof, inside the safe area and clear of rivals', () => {
  for (const [width, height] of [
    [1600, 900],
    [900, 1600],
  ]) {
    const bounds = { width, height, top: height * 0.2, bottom: height * 0.71 };
    const focus = box(0, width / 2, height / 2, 220, 86);
    const normal = placeHud(focus, [focus], bounds);
    assert.ok(normal.y + normal.h < focus.top);
    assert.ok(Math.abs(normal.x + normal.w / 2 - focus.x) < 2);
    for (const car of [focus, box(0, 19, 370, 175, 140), box(0, width - 21, 631, 224, 68)]) {
      const others = [car, box(1, car.x, car.y - 140, 224, 89)];
      const hud = placeHud(car, others, bounds);
      assert.ok(hud);
      assert.ok(
        hud.x > 0 && hud.y >= bounds.top && hud.x + hud.w < width && hud.y + hud.h <= bounds.bottom
      );
      for (const b of others)
        assert.ok(
          hud.x + hud.w < b.left || hud.x > b.right || hud.y + hud.h < b.top || hud.y > b.bottom
        );
    }
    assert.equal(placeHud(box(0, -200, 440, 30, 30), [], bounds), null);
    const large = box(0, width / 2, height / 2, width, height);
    assert.equal(placeHud(large, [large], bounds), null);
  }
});
test('projection accounts for active pit driver, lens, resize and screen-space plan view', () => {
  const view = {
    canvas: { width: 800, height: 450 },
    st: { cars: [{ i: 1, wx: 5, wz: 2, angle: 0 }] },
    project: (x, y, z) => [300 + x * 20, 200 + z * 20 - y * 10, true],
  };
  const [b] = carBounds(view, 1600, 900);
  assert.equal(b.i, 1);
  assert.equal(b.x, 800);
  assert.ok(b.top < 460 && b.left < 700 && b.right > 900);
  assert.deepEqual(carBounds({ project: () => {}, bounds: [b] }, 1600, 900), [b]);
});

test('reframe the 3D pit lens to leave a roof lane between titles and stop clocks', async () => {
  const { hudLens } = await import('./hud.mjs');
  const { pitState, pitLens } = await import('./pit-motion.mjs');
  const { preset } = await import('./events.mjs');
  for (const tall of [false, true])
    for (const kind of ['under', 'over']) {
      const s = preset(kind),
        H = tall ? 1600 : 900;
      for (let f = 0; f < s.frames; f++) {
        const st = pitState(s, f / (s.frames - 1));
        const original = pitLens(st, tall),
          before = structuredClone(original);
        const { frame } = hudLens(original, st, tall);
        assert.deepEqual(original, before);
        assert.ok((frame[1] - frame[3] / 2) * H >= (tall ? 370 : 260));
        assert.ok((frame[1] + frame[3] / 2) * H <= (tall ? 1090 : 580));
      }
    }
});
test('plan and 3D pit shots follow the same driver through service, interlude and rejoin with HUD on', async () => {
  const { pitPositions } = await import('./strategy.mjs');
  const { hudReading } = await import('./telemetry.mjs');
  const { preset } = await import('./events.mjs');
  for (const kind of ['under', 'over']) {
    const s = preset(kind);
    for (let f = 0; f < s.frames; f++) {
      const p = f / (s.frames - 1),
        { st } = pitPositions(s, p, 900, 1600, true);
      assert.ok(st.cars.some((c) => c.i === hudReading(s, p).i));
    }
  }
});
