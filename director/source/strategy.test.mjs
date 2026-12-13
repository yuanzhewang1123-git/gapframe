import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preset } from './events.mjs';
import { pitBeat } from './broadcast.mjs';
import { pitPositions, strategyLine } from './strategy.mjs';

for (const [kind, first, late] of [
  ['under', 0, 1],
  ['over', 1, 0],
]) {
  const shot = preset(kind, { source: 'script', lossKnown: false });
  test(kind + ' pairs the tactical car and tyre state with each pit beat', () => {
    for (const [p, expected] of [
      [0, [0, 1]],
      [0.14, [first]],
      [0.27, [first]],
      [0.39, [late]],
      [0.575, [late]],
      [0.58, [late]],
      [0.768, [late]],
      [0.77, [0, 1]],
      [1, [0, 1]],
    ]) {
      const { st, stop } = pitPositions(shot, p);
      assert.deepEqual(
        st.cars.map((c) => c.i),
        expected
      );
      assert.equal(stop, pitBeat(shot, p).car);
      assert.equal(pitBeat(shot, p).box, null);
      if (p === 0.39 || p === 0.575) assert.equal(st.cars[0].fresh, false);
      if (p === 0.768 || p >= 0.77) assert.ok(st.cars.every((c) => c.fresh));
    }
  });
  test(kind + ' keeps the outcome out of the pre-rejoin sequence', () => {
    const behind = preset(kind, { gain: 100 }),
      ahead = preset(kind, { gain: 5000 });
    for (const p of [0, 0.13, 0.14, 0.27, 0.38, 0.39, 0.46, 0.569, 0.58, 0.665, 0.769]) {
      assert.deepEqual(pitPositions(behind, p).pts, pitPositions(ahead, p).pts);
    }
    for (const p of [0.42, 0.55, 0.68, 0.776, 0.84, 0.879])
      for (const cn of [false, true]) {
        assert.deepEqual(strategyLine(behind, p, cn), strategyLine(ahead, p, cn));
      }
    assert.notDeepEqual(strategyLine(behind, 0.88, true), strategyLine(ahead, 0.88, true));
  });
  test(kind + ' projects screen positions and signed nose order in both orientations', () => {
    for (const [W, H] of [
      [1600, 900],
      [900, 1600],
    ])
      for (const [gain, pitAdv, sign] of [
        [1800, 0, 1],
        [1800, -1000, -1],
        [1800, -600, 0],
      ]) {
        const s = preset(kind, { gain, pitAdv, deficit: 1200 });
        for (const p of [0, 0.087, 0.138, 0.276, 0.47, 0.63, 0.772, 0.81, 0.88, 0.949, 1]) {
          const { st, pts, project } = pitPositions(s, p, W, H);
          for (const c of st.cars) {
            const [x, y, visible] = project(c.wx, 0.67, c.wz);
            assert.ok(visible);
            assert.deepEqual(pts[c.i].slice(0, 2), [x, y]);
            assert.ok(x > W * 0.09 && x < W * 0.91 && y > H * 0.18 && y < H * 0.73);
          }
          if (p === 0 || p >= 0.88) {
            const [a, b] = st.cars.map((c) => project(c.wx + 2.775, 0.21, c.wz));
            const dx = W > H ? a[0] - b[0] : b[1] - a[1];
            if (p === 0) assert.ok(dx < 0);
            else if (!sign) assert.ok(Math.abs(dx) < 0.0001);
            else assert.ok(dx * sign > 120);
          }
        }
      }
  });
}

test('the projected car proportions and usable scene area survive narrow and large exports', () => {
  const s = preset('under');
  for (const [w, h] of [
    [384, 216],
    [216, 384],
    [1920, 1080],
    [1080, 1920],
  ]) {
    for (let i = 0; i <= 263; i++) {
      const { st, project } = pitPositions(s, i / 263, w, h);
      for (const c of st.cars) {
        const at = (x, z) =>
          project(
            c.wx + x * Math.cos(c.angle) - z * Math.sin(c.angle),
            0,
            c.wz + x * Math.sin(c.angle) + z * Math.cos(c.angle)
          );
        const [x, y] = at(0, 0),
          fwd = at(1, 0),
          side = at(0, 1);
        assert.ok(
          Math.abs(Math.hypot(fwd[0] - x, fwd[1] - y) - Math.hypot(side[0] - x, side[1] - y)) < 1e-7
        );
        for (const nose of [-2.56, 2.775])
          for (const corner of [-1.06, 1.06]) {
            const [xx, yy, visible] = at(nose, corner);
            assert.ok(
              visible && xx > 0.025 * w && xx < 0.975 * w && yy > 0.17 * h && yy < 0.75 * h,
              'body clipped at frame ' + i + ' for ' + w + ' x ' + h
            );
          }
      }
    }
  }
});
