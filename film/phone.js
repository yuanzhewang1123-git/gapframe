// A second storyboard for the 9:16 camera. Keep text and numbers clear
// of the two noses, with generous space for a phone's own playback UI.
function phoneTitles({
  plan,
  canvas,
  g,
  W,
  H,
  cn,
  pick,
  paper,
  soft,
  red,
  silver,
  paint,
  clamp,
  ease,
  surround,
  phase,
  shift,
  grad,
  veil,
  line,
  slab,
  fleck,
  type,
  unitValue,
  mark,
  lap,
}) {
  const { story, frames, fps, stripe, lanes } = plan;
  const wide = { weight: 900, tilt: 0.13, edge: cn ? 0.022 : 0.013, kern: -0.045, max: 889 };
  const name = (role) => (role === 'red' ? pick('红车', 'Red') : pick('银车', 'Silver'));
  const circuit = pick(
    '海湾夜赛   /   第 ' + story.early_lap + ' – ' + story.late_lap + ' 圈',
    'BAY CIRCUIT   /   LAPS ' + story.early_lap + ' – ' + story.late_lap
  );
  const darken = (y, accent) => {
    veil(
      0,
      y,
      grad(0, 0, 0, y, [
        [0, '#030612fc'],
        [0.36, '#040b18ea'],
        [0.72, '#060a15a0'],
        [1, '#02071400'],
      ])
    );
    veil(
      0,
      333,
      grad(0, 0, 0, 333, [
        [0, accent + '23'],
        [1, accent + '00'],
      ])
    );
  };
  const signature = () => {
    veil(
      1580,
      H,
      grad(0, 1580, 0, H, [
        [0, '#03081300'],
        [0.52, '#020613de'],
        [1, '#020612fa'],
      ])
    );
    mark(83, 1712, 35);
    type('Gapframe', 145, 1744, 42, paper, { weight: 900, kern: -0.043 });
    type(
      pick('模拟计时   /   车速与车距仅作示意', 'FICTIONAL TIMING  /  ILLUSTRATIVE SPACING'),
      974,
      1738,
      cn ? 28 : 24,
      soft,
      { align: 'right', kern: cn ? 0.046 : 0.055, max: 596, weight: 750 }
    );
  };
  function meter(x, y, role, t, scale = 1) {
    shift(x, y, () => {
      g.scale(scale, scale);
      for (let i = 0; i < 14; i++) {
        const h =
          3 +
          25 * (0.5 + 0.5 * Math.sin(i * 0.91 - 6 * t)) * (0.6 + 0.38 * Math.sin(i * 0.77 + 4.3 * t));
        slab(i * 9, -h, 5, 2 * h, paint[role]);
      }
    });
  }
  function question(f) {
    const p = phase(f.n, -4, 17);
    darken(769, red);
    shift(
      84,
      33 * (1 - p),
      () => {
        lap(2, 205, circuit, soft, 0);
        type(pick('红车', 'Can Red'), -4, 392, cn ? 155 : 156, red, wide);
        type(pick('能反超吗？', 'get ahead?'), -4, 566, cn ? 155 : 166, paper, wide);
      },
      0.45 + 0.55 * p
    );
    veil(
      1250,
      H,
      grad(0, 1250, 0, H, [
        [0, '#04071100'],
        [0.55, '#030812e6'],
        [1, '#030812f7'],
      ])
    );
    shift(
      0,
      12 * (1 - p),
      () => {
        for (const [role, x, text] of [
          ['red', 86, pick('红车 · 低音', 'Red · Low tone')],
          ['silver', 546, pick('银车 · 高音', 'Silver · High tone')],
        ]) {
          meter(x, 1519, role, f.time + (x > 100 ? 0.17 : 0), 0.89);
          type(text, x + 136, 1534, cn ? 44 : 39, paint[role], {
            weight: 800,
            kern: cn ? 0.01 : -0.019,
            max: 307,
          });
        }
      },
      p
    );
  }
  function circle(x, y, r, col, width = 0) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    if (width) {
      g.lineWidth = width;
      g.strokeStyle = col;
      g.stroke();
    } else {
      g.fillStyle = col;
      g.fill();
    }
  }
  function indicator(f, role) {
    const left = role === 'silver',
      anchor = left ? 113 : 966,
      dir = left ? 1 : -1;
    const x = lanes[role],
      t = (f.n - f.hit[role]) / fps,
      lit = t >= 0,
      col = paint[role];
    const k = ease(t / 0.34),
      burst = surround(t / 0.34);
    const y = Math.max(0, Math.min(H, f.nose[role]));
    const offset = anchor + dir * 115;
    if (lit) {
      const a = 0.62 + 0.38 * burst;
      shift(
        0,
        0,
        () => {
          line(offset, stripe, offset, y, col + 'c8', 3);
          line(offset, y, x - dir * 108, y, col + 'c8', 3);
          circle(offset, y, 6, col);
        },
        a
      );
      if (t < 0.39) {
        fleck(x, stripe, 161, col, 0.93 * burst);
        shift(0, 0, () => circle(x, stripe, 25 + k * 136, col, 4), 1 - k);
        line(x - 98, stripe, x + 98, stripe, col + 'af', 3);
      }
    }
    const sign = lit ? col : soft;
    shift(0, stripe, () => {
      line(anchor + dir * 22, 0, offset, 0, sign + 'b0', 2.5);
      circle(anchor, 0, lit ? 13 : 10, sign);
      if (lit) circle(anchor, 0, 21 + burst * 4, col + 'bf', 2.5);
      type(name(role), anchor, -46, cn ? 44 : 42, sign, {
        align: 'center',
        weight: 800,
        max: 155,
        shadow: 14,
      });
      if (lit) {
        const rank = role === f.winner ? pick('先过线', 'First') : pick('后过线', 'Second');
        type(rank, anchor, 71, cn ? 34 : 33, sign, {
          align: 'center',
          weight: 750,
          max: 145,
          shadow: 12,
        });
      }
    });
  }
  function readout(f) {
    const late = f.shot === 'late',
      accent = late ? red : silver;
    const first = Math.min(...Object.values(f.hit)),
      last = Math.max(...Object.values(f.hit));
    const label = f.both
      ? late
        ? pick('红车领先', 'Red ahead')
        : pick('红车落后', 'Red behind')
      : f.started
        ? pick('正在计时', 'On the clock')
        : late
          ? pick('再听一次', 'Listen again')
          : pick('听两次过线声', 'Listen for two tones');
    darken(536, accent);
    lap(88, 135, pick('第 ' + f.lap + ' 圈末', 'END OF LAP ' + f.lap), f.started ? accent : soft, 101);
    type(label, 80, 253, cn ? 100 : 99, paper, wide);
    if (f.started) {
      unitValue(f.clock, 80, 413, 174, f.both ? accent : paper);
      const flash = surround((f.n - last) / 12);
      if (flash) fleck(332, 346, 242, accent, 0.4 * flash);
    } else {
      meter(91, 355, late ? 'red' : 'silver', (f.n - first) / fps, 1.45);
      type(pick('每辆车过线时响一声', 'One tone per car'), 315, 370, cn ? 44 : 47, soft, {
        weight: 745,
        kern: cn ? 0.022 : -0.015,
        max: 623,
      });
    }
    for (const role of ['silver', 'red']) indicator(f, role);
  }
  function follow(f) {
    const q = (f.n - 240) / 180,
      k = phase(q, 0.025, 0.16);
    darken(838, red);
    lap(
      86,
      182,
      pick('第 ' + story.late_lap + ' 圈  /  单圈用时', 'LAP ' + story.late_lap + '  /  TIME GAINED'),
      red
    );
    type(
      pick('红车比银车快', 'Red gains'),
      77 - 44 * (1 - phase(q, 0, 0.14)),
      358,
      cn ? 122 : 146,
      paper,
      wide
    );
    shift(0, 37 * (1 - k), () => unitValue(story.gain, 77, 579, 235, red), k);
    const wave = clamp((q - 0.037) / 0.215);
    if (wave > 0 && wave < 1) fleck(128 + 532 * wave, 526, 190, red, 0.48 * surround(wave));
  }
  function cover(f) {
    const q = (f.n - 600) / 120,
      k = phase(q, -0.01, 0.16),
      a = phase(q, 0.042, 0.202);
    darken(678, red);
    shift(
      -40 * (1 - k),
      0,
      () => {
        lap(86, 154, circuit, soft, 0);
        type(pick('只用一圈', 'One lap.'), 76, 335, cn ? 153 : 151, paper, wide);
        type(pick('红车反超', 'Red ahead.'), 76, 507, cn ? 153 : 151, red, wide);
      },
      0.61 + 0.39 * k
    );
    veil(
      1250,
      H,
      grad(0, 1250, 0, 1730, [
        [0, '#03091600'],
        [0.44, '#040715d1'],
        [0.86, '#040814f6'],
        [1, '#020712ff'],
      ])
    );
    shift(
      0,
      28 * (1 - a),
      () => {
        type(pick('原先落后', 'BEHIND'), 85, 1497, cn ? 41 : 35, soft, { kern: 0.078, weight: 760 });
        type(pick('反超后领先', 'AHEAD'), 602, 1497, cn ? 41 : 35, soft, { kern: 0.078, weight: 760 });
        unitValue(story.early, 80, 1621, 124, silver);
        unitValue(story.late, 596, 1621, 124, red);
        line(470, 1576, 542, 1576, paper, 5);
        line(516, 1551, 544, 1578, paper, 5);
        line(516, 1601, 544, 1574, paper, 5);
      },
      a
    );
  }
  const vignette = g.createRadialGradient(539, 970, 363, 540, 960, 1183);
  vignette.addColorStop(0, '#01040a00');
  vignette.addColorStop(0.64, '#0104132e');
  vignette.addColorStop(1, '#01040ddb');
  return (i) => {
    const f = frames[i];
    g.clearRect(0, 0, W, H);
    veil(0, H, vignette);
    if (f.shot === 'intro') question(f);
    else if (f.shot === 'chase') follow(f);
    else if (f.shot === 'cover') cover(f);
    else readout(f);
    signature();
    for (const cut of [84, 240, 420, 600]) {
      const k = (i - cut + 4) / 7;
      if (k <= 0 || k >= 1) continue;
      shift(k * 1860 - 230, 0, () => {
        g.transform(1, 0, -0.2, 1, 0, 0);
        slab(-62, 0, 63, H, cut === 84 ? silver : red);
        slab(-234, 0, 142, H, '#020711d1');
        slab(18, 0, 8, H, '#ffffffde');
      });
    }
    return canvas.toDataURL('image/png').split(',')[1];
  };
}
