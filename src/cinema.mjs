// Sports graphics for a general audience. Car positions illustrate the order of
// two crossings. There is no claim about a racing line or an in-lap trajectory.
import { looks, teamPairs } from './desk.mjs';
import { sec } from './model.mjs';
import { playhead } from './replay.mjs';
import { liveries } from './story.mjs';
import { sans, mono, mark, credit, sourceTag, captionLines } from './brand.mjs';

const carArt = /* CARS */ {};
export const carPreview = (key) => carArt[key + '-side'];
const models = new Map();
const paintCache = new Map();
const setCache = new Map();
const unit = (n) => Math.max(0, Math.min(1, n));
const easeOut = (n) => 1 - Math.pow(1 - unit(n), 4);
const easeInOut = (n) => (1 - Math.cos(Math.PI * unit(n))) / 2;
const modulo = (n, m) => ((n % m) + m) % m;
const displayFace = '"Helvetica Neue",Arial,"PingFang SC","Microsoft YaHei",sans-serif';
function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d');
}
export async function loadCars() {
  await Promise.all(
    Object.entries(carArt).map(async ([angle, url]) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      models.set(angle, image);
    })
  );
}
function livery(v, index, angle) {
  const team = teamPairs[v.view.look.palette]?.[index];
  if (team) return models.get(team + '-' + angle);
  const paint = v.paint[index];
  const k = angle + paint;
  if (paintCache.has(k)) return paintCache.get(k);
  const image = models.get(angle),
    w = image.width,
    h = image.height;
  const ctx = surface(w, h);
  ctx.drawImage(image, 0, 0);
  const frame = ctx.getImageData(0, 0, w, h),
    pixels = frame.data;
  // The original Blender render reserves red for the livery. Neutral highlights
  // and carbon, the visor and the tires retain their original surface response.
  const channels = paint
    .slice(1)
    .match(/../g)
    .map((hex) => parseInt(hex, 16) / 255);
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue;
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2];
    const red = r - Math.max(g, b);
    if (red <= 0) continue;
    const mix = unit(red / 18);
    const gray = 0.5 * (g + b),
      base = gray * (0.56 + 0.44 * (gray / 255));
    for (let j = 0; j < 3; j++) {
      const result = base + (r - base) * channels[j];
      pixels[i + j] += (result - pixels[i + j]) * mix;
    }
  }
  ctx.putImageData(frame, 0, 0);
  if (paintCache.size >= 6) paintCache.delete(paintCache.keys().next().value);
  paintCache.set(k, ctx.canvas);
  return ctx.canvas;
}

function streak(g, x1, y1, x2, y2, color, size = 1) {
  g.strokeStyle = color;
  g.lineWidth = size;
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}
function band(g, x, y, w, h, colors, vertical = false) {
  const ramp = g.createLinearGradient(x, y, vertical ? x : x + w, vertical ? y + h : y);
  colors.forEach(([offset, color]) => ramp.addColorStop(offset, color));
  g.fillStyle = ramp;
  g.fillRect(x, y, w, h);
}
function halo(g, x, y, rx, ry, center, edge, angle = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(rx, ry);
  const ramp = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  ramp.addColorStop(0, center);
  ramp.addColorStop(1, edge);
  g.fillStyle = ramp;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}
