import { looks, defaultLook } from './desk.mjs';
import { sec } from './model.mjs';

export const themes = {
  night: {
    bg: '#101317',
    shade: '#1c222a',
    ink: '#f6f7f8',
    muted: '#a9b4c1',
    grid: '#323942',
    zero: '#96a0aa',
    a: '#c5fa58',
    b: '#8caeff',
    soft: '#272e37',
  },
  day: {
    bg: '#f8f9f5',
    shade: '#ebf0ed',
    ink: '#161c24',
    muted: '#4b5664',
    grid: '#d8dddf',
    zero: '#859098',
    a: '#25703e',
    b: '#2858bc',
    soft: '#e0e6e4',
  },
};
export const sizeFor = (portrait) => (portrait ? [1080, 1920] : [1920, 1080]);
export function plotBounds(p) {
  const [width] = sizeFor(p);
  return { L: p ? 148 : 215, R: width - (p ? 94 : 113), T: p ? 763 : 480, B: p ? 1324 : 831 };
}
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const sans = '"Helvetica Neue", Arial, "PingFang SC","Microsoft YaHei",sans-serif';
const mono = '"SFMono-Regular", Menlo, Consolas, monospace';
function tickSize(n) {
  const pow = 10 ** Math.floor(Math.log10(n));
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((t) => t >= n / pow) || 10) * pow;
}

