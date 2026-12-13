import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preset } from './events.mjs';
import { pitState, pitLens, wheelPositions } from './pit-motion.mjs';

for (const [kind, first, second] of [
  ['under', 0, 1],
  ['over', 1, 0],
]) {
  const s = preset(kind);
  test(kind + ' opens with B ahead, then sends only the early stopper down the pit lane', () => {
    for (const p of [0, 0.05, 0.09, 0.13, 0.1399]) {
      const [a, b] = pitState(s, p).cars;
      assert.ok(a.wx < b.wx);
      assert.ok(Math.abs(a.wx - b.wx) > 5.4 || Math.abs(a.wz - b.wz) > 2.2);
    }
    const split = pitState(s, 0.1399).cars;
    assert.ok(split[first].wz < -1.6);
    assert.ok(split[second].wz > 1.5);
    const lap = pitState(s, 0.46);
    assert.deepEqual(
      lap.cars.map((c) => [c.i, c.fresh]),
      [[first, true]]
    );
    assert.ok(lap.R > 0);
  });

  test(kind + ' stops for both wheel changes and only drives away on fitted tyres', () => {
    for (const [start, end, who] of [
      [0.14, 0.39, first],
      [0.58, 0.77, second],
    ]) {
      const at = (u) => pitState(s, start + (end - start) * u);
      const incoming = at(0.1),
        change = at(0.53),
        release = at(0.91);
      assert.equal(incoming.cars[0].i, who);
      assert.equal(incoming.cars[0].fresh, false);
      assert.equal(release.cars[0].fresh, true);
      assert.ok(incoming.scroll < change.scroll && release.scroll > change.scroll);
      assert.ok(incoming.cars[0].wz > change.cars[0].wz && release.cars[0].wz > change.cars[0].wz);
      let prev = at(0);
      for (let frame = 1; frame <= 240; frame++) {
        const st = at(frame / 241),
          car = st.cars[0];
        assert.equal(st.cars.length, 1);
        assert.equal(car.i, who);
        assert.ok(st.scroll >= prev.scroll && st.scroll - prev.scroll < 0.5);
        assert.ok(Math.abs(car.wz - prev.cars[0].wz) < 0.2);
        assert.ok(Math.abs(car.angle - prev.cars[0].angle) < 0.08);
        if (st.service.off > 0) {
          assert.ok(st.service.lift > 0.03);
          assert.equal(car.travel, change.cars[0].travel);
          assert.equal(car.angle, 0);
        }
        if (st.scroll !== change.scroll) {
          assert.equal(st.service.lift, 0);
          assert.equal(st.service.off, 0);
        }
        prev = st;
      }
      assert.ok(change.service.off > 0.5);
    }
  });

  test(kind + ' rejoins with both cars moving, separated and ordered by the signed net margin', () => {
    for (const [gain, pitAdv, lead] of [
      [1800, 0, 1],
      [800, 0, -1],
      [1800, -600, 0],
      [900, 301, 1],
      [1200, -1, -1],
      [0, -50000, -1],
      [50000, 0, 1],
    ]) {
      const shot = preset(kind, { deficit: 1200, gain, pitAdv });
      let last = [-Infinity, -Infinity];
      for (let k = 770; k <= 1000; k++) {
        const st = pitState(shot, k / 1000);
        const [a, b] = st.cars;
        assert.equal(a.i, 0);
        assert.equal(b.i, 1);
        assert.ok(a.fresh && b.fresh);
        assert.ok(st.cars[second].wz < st.cars[first].wz);
        assert.ok(Math.abs(a.wz - b.wz) > 2.4);
        for (const c of st.cars) {
          assert.ok(c.travel > last[c.i]);
          last[c.i] = c.travel;
        }
        if (k >= 880) {
          assert.equal(Math.sign(a.wx - b.wx), lead);
          assert.equal(a.angle, 0);
          assert.equal(b.angle, 0);
        }
      }
    }
  });
}

test('the overhead hold makes the timing result visible at the nose in either orientation', () => {
  for (const kind of ['under', 'over'])
    for (const [gain, want] of [
      [1201, 1],
      [1200, 0],
      [1199, -1],
    ]) {
      const s = preset(kind, { deficit: 1200, gain });
      for (const tall of [false, true])
        for (const p of [0.88, 0.92, 0.96, 1]) {
          const st = pitState(s, p),
            lens = pitLens(st, tall);
          // A true overhead puts both noses the same distance from the lens.
          // Keep this check dependency-free, like the repository's other tests.
          assert.ok(lens.eye[0] === lens.look[0]);
          assert.equal(lens.eye[2], lens.look[2]);
          assert.ok(lens.eye[1] > lens.look[1]);
          assert.deepEqual(lens.up, tall ? [1, 0, 0] : [0, 0, -1]);
          const halfHeight = (lens.eye[1] - 0.21) * Math.tan((lens.fov * Math.PI) / 360);
          const halfSpan = halfHeight * (tall ? 1 : 16 / 9);
          const [a, b] = st.cars.map((c) => (c.wx + 2.775 * Math.cos(c.angle)) / halfSpan);
          if (want === 0)
            assert.ok(Math.abs(a - b) < 0.00001, kind + ' has no perspective advantage in a tie');
          else assert.ok((a - b) * want > 0.14, kind + ' has a visible lead in the correct direction');
        }
    }
});