function seeded(initial) {
  let n = initial;
  return () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296;
}
function grain(g, w, h, opacity) {
  const r = seeded(789),
    tile = surface(277, 251),
    field = tile.createImageData(277, 251);
  for (let j = 0; j < field.data.length; j += 4) {
    const v = r() * 255;
    field.data[j] = v;
    field.data[j + 1] = v;
    field.data[j + 2] = v;
    field.data[j + 3] = 255;
  }
  tile.putImageData(field, 0, 0);
  g.save();
  g.globalAlpha = opacity;
  g.fillStyle = g.createPattern(tile.canvas, 'repeat');
  g.fillRect(0, 0, w, h);
  g.restore();
}
// A floodlit straight, built once per scene. Slow haze, directional reflections
// and the near road move independently in the live pass.
function floodlights(g, x, y, scale, hue) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  halo(g, 0, 0, 490, 290, hue + '98', hue + '00');
  halo(g, 0, 0, 285, 125, '#d3eaffb0', '#ccf3ff00');
  halo(g, 0, 0, 450, 4, '#f3feffdc', '#d3f5ff00');
  for (let i = -3; i <= 3; i++)
    for (let j = -1; j <= 1; j++) {
      const xx = i * 18,
        yy = j * 12;
      halo(g, xx, yy, 19, 16, '#ffffff', '#ffffff00');
      g.fillStyle = '#fff';
      g.fillRect(xx - 6, yy - 3, 12, 6);
    }
  g.restore();
}
function backdrop(stage, side) {
  const { w, h, p, day, paint, focus } = stage;
  const key = [p, day, side, paint[focus]].join('/');
  if (setCache.has(key)) return setCache.get(key);
  const r = seeded(124),
    g = surface(w, h),
    light = paint[focus],
    horizon = p ? (side ? 1130 : 880) : side ? 660 : 425;
  const slope = side ? -0.036 : 0.145;
  band(
    g,
    0,
    0,
    w,
    h,
    day
      ? [
          [0, '#edf1f6'],
          [0.33, '#d3dee6'],
          [0.61, '#a9b9ca'],
          [1, '#f5f7f8'],
        ]
      : [
          [0, '#050913'],
          [0.23, '#101b31'],
          [0.56, '#1e3452'],
          [1, '#060913'],
        ],
    true
  );
  g.save();
  g.translate(w * 0.5, horizon);
  g.rotate(Math.atan(slope));
  const start = -1.35 * w;
  // A rake of overhead light and an out-of-focus grandstand.
  band(
    g,
    start,
    -455,
    2.7 * w,
    450,
    day
      ? [
          [0, '#ffffff00'],
          [1, '#738295ac'],
        ]
      : [
          [0, '#06091500'],
          [0.44, '#070b15ab'],
          [0.94, '#39526f'],
          [1, '#070b15'],
        ],
    true
  );
  for (let i = 0; i < 6; i++) {
    const y = -60 - i * 49;
    streak(g, start, y, -start, y, day ? '#333e5015' : '#03060c78', 21);
    streak(g, start, y + 9, -start, y + 9, '#d2ecff25', 1.5);
  }
  // Batch the out-of-focus lights before applying a single blur. Filtering
  // hundreds of strokes individually can stall CPU-backed Canvas for seconds.
  const lights = surface(w + 320, 360);
  const originX = lights.canvas.width / 2;
  lights.translate(originX, 344);
  for (let i = 0; i < 690; i++) {
    const x = (r() - 0.5) * 1.9 * w,
      y = -r() * r() * 310 - 22;
    const tint = ['#daedff', '#e0f7ff', '#ffddb3', '#4795fe', light][Math.floor(r() * 5)];
    lights.globalAlpha = (day ? 0.23 : 0.67) * r() * (1 + y / 350);
    streak(lights, x, y, x + 3 + r() * 28, y, tint, 1 + r() * 6);
  }
  g.save();
  g.filter = 'blur(2px)';
  g.drawImage(lights.canvas, -originX, -344);
  g.restore();
  for (let i = 0; i < 24; i++) {
    let y = -32 - r() * 280;
    const start = (r() - 0.65) * w;
    halo(g, start, y, 95 + r() * 400, 1 + r() * 4, light + (day ? '22' : '69'), light + '00');
  }
  band(
    g,
    start,
    -47,
    2.7 * w,
    57,
    [
      [0, '#313c50'],
      [0.1, '#758498'],
      [0.12, '#172030'],
      [0.83, '#151c28'],
      [1, '#50637b'],
    ],
    true
  );
  for (let i = 0; i < 34; i++) {
    let x = (i - 17) * 139;
    g.fillStyle = i % 2 === 0 ? light + '7a' : '#e1ebff65';
    g.fillRect(x, -23, 129, 5);
  }
  band(
    g,
    start,
    0,
    2.7 * w,
    h,
    day
      ? [
          [0, '#62778c'],
          [0.24, '#b4c1c9'],
          [0.48, '#e6e9ed'],
          [1, '#f0f2f6'],
        ]
      : [
          [0, '#142032'],
          [0.12, '#364257'],
          [0.23, '#162032'],
          [0.43, '#0a101d'],
          [1, '#060914'],
        ],
    true
  );
  for (let i = 0; i < 3300; i++) {
    const x = (r() - 0.5) * w * 2,
      y = h * Math.pow(r(), 1.6);
    g.globalAlpha = (0.015 + 0.11 * r()) * (1 - y / h);
    streak(g, x, y, x + 4 + r() * 150, y, r() > 0.5 ? '#07101e' : '#dae3fb', 0.5 + r() * 2.9);
  }
  g.globalAlpha = 1;
  for (const x of [-0.4 * w, 0.12 * w, 0.52 * w]) {
    halo(g, x, 127, 60, 470, '#d6e9ff33', '#d8ecff00', 0.04);
    halo(g, x, -6, 192, 149, light + '33', light + '00');
  }
  g.restore();
  if (!day) {
    floodlights(g, w * (p ? 0.84 : 0.83), horizon - (p ? 250 : 163), p ? 0.84 : 1.06, '#6faaff');
    floodlights(g, w * (p ? 0.16 : 0.41), horizon - (p ? 278 : 302), p ? 0.49 : 0.48, '#70b2ff');
    halo(g, w * 0.78, horizon, w * 0.77, h * 0.45, light + '2a', light + '00');
  } else {
    halo(g, w * 0.8, horizon - 183, w * 0.65, 460, '#fffefac0', '#ffffff00');
  }
  const flat = day ? '#f2f5f7' : '#050811';
  if (p || side)
    band(
      g,
      0,
      0,
      w,
      h,
      [
        [0, flat],
        [0.22, flat + 'd5'],
        [0.44, flat + '00'],
        [0.71, flat + '00'],
        [0.91, flat + 'ee'],
        [1, flat],
      ],
      true
    );
  if (!p && !side) {
    band(g, 0, 0, w, h, [
      [0, flat],
      [0.27, flat + 'f8'],
      [0.49, flat + '44'],
      [0.7, flat + '00'],
    ]);
    band(
      g,
      0,
      0,
      w,
      h,
      [
        [0, flat + 'ca'],
        [0.26, flat + '00'],
        [0.77, flat + '00'],
        [1, flat],
      ],
      true
    );
  }
  grain(g, w, h, day ? 0.032 : 0.029);
  if (setCache.size >= 3) setCache.delete(setCache.keys().next().value);
  setCache.set(key, g.canvas);
  return g.canvas;
}
function carOnRoad(g, stage, index, angle, x, y, width, time) {
  const color = stage.paint[index],
    art = livery(stage, index, angle);
  const side = angle === 'side';
  const height = (width * art.height) / art.width;
  const ground = side ? 0.23 : 0.342,
    slope = side ? 0 : 0.145;
  g.save();
  g.translate(x, y);
  g.scale(width, width);
  halo(g, 0.47, ground + 0.033, 0.6, 0.081, color + '60', color + '00', slope);
  halo(g, 0.49, ground - 0.013, 0.53, 0.075, '#01030aff', '#01040b00', slope);
  halo(g, 0.49, ground - 0.013, 0.446, 0.043, '#010308ff', '#01040b00', slope);
  const wheels = side
    ? [
        [0.153, 0.233],
        [0.762, 0.233],
      ]
    : [
        [0.136, 0.295],
        [0.652, 0.373],
        [0.827, 0.289],
      ];
  for (const [xx, yy] of wheels) {
    halo(g, xx, yy, 0.101, 0.017, '#01030aff', '#01040b00', slope);
    halo(g, xx, yy, 0.06, 0.011, '#000107ff', '#01040b00', slope);
  }
  g.restore();
  g.drawImage(art, x, y, width, height);
  if (side) {
    // Side-view rims roll within the stationary tire shading.
    for (const [xx, yy] of [
      [0.153, 0.172],
      [0.762, 0.174],
    ]) {
      g.save();
      g.translate(x + width * xx, y + width * yy);
      g.beginPath();
      g.arc(0, 0, width * 0.055, 0, 2 * Math.PI);
      g.clip();
      g.rotate(time * 10.5);
      for (let j = 0; j < 4; j++) {
        g.rotate(0.069);
        g.globalAlpha = 1 / (j + 1);
        g.drawImage(art, -width * xx, -width * yy, width, height);
      }
      g.restore();
    }
  }
}

