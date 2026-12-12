// Overlay graphics. The renderer supplies the camera and true crossing clock.
// The portrait composition shares the drawing primitives. No event data is fetched.
function titleStudio(plan, language) {
  const canvas = document.createElement('canvas');
  const [W, H] = plan.size;
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const cn = language === 'zh',
    pick = (a, b) => (cn ? a : b);
  const sans = '"Helvetica Neue",Arial,"PingFang SC","Microsoft YaHei",sans-serif';
  const mono = '"SFMono-Bold","Menlo","Courier New",monospace';
  const clamp = (x) => Math.min(1, Math.max(0, x)),
    ease = (x) => 1 - (1 - clamp(x)) ** 4;
  const surround = (n) => Math.sin(clamp(n) * Math.PI);
  const { story, lanes, stripe: stripeX, frames, fps } = plan;
  const paper = '#f6f8ff',
    soft = '#c9d2e2',
    red = '#ff515b',
    silver = '#58eadb',
    dark = '#030712';
  const paint = { red, silver };
  const sec = (x) => (Math.abs(x) * 0.001).toFixed(3);
  const phase = (q, a, b) => ease((q - a) / (b - a));
  const shift = (x, y, action, alpha = 1) => {
    if (alpha <= 0) return;
    g.save();
    g.translate(x, y);
    g.globalAlpha *= clamp(alpha);
    action();
    g.restore();
  };
  function grad(x0, y0, x1, y1, stops) {
    const brush = g.createLinearGradient(x0, y0, x1, y1);
    for (const [at, value] of stops) brush.addColorStop(at, value);
    return brush;
  }
  const veil = (top, bottom, color) => {
    g.fillStyle = color;
    g.fillRect(0, top, W, bottom - top);
  };
  function line(x, y, X, Y, style, width = 2) {
    g.beginPath();
    g.lineWidth = width;
    g.strokeStyle = style;
    g.moveTo(x, y);
    g.lineTo(X, Y);
    g.stroke();
  }
  const slab = (x, y, w, h, color) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  function fleck(x, y, r, col, amp = 1) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha *= amp;
    const b = g.createRadialGradient(x, y, 0, x, y, r);
    b.addColorStop(0, col + '91');
    b.addColorStop(0.13, col + '55');
    b.addColorStop(0.42, col + '20');
    b.addColorStop(1, col + '00');
    g.fillStyle = b;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.restore();
  }
  function type(value, x, y, size, col = paper, opts = {}) {
    const {
      weight = 800,
      tilt = 0,
      kern = -0.033,
      align = 'left',
      max = 2000,
      edge = 0,
      face = sans,
      shadow = 0,
    } = opts;
    g.save();
    g.translate(x, y);
    if (tilt) g.transform(1, 0, -tilt, 1, 0, 0);
    g.textAlign = align;
    g.textBaseline = 'alphabetic';
    g.fillStyle = col;
    g.strokeStyle = col;
    g.font = weight + ' ' + size + 'px ' + face;
    g.letterSpacing = size * kern + 'px';
    if (shadow) {
      g.shadowColor = '#020615af';
      g.shadowOffsetY = 4;
      g.shadowBlur = shadow;
    }
    const wid = g.measureText(value).width;
    if (edge) {
      g.lineJoin = 'round';
      g.lineWidth = edge * size;
      g.strokeText(value, 0, 0, max);
    }
    g.fillText(value, 0, 0, max);
    g.restore();
    return Math.min(max, wid);
  }
  function unitValue(ms, x, y, size, col, align = 'left', max = 690) {
    // Tabular figures keep the changing timer still as its digits roll.
    const parts = sec(ms).split('');
    const widths = parts.map((c) => size * (c === '.' ? 0.232 : 0.546));
    const unitText = pick('秒', 's');
    const unitSize = size * (cn ? 0.397 : 0.51);
    let nwidth = widths.reduce((a, b) => a + b, 0);
    const w = nwidth + unitSize * (cn ? 1.0 : 0.61) + (cn ? size * 0.107 : size * 0.08);
    const k = Math.min(1, max / w);
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    let p = align === 'right' ? -w : 0;
    for (let i = 0; i < parts.length; i++) {
      const digit = parts[i];
      type(digit, p, y * 0, size, col, {
        tilt: 0.135,
        kern: 0,
        weight: 900,
        edge: 0.013,
      });
      p += widths[i];
    }
    type(unitText, p + (cn ? size * 0.107 : size * 0.08), -size * 0.012, unitSize, col, {
      tilt: 0.105,
      kern: -0.02,
      weight: 850,
    });
    g.restore();
    return w * k;
  }
  function mark(x, y, s) {
    shift(x, y, () => {
      g.transform(1, 0, -0.335, 1, 0.33 * s, 0);
      slab(0, 0, 0.295 * s, s, red);
      slab(0.424 * s, 0, 0.29 * s, 0.65 * s, red);
      slab(0.843 * s, 0, 0.286 * s, 0.308 * s, red);
    });
  }
  function plate(f) {
    // A constant small signature keeps the race and provenance readable
    // after the film is separated from its web player.

    veil(
      920,
      H,
      grad(0, 920, 0, H, [
        [0, '#02051100'],
        [0.67, '#02060ed1'],
        [1, '#02050ee9'],
      ])
    );
    mark(91, 995, 35);
    type('Gapframe', 154, 1026, 41, paper, {
      kern: -0.044,
      weight: 850,
      edge: 0.012,
    });
    type(
      pick(
        '模拟计时   /   车速与车距仅作示意',
        'FICTIONAL TIMING   /   ILLUSTRATIVE SPEED AND SPACING'
      ),
      1827,
      1020,
      cn ? 26 : 23,
      soft,
      { align: 'right', weight: 700, kern: cn ? 0.055 : 0.07, max: 930 }
    );
  }
  function lap(x, y, label, accent = red, extend = 114) {
    shift(x, y, () => {
      g.save();
      g.transform(1, 0, -0.32, 1, 0, 0);
      slab(0, -32, 8, 37, accent);
      slab(15, -32, 4, 37, accent);
      g.restore();
      const w = type(label, 46, 1, cn ? 35 : 33, accent, {
        weight: 730,
        kern: cn ? 0.06 : 0.065,
      });
      if (extend) line(w + 76, -11, w + 76 + extend, -11, accent + '80', 2.2);
    });
  }
  function hook(f) {
    const u = f.n / 84;
    veil(
      0,
      498,
      grad(0, 0, 0, 498, [
        [0, '#00040bee'],
        [0.42, '#050818b9'],
        [1, '#03091300'],
      ])
    );
    const open = phase(u, -0.055, 0.171);
    shift(
      91,
      5 + 21 * (1 - open),
      () => {
        lap(
          4,
          87,
          pick(
            '海湾夜赛  /  第 ' + story.early_lap + ' – ' + story.late_lap + ' 圈',
            'BAY CIRCUIT  /  LAPS ' + story.early_lap + ' – ' + story.late_lap
          ),
          soft,
          0
        );
        if (cn) {
          const w = type('红车', 0, 233, 128, red, {
            weight: 900,
            tilt: 0.154,
            edge: 0.028,
          });
          type('能反超吗？', w + 9, 233, 128, paper, {
            weight: 900,
            tilt: 0.154,
            edge: 0.028,
          });
        } else {
          const w = type('Can ', 0, 233, 135, paper, {
            weight: 900,
            tilt: 0.15,
            edge: 0.015,
            kern: -0.052,
          });
          const m = type('Red', w, 233, 135, red, {
            weight: 900,
            tilt: 0.15,
            edge: 0.015,
            kern: -0.052,
          });
          type(' get ahead?', w + m + 4, 233, 135, paper, {
            weight: 900,
            tilt: 0.15,
            edge: 0.015,
            kern: -0.052,
          });
        }
      },
      0.29 + 0.71 * open
    );
  }
  function pulses(f) {
    const last = Math.max(...Object.values(f.hit));
    for (const role of ['silver', 'red']) {
      const passed = f.n >= f.hit[role],
        delta = (f.n - f.hit[role]) / fps;
      const y = lanes[role],
        x = stripeX,
        color = paint[role];

      // A short pulse on the stripe, never an invented path between laps.
      if (passed) {
        const a = clamp(1 - delta / 0.38);
        const radius = 14 + 132 * ease(delta / 0.585);
        let lo = y - 132,
          hi = y + 132;
        const glow = grad(x, lo, x, hi, [
          [0, color + '00'],
          [0.19, color],
          [0.81, color],
          [1, color + '00'],
        ]);
        shift(
          0,
          0,
          () => {
            line(x, lo, x, hi, glow, 6 + 2 * a);
            fleck(x, y, 140 + 45 * a, color, 0.31 + 0.65 * a);
            if (a > 0) {
              g.beginPath();
              g.strokeStyle = paper;
              g.lineWidth = 3 + 2 * a;
              g.arc(x, y, radius, 0, Math.PI * 2);
              g.globalAlpha = a * 0.87;
              g.stroke();
            }
          },
          0.98
        );
        const x2 = f.nose[role];
        let fade = 0.26 + 0.74 * a;
        fleck(x2, y, 68, color, fade);
        if (delta < 0.32) {
          const w = 204 + 255 * ease(delta * 3.9);
          shift(
            x,
            y,
            () => {
              line(
                -w,
                0,
                w,
                0,
                grad(-w, 0, w, 0, [
                  [0, color + '00'],
                  [0.41, color],
                  [0.5, 'white'],
                  [0.59, color],
                  [1, color + '00'],
                ]),
                2 + 3 * a
              );
            },
            a * 0.91
          );
        }
      }
      const m = pick(role === 'red' ? '红车' : '银车', role === 'red' ? 'Red' : 'Silver');
      const tagX = 1823;
      shift(
        tagX,
        y + 16,
        () => {
          type(m, 0, 0, cn ? 45 : 46, passed ? color : paper, {
            align: 'right',
            tilt: 0.107,
            max: 157,
            edge: 0.013,
            shadow: 8,
          });
          slab(29, -39, 6, 48, passed ? color : '#eff5fa8c');
        },
        passed ? 1 : 0.69
      );
    }
    if (f.both) {
      const who = f.winner,
        base = f.nose[who],
        next = who === 'silver' ? 'red' : 'silver';
      const begin = f.nose[next],
        end = begin + (base - begin) * phase(f.n, last, last + 16);
      const y = (lanes.red + lanes.silver) * 0.5,
        col = paint[who];
      const a = phase(f.n, last + 1, last + 12);
      shift(
        0,
        0,
        () => {
          line(begin, y, end, y, '#020712d6', 10);
          line(begin, y, end, y, col, 4.3);
          for (const px of [begin, end]) {
            line(px, y - 13, px, y + 13, col, 5);
            fleck(px, y, 37, col, 0.8);
          }
        },
        a
      );
    }
  }
  function timing(f) {
    const late = f.shot === 'late',
      accent = late ? red : silver;
    const last = Math.max(...Object.values(f.hit));
    const heading = late ? pick('红车领先', 'Red ahead') : pick('红车落后', 'Red behind');
    const live = pick(
      late ? '再听一次' : '听两次过线声',
      late ? 'Listen again' : 'Listen for two tones'
    );
    const title = f.both ? heading : f.started ? pick('正在计时', 'On the clock') : live;
    const offset = f.started ? f.n - Math.min(...Object.values(f.hit)) : f.n - (late ? 420 : 84);
    const amount = 1 - ease(offset / 13);
    veil(
      0,
      288,
      grad(0, 0, 0, 288, [
        [0, '#040914fd'],
        [0.63, '#060d19f5'],
        [1, '#04081300'],
      ])
    );
    veil(
      0,
      214,
      grad(0, 0, 0, 214, [
        [0, accent + '18'],
        [1, accent + '00'],
      ])
    );
    lap(99, 77, pick('第 ' + f.lap + ' 圈末', 'END OF LAP ' + f.lap), f.started ? accent : soft, 82);
    const max = f.started ? 1140 : 1200;
    type(title, 91, 190 + amount * 10, cn ? 100 : 102, paper, {
      edge: 0.024,
      tilt: 0.127,
      weight: 900,
      kern: -0.043,
      max,
    });
    if (!f.started) {
      const eg = late ? 420 : 84;
      const t = (f.n - eg) / 48;
      for (let i = 0; i < 23; i++) {
        const x = 1450 + 16 * i,
          h =
            6 +
            63 *
              (0.07 +
                0.91 *
                  Math.pow(
                    (0.5 + 0.5 * Math.sin(0.44 * i - 0.53)) *
                      (0.5 + 0.5 * Math.cos(0.23 * i - 8.1 * t)),
                    0.82
                  ));
        slab(x, 125 - h, 7, 2 * h, accent + (i % 5 ? 'cd' : 'ff'));
      }
    } else {
      unitValue(f.clock, 1826, 183, 166, f.both ? accent : paper, 'right');
      const flash = surround((f.n - last) / 12);
      if (flash) fleck(1657, 125, 275, accent, 0.28 * flash);
    }
    pulses(f);
  }
  function chase(f) {
    const u = (f.n - 240) / 180;
    veil(
      0,
      516,
      grad(0, 0, 0, 516, [
        [0, '#020611fc'],
        [0.45, '#040817cd'],
        [1, '#02091300'],
      ])
    );
    lap(
      98,
      104,
      pick('第 ' + story.late_lap + ' 圈  /  单圈用时', 'LAP ' + story.late_lap + '  /  TIME GAINED'),
      red
    );
    const slide = 1 - phase(u, 0, 0.185);
    const pop = phase(u, 0.046, 0.167);
    const lineA = pick('红车比银车快', 'Red gains');
    type(lineA, 90 - 42 * slide, 254, cn ? 117 : 106, paper, {
      edge: 0.02,
      tilt: 0.139,
      weight: 850,
      max: 1104,
      kern: -0.046,
      shadow: 15,
    });
    shift(
      0,
      23 * (1 - pop),
      () => {
        unitValue(story.gain, 1820, 252, 186, red, 'right');
      },
      pop
    );
    const w = clamp((u - 0.043) / 0.183);
    if (w < 1 && w > 0) fleck(1726 - 365 * w, 180, 195, red, surround(w) * 0.57);
  }
  function finish(f) {
    const u = (f.n - 600) / 120;
    veil(
      0,
      H,
      grad(0, 0, 1136, 0, [
        [0, '#030712fa'],
        [0.4, '#050914da'],
        [0.692, '#060913ad'],
        [1, '#050a1200'],
      ])
    );
    const intro = 1 - phase(u, -0.016, 0.195);
    shift(
      95 - 36 * intro,
      0,
      () => {
        lap(
          4,
          238,
          pick(
            '海湾夜赛  /  第 ' + story.early_lap + ' – ' + story.late_lap + ' 圈',
            'BAY CIRCUIT  /  LAPS ' + story.early_lap + ' – ' + story.late_lap
          ),
          soft,
          0
        );
        type(pick('只用一圈', 'One lap.'), -8, 410, cn ? 142 : 141, paper, {
          tilt: 0.155,
          edge: 0.025,
          weight: 900,
          kern: -0.047,
          max: 633,
        });
        type(pick('红车反超', 'Red ahead.'), -8, 564, cn ? 142 : 141, red, {
          tilt: 0.155,
          edge: 0.025,
          weight: 900,
          kern: -0.047,
          max: 688,
        });
        const a = phase(u, 0.035, 0.216);
        shift(
          0,
          30 * (1 - a),
          () => {
            type(pick('原先落后', 'BEHIND'), 3, 706, cn ? 36 : 30, soft, {
              kern: cn ? 0.062 : 0.086,
            });
            type(pick('反超后领先', 'AHEAD'), 425, 706, cn ? 36 : 30, soft, {
              kern: cn ? 0.062 : 0.086,
            });
            unitValue(story.early, 0, 806, 95, silver);
            unitValue(story.late, 420, 806, 95, red);
            const x = 320;
            line(x, 772, x + 61, 772, paper, 4.8);
            line(x + 40, 751, x + 62, 773, paper, 5);
            line(x + 40, 793, x + 62, 771, paper, 5);
          },
          a
        );
      },
      1 - 0.3 * intro
    );
  }
  if (H > W)
    return phoneTitles({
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
    });
  const vignette = g.createRadialGradient(1000, 585, 445, 963, 541, 1185);
  vignette.addColorStop(0, '#01040a00');
  vignette.addColorStop(0.63, '#01041013');
  vignette.addColorStop(1, '#01040dd7');
  return function draw(frame) {
    const f = frames[frame];
    g.clearRect(0, 0, W, H);
    veil(0, H, vignette);
    if (f.shot === 'intro') hook(f);
    else if (f.shot === 'chase') chase(f);
    else if (f.shot === 'cover') finish(f);
    else timing(f);
    plate(f);
    // One narrow slanted wipe between cameras. Leave the timing frames clean.
    for (const t of [84, 240, 420, 600]) {
      const k = (frame - t + 4) / 7;
      if (k > 0 && k < 1) {
        const x = k * 2640 - 375,
          a = t === 84 ? silver : red;
        shift(x, 0, () => {
          g.transform(1, 0, -0.285, 1, 0, 0);
          slab(-57, 0, 60, H, a);
          slab(-228, 0, 160, H, '#020711d1');
          slab(19, 0, 8, H, '#ffffffde');
        });
      }
    }
    return canvas.toDataURL('image/png').split(',')[1];
  };
}