test('the opening camera stays on the same side as each car chooses its lane', () => {
  for (const kind of ['over', 'under']) {
    const s = preset(kind);
    let prev = pitLens(pitState(s, 0), false).eye;
    for (let j = 1; j < 140; j++) {
      const here = pitLens(pitState(s, j / 1000), false).eye;
      assert.ok(Math.hypot(...here.map((v, i) => v - prev[i])) < 0.5);
      prev = here;
    }
  }
});

test('the outgoing and replacement wheel follow separate paths and exchange places at the hub', () => {
  const s = preset('under');
  let last;
  for (let i = 0; i <= 100; i++) {
    const st = pitState(s, 0.235 + (0.075 * i) / 100);
    const pair = wheelPositions(st.service);
    assert.ok(Math.hypot(pair[0].x - pair[1].x, pair[0].z - pair[1].z) > 0.8);
    if (i === 0) assert.equal(pair[0].z, 0);
    if (i === 100) assert.equal(pair[1].z, 0);
    if (last)
      for (let k = 0; k < 2; k++) {
        assert.ok(Math.hypot(pair[k].x - last[k].x, pair[k].z - last[k].z) < 0.12);
      }
    last = pair;
  }
});

test('pit cars leave enough space for the service clock and captions', () => {
  const s = preset('under');
  for (const p of [0.15, 0.235, 0.25, 0.309, 0.37, 0.61, 0.683, 0.728, 0.759]) {
    for (const tall of [false, true]) {
      const [, cy, , height] = pitLens(pitState(s, p), tall).frame;
      assert.ok(cy - height / 2 >= 0.186);
      assert.ok(cy + height / 2 <= (tall ? 0.69 : 0.66));
    }
  }
});

test('the light gives a release only once the wheel assembly is back on the ground', () => {
  const s = preset('under');
  for (const [a, b] of [
    [0.14, 0.39],
    [0.58, 0.77],
  ]) {
    let released = false;
    for (let n = 0; n < 500; n++) {
      const st = pitState(s, a + ((b - a) * n) / 500);
      const car = st.cars[0];
      if (st.service.go) {
        assert.ok(car.fresh);
        assert.equal(st.service.lift, 0);
        assert.equal(st.service.off, 0);
        released = true;
      } else {
        assert.ok(!released);
        assert.ok(car.travel <= 0);
      }
    }
    assert.ok(released);
  }
});

test('the front wheels wind on steering smoothly on the way in and out of the box', () => {
  const s = preset('under');
  let prev;
  for (let f = 0; f < s.frames; f++) {
    const st = pitState(s, f / (s.frames - 1));
    if (prev?.service && st.service) {
      const [a, b] = [prev.cars[0], st.cars[0]];
      assert.ok(Math.abs(a.yaw - b.yaw) < 0.16, 'steering snap at frame ' + f);
      assert.ok(Math.abs(a.angle - b.angle) < 0.14, 'direction change at frame ' + f);
    }
    prev = st;
  }
});

test('the carrier supports the wheel in transit and retracts before launch', () => {
  const s = preset('under');
  for (let i = 0; i < 500; i++) {
    const st = pitState(s, 0.14 + (0.25 * i) / 500),
      { off, arm, lift } = st.service;
    if (off > 0 && off < 0.98) assert.ok(arm + off > 1.03);
    if (lift === 0) assert.equal(arm, 0);
  }
});

import { pairedExample, serviceTiming } from './service.mjs';
test('a slower crew holds the car in its box past the fast release, and both clocks run at the same rate', () => {
  const fast = pairedExample(),
    slow = pairedExample(false);
  for (const p of [0.245, 0.26, 0.275, 0.29]) {
    assert.equal(serviceTiming(fast, p).boxNow, serviceTiming(slow, p).boxNow);
  }
  const at = 4.54 / 14;
  assert.equal(serviceTiming(fast, at).boxNow, 2300);
  assert.ok(serviceTiming(slow, at).boxNow < 3300);
  assert.equal(pitState(fast, at).service.go, true);
  assert.equal(pitState(slow, at).service.go, false);
  assert.ok(pitState(fast, at).scroll > 0);
  assert.equal(pitState(slow, at).scroll, 0);
  for (const s of [fast, slow, { ...slow, kind: 'over' }]) {
    for (let i = 0; i <= 600; i++) {
      const p = i / 600,
        st = pitState(s, p);
      if (!st.service) continue;
      const clock = serviceTiming(s, p);
      assert.equal(st.service.go, clock.t === 1);
      assert.equal(st.cars[0].i, clock.car);
      if (clock.t > 0 && clock.t < 1) assert.equal(st.scroll, 0);
    }
  }
});