// Draw from a baseline so the Chinese and English versions share a type grid.
function typeLine(g, txt, x, y, size, color, limit, options = {}) {
  const {
    align = 'left',
    weight = 800,
    slant = false,
    family = displayFace,
    tracking = 0,
    stroke = 0,
  } = options;
  g.save();
  g.translate(x, y);
  if (slant) g.transform(1, 0, -0.12, 1, 0, 0);
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  const choose = (n) => {
    g.font = weight + ' ' + n + 'px ' + family;
    g.letterSpacing = tracking * n + 'px';
  };
  choose(size);
  const initial = g.measureText(txt).width;
  if (initial > limit) {
    size *= limit / initial;
    choose(size);
  }
  if (stroke) {
    g.strokeStyle = color;
    g.lineWidth = stroke * size;
    g.strokeText(txt, 0, 0);
  }
  g.fillStyle = color;
  g.fillText(txt, 0, 0);
  const used = g.measureText(txt).width;
  g.restore();
  return used;
}
function raceLabel(g, text, x, y, color, limit, size = 34) {
  g.save();
  g.translate(x, y);
  g.transform(1, 0, -0.22, 1, 0, 0);
  g.fillStyle = color;
  g.fillRect(0, -size * 0.85, 7, size * 0.85);
  g.fillRect(12, -size * 0.85, 4, size * 0.85);
  g.restore();
  typeLine(g, text, x + 35, y, size, color, limit - 35, { weight: 700, tracking: 0.04 });
}
function speedNumber(g, v, beat, x, y, width, size, center = false) {
  const { zh, ink, color } = v;
  const accent = color(beat.focus),
    value = sec(beat.value);
  const prefix = beat.metric,
    suffix = zh ? '秒' : 's';
  const draw = (ox, paint) => {
    const part = (str, n, tint, options = {}) => {
      if (paint) return typeLine(g, str, ox, y, n, tint, 9999, options);
      g.save();
      g.font = (options.weight || 800) + ' ' + n + 'px ' + displayFace;
      g.letterSpacing = (options.tracking || 0) * n + 'px';
      const len = g.measureText(str).width;
      g.restore();
      return len;
    };
    const left = ox;
    if (prefix)
      ox +=
        part(prefix, size * (zh ? 0.395 : 0.34), ink, { weight: 700, tracking: -0.022 }) + size * 0.16;
    ox +=
      part(value, size, accent, { weight: 900, slant: true, tracking: -0.009, stroke: 0.008 }) +
      size * (zh ? 0.17 : 0.07);
    ox += part(suffix, size * (zh ? 0.41 : 0.55), accent, { weight: 800, slant: !zh });
    if (beat.after) {
      ox += size * 0.145;
      ox += part(beat.after, size * 0.335, ink, { weight: 700, tracking: -0.01 });
    }
    return ox - left;
  };
  const span = draw(0, false);
  const scale = Math.min(1, width / span);
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.translate(0, -y);
  draw(center ? -span / 2 : 0, true);
  g.restore();
}
function rays(g, v, time, base, count, power, angle) {
  const r = seeded(3456),
    { w, h, paint, focus, day } = v;
  g.save();
  g.translate(w * 0.5, base);
  g.rotate(angle);
  for (let i = 0; i < count; i++) {
    const y = (r() - 0.28) * h * 0.65;
    const x = modulo(r() * w * 2.2 - time * (400 + power * r()), w * 2.2) - 1.1 * w;
    const width = (0.03 + r() * 0.36) * w;
    const hue = r() > 0.74 ? paint[focus] : day ? '#142644' : '#9acaff';
    g.globalAlpha = (0.03 + r() * 0.3) * (day ? 0.63 : 1);
    halo(g, x, y, width, 0.55 + r() * 2.2, hue, hue + '00');
  }
  g.restore();
}
function stamp(g, v, time, timed = false) {
  const { w, h, p, ink, muted, color, left, view, zh } = v;
  const y = p ? 120 : 80,
    s = p ? 35 : 31;
  const markWidth = mark(g, view, left, y, s, color(0));
  typeLine(g, credit(view), left + markWidth, y, s * 1.06, ink, w * 0.43 - markWidth, {
    weight: 850,
    tracking: 0.045,
  });
  const name = view.race[view.lang];
  typeLine(g, zh ? name : name.toUpperCase(), w - left, y, s * 0.99, ink, w * 0.43, {
    weight: 650,
    align: 'right',
    tracking: 0.095,
  });
  const foot = p ? h - 126 : h - 55;
  const status = sourceTag(view.race, view.lang);
  const note = zh ? '过线顺序示意' : p ? 'NOT TO SCALE' : 'ORDER ONLY · NOT TO SCALE';
  const demo = view.race.mode === 'demo';
  typeLine(g, status + '    /    ' + note, left, foot, p ? 31 : 25, muted, p ? 488 : 900, {
    weight: 560,
    tracking: 0.02,
  });
  if (!demo)
    typeLine(g, view.race.source, w - left, foot, p ? 29 : 25, muted, p ? 401 : 730, {
      weight: 520,
      align: 'right',
    });
  else {
    let x = w - left;
    for (const i of [1, 0]) {
      const code = i ? view.race.b : view.race.a;
      const tone = zh ? (i ? '高音' : '低音') : i ? 'HIGH' : 'LOW';
      const str = (timed ? tone : view.copy.names[i]) + '  ' + code;
      const n = typeLine(g, str, x, foot, p ? 31 : 26, color(i), p ? 181 : 269, {
        weight: 700,
        align: 'right',
      });
      x -= n + (p ? 33 : 48);
    }
  }
  if (time < 15 && view.look.captions) {
    const line = view.copy.cues[Math.min(2, Math.floor(time / 5))],
      width = p ? 914 : 1580;
    const size = p ? 43 : 42;
    g.save();
    g.font = '660 ' + size + 'px ' + sans;
    const rows = captionLines(g, line, width);
    const ww = Math.min(width, Math.max(...rows.map((t) => g.measureText(t).width)));
    const slot = 55,
      bottom = p ? 1705 : 952,
      y = bottom - slot * rows.length - 25;
    g.fillStyle = '#05080ef5';
    g.beginPath();
    g.roundRect((w - ww) / 2 - 25, y, ww + 50, bottom - y, 9);
    g.fill();
    rows.forEach((txt, i) =>
      typeLine(g, txt, w * 0.5, y + 55 + slot * i, size, '#fff', width, {
        weight: 660,
        align: 'center',
      })
    );
    g.restore();
  }
}
function streetTexture(w, h, day) {
  const key = 'street/' + [w, h, day].join('/');
  if (setCache.has(key)) return setCache.get(key);
  const g = surface(w, h),
    r = seeded(31247);
  band(
    g,
    0,
    0,
    w,
    h,
    day
      ? [
          [0, '#9ca8b8'],
          [0.45, '#d2dbe1'],
          [1, '#a3aebd'],
        ]
      : [
          [0, '#0b0e17'],
          [0.27, '#293343'],
          [0.47, '#141d2d'],
          [0.72, '#2f394b'],
          [1, '#0e121c'],
        ],
    true
  );
  for (let i = 0; i < 3800; i++) {
    const y = r() * h,
      x = r() * w;
    g.globalAlpha = r() * 0.078;
    streak(g, x, y, x + 12 + r() * 130, y, r() > 0.4 ? '#fff' : '#080b11', r() * 2.2);
  }
  g.globalAlpha = 1;
  for (let pos of [0.13, 0.38, 0.62, 0.87]) {
    const y = h * pos;
    halo(g, w * 0.54, y, w * 0.7, h * 0.08, '#03061358', '#070c1400');
    for (let i = 0; i < 50; i++) {
      const yy = y + (r() - 0.5) * h * 0.11;
      streak(g, 0, yy, w, yy, '#00061608', r() * 5);
    }
  }
  grain(g, w, h, 0.091);
  if (setCache.size >= 3) setCache.delete(setCache.keys().next().value);
  setCache.set(key, g.canvas);
  return g.canvas;
}
function road(g, v, beat, elapsed) {
  const { p, w, paint, color, ink, day, zh, view } = v;
  const run = p ? 1082 : w,
    cross = p ? 846 : 596;
  const x0 = p ? (w - cross) * 0.5 : 0,
    y0 = p ? 565 : 302;
  const first = beat === view.copy.beats[0];
  const length = first ? 2.3 : 1.22;
  const freeze = 1 - Math.pow(1 - unit(elapsed / length), 2.45);
  const arrive = unit((elapsed - length + 0.16) / 0.65);
  const drift = (first ? 18 : 8) * unit(elapsed / (first ? 5 : 2.5));
  const travel = 1 - freeze,
    finish = (p ? 0.878 : 0.855) * run + drift,
    line = finish + travel * run * 0.54;
  const lane = cross / 2,
    carLength = p ? 606 : 638;
  const margin = beat.value
    ? (p ? 82 : 207) + (p ? 105 : 209) * Math.tanh(Math.abs(beat.value) / 1450)
    : 0;
  const front = finish + carLength * 0.029 - travel * (p ? 42 : 174);
  g.save();
  g.translate(x0, y0);
  if (p) {
    g.translate(0, run);
    g.rotate(-Math.PI / 2);
  }
  g.beginPath();
  g.rect(0, 0, run, cross);
  g.clip();
  g.drawImage(streetTexture(run, cross, day), 0, 0);
  const inkStripe = day ? '#ffffffc9' : '#dbe4fd65';
  for (let i = 0; i < 2; i++) {
    const yc = (i + 0.5) * lane;
    const offset = beat.focus !== -1 && beat.focus !== 1 - i ? margin : 0;
    const nose = front - offset;
    halo(
      g,
      nose - carLength * 0.7,
      yc,
      carLength * 1.3,
      lane * 0.96,
      paint[1 - i] + (day ? '39' : '4d'),
      paint[1 - i] + '00'
    );
  }
  for (let high of [false, true]) {
    const y = high ? cross - 15 : 15;
    streak(g, 0, y, run, y, inkStripe, 4);
    for (let k = -12; k < 24; k++) {
      const xx = k * 121 + modulo(travel * run * 0.54 + drift, 242);
      g.fillStyle = k % 2 ? '#e8edf374' : '#4155758f';
      g.fillRect(xx, high ? cross - 9 : 0, 119, 9);
    }
  }
  for (let i = -4; i < 16; i++) {
    const start = i * 182 + modulo(travel * run * 0.54 + drift, 182);
    streak(g, start, lane, start + 90, lane, inkStripe, 3);
  }
  // A narrow checker stripe marks the same timing line for the two cars.
  const cell = p ? 17 : 15;
  streak(g, line, 0, line, cross, day ? '#354154' : '#f9fbff', 4);
  for (let i = 0; i < Math.ceil(cross / cell); i++) {
    for (let j = 0; j < 3; j++) {
      g.fillStyle = (i + j) % 2 ? '#ecf1ffcd' : '#080d17c9';
      g.fillRect(line + 7 + j * cell, i * cell, cell, cell);
    }
  }
  halo(g, line, lane, 31, cross * 0.97, '#f6fbff55', '#fcfdff00');
  for (const index of [1, 0]) {
    const mid = (1.5 - index) * lane;
    const art = livery(v, index, 'top'),
      ch = (carLength * art.height) / art.width;
    const offset = beat.focus !== -1 && beat.focus !== index ? margin : 0;
    const nose = front - offset;
    const rear = nose - carLength;
    const seed = seeded(index + 47);
    for (let i = 0; i < 37; i++) {
      const x = rear + modulo(seed() * 730 - elapsed * 880, 730) - 390;
      const y = mid + (seed() - 0.5) * ch * 1.09;
      g.globalAlpha = (0.04 + 0.38 * seed()) * (0.13 + 0.87 * travel);
      halo(g, x, y, 45 + seed() * 257, 0.6 + seed() * 2, paint[index], paint[index] + '00');
    }
    g.globalAlpha = 1;
    halo(g, rear + 0.42 * carLength, mid + 13, carLength * 0.65, ch * 0.68, '#00020bff', '#02040b00');
    halo(g, rear + 0.45 * carLength, mid + 10, carLength * 0.55, ch * 0.57, '#01030dff', '#00030b00');
    const smear = travel * 81 + 12;
    halo(g, rear - 47, mid, 267, ch * 0.51, paint[index] + '45', paint[index] + '00');
    for (let n of [-1, 1])
      halo(
        g,
        rear - smear * 0.35,
        mid + n * ch * 0.29,
        smear + 99,
        3,
        paint[index] + 'cc',
        paint[index] + '00'
      );
    g.drawImage(art, rear, mid - ch * 0.5, carLength, ch);
    if (!p) {
      const code = index ? view.race.b : view.race.a;
      const x = 93;
      typeLine(g, view.copy.names[index], x, mid + 6, zh ? 60 : 58, color(index), 268, {
        slant: true,
        stroke: 0.012,
      });
      typeLine(g, code, x + 4, mid + 55, 31, ink, 202, { weight: 700, tracking: 0.14, family: mono });
    }
  }
  if (margin && arrive > 0) {
    const stroke = color(beat.focus);
    const far = line - margin * easeOut(arrive);
    g.save();
    g.globalAlpha = arrive;
    streak(g, far, lane, line, lane, day ? '#eaeefdeb' : '#040814cd', 11);
    streak(g, far, lane, line, lane, stroke, 4);
    for (const pos of [line, far]) {
      streak(g, pos, lane - 12, pos, lane + 12, stroke, 5);
      halo(g, pos, lane, 38, 31, stroke + '87', stroke + '00');
    }
    g.restore();
  }
  g.restore();
  // The two-line burned caption occupies the lane-label area. Codes are
  // still in the credit strip and are repeated here only without captions.
  if (p && !view.look.captions) {
    for (const index of [1, 0]) {
      const code = index ? view.race.b : view.race.a;
      typeLine(
        g,
        view.copy.names[index] + '  ' + code,
        x0 + (1.5 - index) * lane,
        y0 + run - 56,
        40,
        color(index),
        344,
        { weight: 800, align: 'center' }
      );
    }
  }
}