// The same attribution, color roles and local mark appear on both exports.
function inkFor(view) {
  const [a, b] = looks[view.look?.palette || defaultLook.palette][view.theme];
  return { ...themes[view.theme], a, b };
}
function sourceTag(race, lang) {
  const cn = lang === 'zh';
  if (race.mode === 'demo') return cn ? '模拟数据' : 'SYNTHETIC';
  if (race.mode === 'estimate') return cn ? '估算 · 待核验' : 'EST. · UNVERIFIED';
  return cn ? '本地导入' : 'IMPORTED';
}
function mark(g, view, x, y, height, color) {
  if (view.logo) {
    const image = view.logo;
    const scale = Math.min((height * 1.48) / image.height, (height * 2.6) / image.width);
    const w = image.width * scale,
      h = image.height * scale;
    g.drawImage(image, x, y - (h + height) / 2, w, h);
    return w + height * 0.47;
  }
  g.save();
  g.translate(x + 0.32 * height, y - height);
  g.transform(1, 0, -0.32, 1, 0, 0);
  g.fillStyle = color;
  g.fillRect(0, 0, height * 0.29, height);
  g.fillRect(height * 0.4, 0, height * 0.29, height * 0.65);
  g.fillRect(height * 0.8, 0, height * 0.29, height * 0.3);
  g.restore();
  return height * 1.92;
}
function credit(view) {
  const channel = view.look?.channel || defaultLook.channel;
  return channel === defaultLook.channel ? channel.toUpperCase() : channel;
}
// Pick a balanced line break without splitting a decimal or an English word.
function captionLines(g, cue, width) {
  if (g.measureText(cue).width <= width) return [cue];
  const tokens = cue.match(/[A-Za-z0-9][A-Za-z0-9.,’'-]*|\s+|./gu) || [];
  let best = [cue],
    score = Infinity;
  for (let i = 1; i < tokens.length; i++) {
    const first = tokens.slice(0, i).join('').trim(),
      second = tokens.slice(i).join('').trim();
    if (!first || !second || /^[，。！？、,.:;!?]/u.test(second)) continue;
    const cost = Math.max(g.measureText(first).width, g.measureText(second).width);
    if (cost < score) {
      score = cost;
      best = [first, second];
    }
  }
  return best;
}

// Frames are deterministic. The display, PNG and MP4 all use this renderer.
// The join between consecutive crossings is a visual guide, not in-lap telemetry.
export function frame(g, view, seconds = 15) {
  const { race, analysis, story, copy, lang, portrait: p } = view;
  const { points, start, end } = analysis,
    c = inkFor(view);
  const [W, H] = sizeFor(p),
    pad = p ? 68 : 92;
  const cn = lang === 'zh',
    tr = (z, e) => (cn ? z : e);
  const setFont = (size, weight, family) => {
    g.font = weight + ' ' + size + 'px ' + family;
  };
  function text(s, x, y, size, color, weight = 500, align = 'left', limit = Infinity, font = sans) {
    setFont(size, weight, font);
    const natural = g.measureText(s).width;
    if (natural > limit) setFont((size * limit) / natural, weight, font);
    g.textAlign = align;
    g.textBaseline = 'alphabetic';
    g.fillStyle = color;
    g.fillText(s, x, y);
    return g.measureText(s).width;
  }
  function line(x, y, xx, yy, color, width = 2, dash = []) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.setLineDash(dash);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(xx, yy);
    g.stroke();
    g.setLineDash([]);
  }
  function dot(x, y, r, col) {
    g.fillStyle = col;
    g.beginPath();
    g.arc(x, y, r, 0, 2 * Math.PI);
    g.fill();
  }
  g.save();
  g.fillStyle = c.bg;
  g.fillRect(0, 0, W, H);
  const bg = g.createRadialGradient(W, 0, 0, W, 0, W * 0.83);
  bg.addColorStop(0, c.shade);
  bg.addColorStop(1, c.bg);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const top = p ? 119 : 86;
  const inset = mark(g, view, pad, top, 35, c.a);
  const headerWidth = p ? 442 : 802;
  text(credit(view), pad + inset, top, 38, c.ink, 800, 'left', headerWidth - inset);
  const event =
    (race.date ? race.date.slice(0, 4) + '   /   ' : '') + (cn ? race.zh : race.en.toUpperCase());
  text(event, W - pad, top, cn ? 33 : 32, c.muted, 600, 'right', W - 2 * pad - headerWidth - 48);
  line(pad, top + 35, W - pad, top + 35, c.grid);
  const spot = story.kind === 'near' ? story.to.gap : story.change;
  const spotColor = spot > 0 ? c.a : spot < 0 ? c.b : c.ink;
  const fresh = seconds < 15;
  const f0 = (story.from.lap - start.lap) / (end.lap - start.lap);
  const f1 = (story.to.lap - start.lap) / (end.lap - start.lap);
  // Pace the reveal around the three five-second voiceover beats.
  const tween = (a, b) => clamp((seconds - a) / (b - a), 0, 1);
  const reveal =
    story.kind === 'span'
      ? tween(0.4, 10.3)
      : story.kind === 'near'
        ? f1 * tween(0.25, 6.4) + (1 - f1) * tween(10.2, 13.1)
        : f0 * tween(0.25, 4.15) + (f1 - f0) * tween(5, 8.8) + (1 - f1) * tween(11.5, 13.9);
  const handoff = (story.to.lap - start.lap) / (end.lap - start.lap);
  const active = clamp((reveal - handoff + 0.05) * 25, 0, 1);
  const pref = tr('圈末差距', 'CROSSING GAP');
  const range = 'L' + start.lap + ' – L' + end.lap;
  const labelY = p ? 238 : 205;
  text(range, pad, labelY, p ? 34 : 33, c.muted, 500, 'left', 240, mono);
  const spacing = 285;
  line(pad + spacing - 31, labelY - 28, pad + spacing - 31, labelY + 2, c.grid, 3);
  text(copy.tag, pad + spacing, labelY, p ? 36 : 34, c.muted, 600);
  text(copy.title, pad, p ? 337 : 315, p ? 67 : 83, c.ink, 700, 'left', p ? W - 2 * pad : 1155);
  const metricY = p ? 525 : 295,
    metricX = p ? pad : W - pad;
  const number = copy.delta;
  if (p) {
    const nw = text(number, metricX, metricY, 158, spotColor, 750, 'left', 596);
    text('s', metricX + nw + 8, metricY - 1, 76, spotColor, 700);
    text(copy.metric, W - pad, metricY - 10, 36, c.muted, 500, 'right', W - pad - metricX - nw - 102);
  } else {
    const sw = text('s', metricX, metricY, 68, spotColor, 650, 'right');
    text(number, metricX - sw - 8, metricY, 143, spotColor, 700, 'right', 452);
    text(copy.metric, metricX, metricY + 52, 33, c.muted, 500, 'right', 485);
  }

  const opposite = points.some((q) => q.gap < 0) && points.some((q) => q.gap > 0);
  const { L, R, T, B } = plotBounds(p);
  const max = Math.max(0, ...points.map((s) => s.gap / 1000));
  const min = Math.min(0, ...points.map((s) => s.gap / 1000));
  const step = tickSize(Math.max((max - min) / 4, 0.001));
  let hi = Math.ceil(max / step) * step,
    lo = Math.floor(min / step) * step;
  if (lo === hi) {
    hi = step;
    lo = -step;
  }
  const X = (lap) => L + ((R - L) * (lap - start.lap)) / (end.lap - start.lap);
  const Y = (gap) => B - ((B - T) * (gap / 1000 - lo)) / (hi - lo);
  const zero = Y(0),
    current = start.lap + reveal * (end.lap - start.lap);
  const tone = (q) => (q.gap > 0 ? c.a : q.gap < 0 ? c.b : c.ink);
  const barY = p ? 665 : 412;
  const legend = (name, color, x) => {
    dot(x + 10, barY - 12, 10, color);
    text(
      name + (cn ? ' 领先' : ' ahead'),
      x + 36,
      barY,
      p ? 34 : 33,
      c.ink,
      600,
      'left',
      p ? 248 : 285
    );
  };
  legend(race.a, c.a, pad);
  legend(race.b, c.b, pad + (p ? 286 : 310));
  text(pref + '  /  s', W - pad, barY, p ? 30 : 33, c.muted, 500, 'right', p ? 320 : 505);
  const divs = Math.round((hi - lo) / step);
  const intfmt = (value) => String(Number(value.toFixed(4)));
  for (let k = 0; k <= divs; k++) {
    const v = lo + k * step,
      yy = Y(v * 1000),
      isZero = Math.abs(v) < 0.00001;
    const axis = isZero ? '0' : (v < 0 ? '−' : '+') + intfmt(Math.abs(v));
    line(L, yy, R, yy, isZero ? c.zero : c.grid, isZero ? 2.8 : 1.6, isZero ? [12, 10] : []);
    text(axis, L - 29, yy + 10, p ? 29 : 31, isZero ? c.ink : c.muted, 500, 'right', L - 41, mono);
  }
  function coords(q) {
    return [X(q.lap), Y(q.gap)];
  }
  for (const [i, q] of points.entries()) {
    const xx = X(q.lap);
    line(xx, T, xx, B, c.grid, 1.5, [4, 11]);
    const focus = q.lap === story.to.lap || q.lap === story.from.lap;
    if (!p || points.length <= 7 || i % 2 === 0 || i === points.length - 1 || focus) {
      text(
        (p && points.length > 7 ? '' : 'L') + q.lap,
        xx,
        B + (p ? 63 : 60),
        p ? 31 : 32,
        focus ? c.ink : c.muted,
        focus ? 800 : 500,
        'center',
        p ? 78 : 136,
        mono
      );
    }
  }

  if (fresh && reveal < 1) {
    g.beginPath();
    g.moveTo(...coords(points[0]));
    for (const q of points.slice(1)) g.lineTo(...coords(q));
    g.strokeStyle = c.muted + '54';
    g.lineWidth = 4;
    g.stroke();
  }
  // Reveal the raw samples only. A path is split by the horizontal zero line.
  g.save();
  g.beginPath();
  g.rect(L - 10, T - 28, (R - L) * reveal + 14, B - T + 60);
  g.clip();
  for (const upper of [true, false]) {
    const color = upper ? c.a : c.b;
    // Include a baseline for single-sign windows.
    if (!opposite && (upper ? max === 0 : min === 0)) continue;
    g.save();
    g.beginPath();
    if (upper) g.rect(L - 20, T - 20, R - L + 40, zero - T + 20);
    else g.rect(L - 20, zero, R - L + 40, B - zero + 20);
    g.clip();
    g.beginPath();
    g.moveTo(...coords(points[0]));
    for (const q of points.slice(1)) g.lineTo(...coords(q));
    g.lineJoin = 'round';
    g.lineWidth = 8;
    g.strokeStyle = color;
    g.stroke();
    g.lineTo(R, zero);
    g.lineTo(L, zero);
    g.closePath();
    const grad = g.createLinearGradient(0, upper ? T : B, 0, zero);
    grad.addColorStop(0, color + '42');
    grad.addColorStop(1, color + '07');
    g.fillStyle = grad;
    g.fill();
    g.restore();
  }
  if (max === 0 && min === 0) line(L, zero, R, zero, c.ink, 6);
  g.restore();
  for (const q of points) {
    if (q.lap > current + 0.00001) continue;
    const [x, y] = coords(q);
    const highlight = q === story.from || q === story.to;
    if (highlight) dot(x, y, 25, tone(q) + '30');
    dot(x, y, highlight ? 15 : 10, c.bg);
    dot(x, y, highlight ? 10 : 6.7, tone(q));
  }
  if (fresh && reveal < 1) {
    const cursor = X(current);
    line(cursor, T - 6, cursor, B + 10, c.ink + '99', 2.5);
  }
  if (fresh) {
    const highlightTime = story.kind === 'near' ? 6.4 : story.kind === 'span' ? 10.3 : 8.8;
    const pulse = clamp((seconds - highlightTime) / 1.3, 0, 1);
    if (pulse > 0 && pulse < 1) {
      const [x, y] = coords(story.to);
      g.save();
      g.globalAlpha = 0.68 * (1 - pulse);
      g.beginPath();
      g.arc(x, y, 15 + 29 * pulse, 0, 2 * Math.PI);
      g.lineWidth = 3;
      g.strokeStyle = tone(story.to);
      g.stroke();
      g.restore();
    }
  }
  if (active > 0) {
    const q = story.to,
      [x, y] = coords(q);
    g.save();
    g.globalAlpha = active;
    dot(x, y, 21, tone(q) + '44');
    dot(x, y, 15, c.bg);
    dot(x, y, 10, tone(q));
    g.restore();
  }
  const yLabel = p ? 1518 : 978;
  const badge = (q, x, align, limit) => {
    const label = 'L' + q.lap + '   ' + copy.label(q.gap);
    text(label, x, yLabel, p ? 41 : 39, tone(q), 650, align, limit);
  };
  if (fresh && view.look?.captions) {
    const width = p ? W - 2 * pad : 1088,
      size = p ? 43 : 42;
    const cue = copy.cues[Math.min(2, Math.floor(seconds / 5))];
    setFont(size, 650, sans);
    const lines = captionLines(g, cue, width);
    lines.forEach((row, i) =>
      text(
        row,
        p ? W / 2 : pad,
        yLabel + (i - (lines.length - 1) / 2) * (p ? 58 : 53),
        size,
        c.ink,
        650,
        p ? 'center' : 'left',
        width
      )
    );
  } else if (story.kind === 'near') {
    badge(story.to, pad, 'left', p ? W - 2 * pad : 1080);
  } else if (p) {
    badge(story.from, pad, 'left', 420);
    text('→', W / 2, yLabel, 46, c.muted, 500, 'center');
    badge(story.to, W - pad, 'right', 420);
  } else {
    badge(story.from, pad, 'left', 452);
    text('→', pad + 494, yLabel, 49, c.muted, 400, 'center');
    badge(story.to, pad + 570, 'left', 530);
  }
  const meta = sourceTag(race, lang);
  if (p) {
    line(pad, 1600, W - pad, 1600, c.grid);
    text(
      tr('按圈末计时差绘制，连线仅表示趋势。', 'Line shows the trend between lap ends.'),
      pad,
      1673,
      34,
      c.muted,
      500,
      'left',
      W - 2 * pad
    );
    text(race.source, pad, 1762, 31, c.muted, 500, 'left', 530);
    text(meta, W - pad, 1762, 32, c.muted, 600, 'right', 372);
  } else {
    text(race.source, W - pad, 939, 29, c.muted, 500, 'right', 575);
    text(meta + '    /    ' + tr('圈末记录', 'LAP END'), W - pad, 994, 30, c.muted, 550, 'right', 575);
  }
  g.restore();
}

// A full-size RGBA slate designed to drop directly on a timeline. Everything
// above the lower graphic stays transparent, including the preview backdrop.
export function lowerThird(g, view) {
  const { portrait: p, lang, race, analysis, copy, story } = view;
  const [W, H] = sizeFor(p),
    c = inkFor(view);
  const margin = p ? 54 : 94,
    y = p ? 1300 : 739,
    height = p ? 354 : 251;
  const x = margin,
    w = W - 2 * margin,
    px = x + (p ? 36 : 44),
    end = x + w - (p ? 36 : 44);
  const accent = story.change === 0 ? c.ink : story.change > 0 ? c.a : c.b;
  const tag = sourceTag(race, lang);
  g.save();
  g.clearRect(0, 0, W, H);
  const bg = g.createLinearGradient(x, y, end, y + height);
  bg.addColorStop(0, c.bg + 'fc');
  bg.addColorStop(1, c.shade + 'fc');
  g.beginPath();
  g.roundRect(x, y, w, height, 22);
  g.fillStyle = bg;
  g.fill();
  g.clip();
  g.fillStyle = accent;
  g.fillRect(x, y, 10, height);
  function label(
    txt,
    left,
    top,
    size,
    limit,
    weight = 600,
    color = c.ink,
    align = 'left',
    family = sans
  ) {
    g.font = weight + ' ' + size + 'px ' + family;
    const line = g.measureText(txt).width;
    if (line > limit) g.font = weight + ' ' + (size * limit) / line + 'px ' + family;
    g.textAlign = align;
    g.textBaseline = 'alphabetic';
    g.fillStyle = color;
    g.fillText(txt, left, top);
    return g.measureText(txt).width;
  }
  const ty = y + (p ? 59 : 53);
  const offset = mark(g, view, px, ty, 26, c.a);
  const cw = label(credit(view), px + offset, ty, 29, p ? 310 - offset : 420 - offset, 760);
  if (!p) label(race[lang], px + offset + cw + 40, ty, 28, 430, 500, c.muted);
  label(tag + '    /    ' + race.source, end, ty, p ? 25 : 26, p ? 550 : 670, 550, c.muted, 'right');
  g.fillStyle = c.grid;
  g.fillRect(px, ty + 24, end - px, 2);
  label(copy.title, px, y + (p ? 149 : 149), p ? 52 : 58, p ? end - px : 960, 720);
  label(
    copy.deck.replaceAll('   ', '  '),
    px,
    y + (p ? 206 : 209),
    p ? 34 : 36,
    p ? end - px : 960,
    550,
    c.muted
  );
  const numY = p ? y + 310 : y + 169,
    numX = p ? px : end;
  const nw = label(
    copy.delta + 's',
    numX,
    numY,
    p ? 79 : 85,
    p ? 370 : 360,
    760,
    accent,
    p ? 'left' : 'right'
  );
  label(
    copy.metric,
    p ? px + nw + 21 : end,
    p ? numY - 4 : y + 211,
    p ? 29 : 30,
    p ? Math.min(279, 644 - nw) : 373,
    540,
    c.muted,
    p ? 'left' : 'right'
  );
  const pts = analysis.points;
  const left = p ? end - 192 : end - 643,
    right = p ? end : end - 424;
  const top = p ? y + 245 : y + 114,
    bottom = p ? y + 308 : y + 195;
  const hi = Math.max(0, ...pts.map((q) => q.gap)),
    lo = Math.min(0, ...pts.map((q) => q.gap));
  const yy = (v) => (hi === lo ? (top + bottom) / 2 : top + ((hi - v) / (hi - lo)) * (bottom - top));
  const xx = (i) => left + ((right - left) * i) / (pts.length - 1);
  g.fillStyle = c.zero;
  g.fillRect(left, yy(0) - 1, right - left, 2);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = 5;
  for (const positive of [true, false]) {
    g.save();
    g.beginPath();
    if (positive) g.rect(left - 5, top - 5, right - left + 10, yy(0) - top + 5);
    else g.rect(left - 5, yy(0), right - left + 10, bottom - yy(0) + 5);
    g.clip();
    g.strokeStyle = hi === lo ? c.ink : positive ? c.a : c.b;
    g.beginPath();
    pts.forEach((q, i) => (i ? g.lineTo(xx(i), yy(q.gap)) : g.moveTo(xx(i), yy(q.gap))));
    g.stroke();
    g.restore();
  }
  const point = story.to;
  g.fillStyle = point.gap > 0 ? c.a : point.gap < 0 ? c.b : c.ink;
  g.beginPath();
  g.arc(xx(point.lap - analysis.start.lap), yy(point.gap), 8, 0, 2 * Math.PI);
  g.fill();
  g.restore();
}