function overhead(g, v, beat, t) {
  const { w, h, p, day, ink, left, color, zh } = v;
  const bg = day ? '#f4f6f8' : '#070b14';
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const tone = color(beat.focus);
  halo(g, w * 0.23, 0, w * 0.92, h * 0.58, tone + '17', tone + '00');
  road(g, v, beat, t);
  const enter = 1 - easeOut(t * 0.98);
  g.save();
  g.translate(0, enter * 16);
  if (p) {
    raceLabel(g, beat.label, left, 213, tone, 777, 42);
    typeLine(g, beat.heading, left, 357, zh ? 113 : 103, ink, w - 2 * left, {
      weight: 900,
      stroke: 0.022,
      slant: true,
      tracking: -0.04,
    });
    speedNumber(g, v, beat, left, 513, 914, 146);
  } else {
    const n = typeLine(g, beat.label, left, 222, 47, tone, 285, { weight: 700, tracking: 0.04 });
    streak(g, left + n + 49, 166, left + n + 35, 235, tone, 5);
    typeLine(g, beat.heading, left + n + 88, 238, zh ? 112 : 94, ink, 985 - n, {
      weight: 900,
      slant: true,
      stroke: 0.019,
      tracking: -0.043,
    });
    speedNumber(g, v, beat, 1468, 241, 717, 148, true);
  }
  g.restore();
}
function paceScene(g, v, beat, t) {
  const { w, p, day, color, left, ink, paint, zh, focus } = v;
  g.drawImage(backdrop(v, true), 0, 0);
  const elapsed = unit(t / 5);
  const lift = 1 - easeOut(t / 1.24);
  const center = p ? 1140 : 625;
  rays(g, v, t, center, 88, 2600, -0.036);
  const neutral = v.view.story.kind === 'near' || !beat.value;
  const width = (p ? 991 : 1494) * (1 - 0.12 * lift + 0.066 * elapsed) * (neutral ? 0.87 : 1);
  const x = (w - width) * 0.5 + elapsed * (p ? 14 : 110) - (p ? 7 : 71) - lift * w * 0.57;
  const y = (p ? 993 : neutral ? 562 : 484) + 1.02 * Math.sin(13 * t) + 0.52 * Math.sin(27 * t);
  const light = paint[focus];
  g.save();
  g.translate(w * 0.5, y);
  g.rotate(-0.036);
  g.translate(-w * 0.5, -y);
  if (neutral)
    carOnRoad(
      g,
      v,
      1 - focus,
      'side',
      x + width * (beat.value === 0 ? 0.239 : 0.098),
      y - width * (p ? 0.204 : 0.083),
      width * 0.76,
      t
    );
  for (let i = 0; i < 9; i++) {
    const yy = y + width * (0.079 + i * 0.018);
    halo(
      g,
      x + width * 0.073,
      yy,
      w * 0.68,
      i === 5 ? 8 : 1.6,
      light + (day ? '66' : 'c6'),
      light + '00'
    );
  }
  carOnRoad(g, v, focus, 'side', x, y, width, t);
  g.restore();
  const slide = 1 - easeOut(t * 1.2);
  g.save();
  g.translate(0, slide * 22);
  if (p) {
    raceLabel(g, beat.label, left, 284, color(beat.focus), 888, 46);
    typeLine(g, beat.heading, left, 486, 135, ink, 909, {
      weight: 900,
      slant: true,
      tracking: -0.041,
      stroke: 0.02,
    });
    speedNumber(g, v, beat, left, 745, 921, 223);
  } else {
    raceLabel(g, beat.label, left, 219, color(beat.focus), 733, 46);
    typeLine(g, beat.heading, left, 393, zh ? 138 : 130, ink, 798, {
      weight: 900,
      slant: true,
      tracking: -0.045,
      stroke: 0.022,
    });
    speedNumber(g, v, beat, 1366, 395, 873, 196, true);
  }
  g.restore();
}
function doubleArrow(g, x, y, size, color) {
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  g.strokeStyle = color;
  g.lineWidth = 0.094;
  g.lineJoin = 'miter';
  g.beginPath();
  g.moveTo(-0.63, 0);
  g.lineTo(0.52, 0);
  g.moveTo(0.055, -0.46);
  g.lineTo(0.52, 0);
  g.lineTo(0.055, 0.46);
  g.stroke();
  g.restore();
}
function poster(g, v, t) {
  const { w, p, zh, ink, color, muted, left, focus, view } = v;
  const { copy } = view;
  const [first, middle, last] = copy.beats;
  const closest = view.story.kind === 'near';
  const front = (closest ? middle : last).focus;
  const lead = front !== -1 ? front : focus;
  const idle = 1 - easeOut(t / 1.12);
  const progress = easeInOut(t / 2.65);
  g.drawImage(backdrop(v, false), 0, 0);
  rays(g, v, t, p ? 924 : 549, 67, 1171, 0.146);
  const wide = p ? 1052 : 1210,
    size = wide * (0.963 + progress * 0.037);
  const x = (p ? 32 : 705) - idle * (p ? 44 : 26) - progress * 11;
  const y = p ? 872 : 389;
  if (front === -1) {
    // Equal readings must not pick a winner, including on the poster.
    const scale = p ? 932 : 1020,
      xx = p ? 69 : 805;
    carOnRoad(g, v, 1, 'side', xx, p ? 610 : 226, scale, t);
    carOnRoad(g, v, 0, 'side', xx, p ? 935 : 545, scale, t);
  } else {
    carOnRoad(
      g,
      v,
      1 - lead,
      'hero',
      p ? 57 + progress * 12 : 854 - progress * 26,
      p ? 639 : 155,
      p ? 690 : 688,
      t
    );
    carOnRoad(g, v, lead, 'hero', x, y, size, t);
  }
  const offset = idle * 29;
  const liveTitle = copy.title !== copy.originalTitle;
  const title = copy.title;
  const rows = (() => {
    if (copy.flip && !liveTitle) {
      if (zh) return title.split('，');
      return title.replace(/\.$/, '').split('. ');
    }
    g.font = '900 ' + (p ? 152 : 127) + 'px ' + displayFace;
    if (!liveTitle && title.includes('，')) return title.split('，');
    if (!liveTitle && zh && title.startsWith(copy.names[focus]))
      return [title.slice(0, 2), title.slice(2)];
    if (!liveTitle && closest)
      return middle.value === 0
        ? zh
          ? ['两车', '计时相同']
          : ['Level', 'at the line']
        : zh
          ? ['两车', '最接近时']
          : ['Closest', 'gap'];
    return captionLines(g, title, p ? 900 : 644);
  })();
  const a = rows[0],
    b = rows[1];
  const col = p ? 895 : 607;
  const yy = p ? 374 : 366;
  const tone = copy.flip ? color(lead) : color(middle.focus);
  const stripeY = p ? 217 : 210;
  const label = closest
    ? middle.label
    : zh
      ? `第 ${first.point.lap} 圈   —   第 ${last.point.lap} 圈`
      : `LAPS  ${first.point.lap}   —   ${last.point.lap}`;
  raceLabel(g, label, left, stripeY, muted, col, p ? 38 : 35);
  const options = {
    weight: 900,
    slant: true,
    tracking: zh ? -0.026 : -0.033,
    stroke: zh ? 0.032 : 0.013,
  };
  const font = p ? 161 : 135;
  typeLine(g, a, left - 5, yy + offset + (b ? 0 : 65), font, ink, col, options);
  if (b) typeLine(g, b, left - 5, yy + (p ? 171 : 148) + offset, font, tone, col, options);
  const rowY = p ? 1422 : 678,
    numY = rowY + (p ? 128 : 109);
  if (closest || front === -1 || first.focus === -1) {
    const beat = closest ? middle : last;
    const line = closest
      ? beat.focus < 0
        ? beat.label
        : zh
          ? copy.names[beat.focus] + '先过线'
          : copy.names[beat.focus] + ' ahead'
      : last.label;
    typeLine(g, line, left, rowY, 43, muted, col, { weight: 650 });
    speedNumber(g, v, beat, left, numY, p ? 854 : 620, p ? 137 : 112);
  } else {
    const start = left,
      dist = p ? 526 : 382;
    const max = p ? 380 : 257;
    const pair = copy.flip ? [1 - lead, lead] : [first.focus, last.focus];
    for (let i = 0; i < 2; i++) {
      const xx = start + dist * i;
      const beat = i ? last : first;
      const caption = copy.flip
        ? i
          ? zh
            ? '反超后领先'
            : 'Now ahead'
          : zh
            ? '原先落后'
            : 'Was behind'
        : zh
          ? beat.label + ' ' + copy.names[beat.focus] + '领先'
          : copy.names[beat.focus] + ' · ' + beat.label;
      typeLine(g, caption, xx, rowY, p ? 43 : 35, muted, max, { weight: 650, tracking: 0.012 });
      const number = sec(beat.value);
      const xx2 = typeLine(g, number, xx - 4, numY, p ? 112 : 87, color(pair[i]), max - (p ? 61 : 51), {
        weight: 900,
        tracking: -0.008,
        slant: true,
        stroke: 0.014,
      });
      typeLine(g, zh ? '秒' : 's', xx + xx2 + (zh ? 11 : 6), numY, p ? 43 : 36, color(pair[i]), 51, {
        weight: 750,
        slant: !zh,
      });
    }
    doubleArrow(g, start + dist - (p ? 87 : 76), numY - (p ? 46 : 34), p ? 65 : 46, ink);
  }
}
function cut(g, v, time) {
  if (time >= 15) return;
  for (const at of [5, 10, v.view.mixClock?.cover ?? 12.5]) {
    const n = (time - at) / 0.36 + 0.5;
    if (n <= 0 || n >= 1) continue;
    const { w, h, color, focus } = v;
    // The band covers the full frame at the edit, including tall screens.
    const extent = w + h * 0.21,
      curtain = extent + 183;
    const position = -145 + n * (extent + curtain + 296);
    g.save();
    g.transform(1, 0, -0.21, 1, position, 0);
    const tint = color(focus);
    g.fillStyle = tint;
    g.fillRect(-12, 0, 92, h);
    g.fillRect(109, 0, 18, h);
    band(g, -curtain, 0, curtain + 2, h, [
      [0, tint],
      [0.06, '#171e2a'],
      [0.26, '#050810'],
      [0.84, '#101a27'],
      [1, tint],
    ]);
    g.fillStyle = '#f7faffdb';
    g.fillRect(-curtain + 11, 0, 7, h);
    g.fillStyle = tint;
    g.fillRect(-curtain * 0.57, 0, 36, h);
    g.fillRect(-curtain * 0.57 + 52, 0, 13, h);
    g.restore();
  }
}
function sceneStyle(view) {
  const { portrait: p, theme, look, copy } = view;
  const day = theme === 'day',
    w = p ? 1080 : 1920,
    h = p ? 1920 : 1080;
  const paint = liveries[look.palette].paint;
  const accents = day
    ? {
        signal: ['#226332', '#164fbe'],
        sunset: ['#a13109', '#006762'],
        orchid: ['#7733a2', '#855900'],
        arctic: ['#00627a', '#b81650'],
      }
    : {
        signal: ['#b8ff32', '#75adff'],
        sunset: ['#ff9054', '#53f4d8'],
        orchid: ['#d198ff', '#ffe150'],
        arctic: ['#4de5ff', '#ff82af'],
      };
  const ink = day ? '#101929' : '#f8faff';
  const v = {
    p,
    w,
    h,
    view,
    day,
    paint,
    zh: view.lang === 'zh',
    left: p ? 76 : 91,
    ink,
    muted: day ? '#3d5064' : '#bdcad9',
    color: (i) => (i === -1 ? ink : (accents[look.palette] || looks[look.palette][theme])[i]),
    focus: copy.focus === -1 ? 0 : copy.focus,
  };
  return v;
}
export function raceFrame(g, view, time = 15) {
  const v = sceneStyle(view),
    { copy } = view;
  g.save();
  g.textBaseline = 'alphabetic';
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  const cover = view.mixClock?.cover ?? 12.5;
  const index = time < 5 ? 0 : time >= 10 && time < cover ? 1 : -1;
  const shot = view.mixClock?.shots[index];
  if (shot?.plan) crossingFrame(g, view, shot.point, shot.plan, time - shot.offset, true);
  else if (time < 5) overhead(g, v, copy.beats[0], time);
  else if (time < 10) paceScene(g, v, copy.beats[1], time - 5);
  else if (time < cover) overhead(g, v, copy.beats[2], time - 10);
  else poster(g, v, Math.min(2.5, ((time - cover) * 2.5) / (15 - cover)));
  cut(g, v, time);
  stamp(g, v, time, !!shot?.plan);
  g.restore();
}

// Single-lap insert. The stripe stays fixed, the car artwork follows the
// sample clock, and the leader remains on screen while the second car arrives.
function timedRoad(g, v, plan, motion, showLabels) {
  const { w, p, view, ink, day, color, paint, zh } = v;
  const run = p ? 1112 : w,
    cross = p ? 950 : 628;
  const front = p ? 0.551 : 0.485;
  const stripe = run * front;
  const mid = cross / 2;
  const noses = motion.nose.map((d) => run * (front + d));
  const carLength = p ? 563 : 641;
  g.save();
  if (p) {
    g.translate((w - cross) / 2, 545 + run);
    g.rotate(-Math.PI / 2);
  } else g.translate(0, 289);
  g.beginPath();
  g.rect(0, 0, run, cross);
  g.clip();
  g.drawImage(streetTexture(run, cross, day), 0, 0);
  const dash = day ? '#ffffffcb' : '#cad6f567';
  for (const edge of [0, cross - 11]) {
    for (let x = 0; x < run; x += 123) {
      g.fillStyle = x % 246 ? '#99abca3a' : '#fff8';
      g.fillRect(x, edge, 123, 11);
    }
    const y = edge ? cross - 20 : 20;
    streak(g, 0, y, run, y, dash, 3);
  }
  for (let x = 0; x < run; x += 158) streak(g, x, mid, x + 84, mid, dash, 3);
  streak(g, stripe, 0, stripe, cross, day ? '#49586d' : '#fff', 4);
  for (let y = 0; y < cross; y += 15)
    for (let k = 0; k < 2; k++) {
      g.fillStyle = (y / 15 + k) % 2 ? '#f6faffed' : '#080b14e8';
      g.fillRect(stripe + 6 + k * 15, y, 15, 15);
    }
  for (const i of [1, 0]) {
    const t = motion.arrival[i],
      hit = t >= -0.5 / plan.fps;
    const art = livery(v, i, 'top');
    const ch = (carLength * art.height) / art.width;
    const y = (1.5 - i) * mid;
    // All four overhead renders have one percent clear space at the nose.
    const nose = noses[i],
      rear = nose - 0.99 * carLength;
    halo(
      g,
      rear + 0.33 * carLength,
      y,
      carLength,
      ch * 0.79,
      paint[i] + (day ? '34' : '62'),
      paint[i] + '00'
    );
    halo(g, rear + 0.47 * carLength, y + 15, 0.628 * carLength, ch * 0.654, '#00020bfe', '#01051800');
    halo(g, rear + 0.5 * carLength, y + 9, 0.56 * carLength, 0.563 * ch, '#00030aff', '#01030800');
    for (const s of [-1, 1]) {
      const yy = y + s * ch * 0.318;
      const spread = 114 + 174 * (1 - unit(t + 0.084));
      halo(g, rear - 0.12 * spread, yy, spread, 4, paint[i] + 'cf', paint[i] + '00');
    }
    g.drawImage(art, rear, y - ch / 2, carLength, ch);
    if (hit) {
      const a = unit(1 - t / 0.4);
      halo(g, stripe, y, 109, mid * 0.58, paint[i] + '4f', paint[i] + '00');
      g.save();
      g.globalAlpha = 0.26 + 0.74 * a;
      streak(g, stripe, y - mid * 0.44, stripe, y + mid * 0.44, color(i), 6);
      halo(g, stripe, y, 106, 106, paint[i] + 'c4', paint[i] + '00');
      if (a > 0) {
        g.globalAlpha = a * 0.89;
        g.strokeStyle = '#fff';
        g.lineWidth = 3 + a * 2;
        g.beginPath();
        g.arc(stripe, y, 9 + mid * 0.435 * easeOut(unit(t / 0.5)), 0, Math.PI * 2);
        g.stroke();
      }
      g.restore();
    }
    if (!p) {
      const code = i ? view.race.b : view.race.a;
      const x = run - 66;
      typeLine(g, view.copy.names[i], x, y + 4, zh ? 55 : 48, color(i), 175, {
        align: 'right',
        stroke: 0.01,
        slant: true,
      });
      typeLine(g, code, x, y + 49, 27, ink, 167, {
        weight: 660,
        align: 'right',
        tracking: 0.12,
        family: mono,
      });
    }
  }
  if (motion.done && plan.leader !== -1) {
    const a = easeOut(unit(Math.min(...motion.arrival) / 0.26));
    const from = Math.min(...noses),
      end = from + Math.abs(noses[1] - noses[0]) * a;
    if (end - from > 6) {
      const c = color(plan.leader);
      streak(g, from, mid, end, mid, day ? '#fffc' : '#030512dc', 12);
      streak(g, from, mid, end, mid, c, 4);
      for (const x of [from, end]) {
        streak(g, x, mid - 12, x, mid + 12, c, 5);
        halo(g, x, mid, 26, 26, c + '66', c + '00');
      }
    }
  }
  g.restore();
  if (p && showLabels) {
    for (const i of [1, 0]) {
      const code = i ? view.race.b : view.race.a;
      typeLine(g, view.copy.names[i] + '   ' + code, 65 + (1.5 - i) * mid, 1715, 39, color(i), 404, {
        weight: 800,
        align: 'center',
      });
    }
  }
}

export function crossingFrame(g, view, point, plan, seconds, inStory = false) {
  const copy = { names: liveries[view.look.palette][view.lang] };
  const v = sceneStyle({ ...view, copy });
  const { zh, day, ink, p, left, w, h, color } = v;
  const motion = playhead(plan, seconds);
  const leader = plan.leader;
  const name = copy.names[leader];
  const lap = zh ? '第 ' + point.lap + ' 圈末' : 'Lap ' + point.lap;
  const say = (a, b) => (zh ? a : b);
  let heading =
    Math.abs(plan.gap) < 50
      ? say('两车过线', 'At the line')
      : say('听两次过线声', 'Listen for two tones');
  if (motion.started) heading = say('正在计时', 'On the clock');
  if (motion.done)
    heading =
      leader === -1 ? say('两车计时相同', 'Level at the line') : say(name + '先过线', name + ' first');
  function timer(x, y, max, size, center = false) {
    if (motion.started) {
      speedNumber(g, v, beat, x, y, max, size, center);
      return;
    }
    // A waiting waveform avoids displaying a fictitious zero-second margin.
    const count = p ? 36 : 27,
      step = p ? 21 : 18;
    const offset = x - (center ? (count * step) / 2 : 0);
    for (let j = 0; j < count; j++) {
      const phase = seconds * 8.2 - j * 0.43;
      const height = 8 + (1 + Math.cos(phase)) * (23 + 12 * Math.sin(j * 0.37));
      g.fillStyle = color(j < count / 2 ? 0 : 1);
      g.fillRect(offset + j * step, y - size * 0.35 - height * 0.5, step * 0.53, height);
    }
  }
  const beat = {
    metric: motion.done ? (zh ? '相差' : 'Gap') : '',
    focus: motion.done ? leader : -1,
    value: motion.value,
  };
  g.save();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.fillStyle = day ? '#f5f7fb' : '#060a13';
  g.fillRect(0, 0, w, h);
  const accent = color(motion.started ? leader : -1);
  halo(g, w * 0.172, 0, w * 0.81, h * 0.57, accent + '14', accent + '00');
  timedRoad(g, v, plan, motion, !inStory || !view.look.captions);
  if (p) {
    raceLabel(g, lap, left, 218, accent, 906, 46);
    typeLine(g, heading, left, 348, 114, ink, w - 2 * left, {
      weight: 900,
      slant: true,
      stroke: 0.021,
      tracking: -0.043,
    });
    timer(left, 496, 917, 146);
  } else {
    const a = typeLine(g, lap, left, 209, 47, accent, 365, { weight: 730, tracking: 0.02 });
    streak(g, left + a + 47, 161, left + a + 32, 224, accent, 5);
    typeLine(g, heading, left + a + 83, 224, 105, ink, 982 - a, {
      weight: 900,
      slant: true,
      stroke: 0.018,
      tracking: -0.043,
    });
    timer(1482, 224, 674, 143, true);
  }
  // The full story adds its own timed captions and credit after the wipe.
  // An isolated replay never carries narration from the longer cut.
  if (!inStory) stamp(g, v, 15, true);
  g.restore();
}
