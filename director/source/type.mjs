import { clamp, cars } from './events.mjs';
export const sans = '"Helvetica Neue",Arial,"PingFang SC","Microsoft YaHei",sans-serif',
  mono = 'Menlo,"SFMono-Regular",Consolas,monospace';
export function txt(
  g,
  t,
  x,
  y,
  size,
  color,
  weight = 600,
  align = 'left',
  font = sans,
  space = 0,
  max = 0
) {
  g.save();
  g.fillStyle = color;
  g.textBaseline = 'alphabetic';
  g.font = weight + ' ' + size + 'px ' + font;
  g.textAlign = align;
  g.letterSpacing = space + 'px';
  if (max > 0 && g.measureText(t).width > max)
    g.font = weight + ' ' + (size * max) / g.measureText(t).width + 'px ' + font;
  g.fillText(t, x, y);
  g.restore();
}
export function rect(g, x, y, w, h, c) {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}
export function dot(g, x, y, r, c, outline = false, lw = 1) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  if (outline) {
    g.lineWidth = lw;
    g.strokeStyle = c;
    g.stroke();
  } else {
    g.fillStyle = c;
    g.fill();
  }
}
export function stroke(g, coords, c, w = 1, dashes = []) {
  g.save();
  g.strokeStyle = c;
  g.lineWidth = w;
  g.setLineDash(dashes);
  g.beginPath();
  for (let i = 0; i < coords.length; i += 2)
    if (i) g.lineTo(coords[i], coords[i + 1]);
    else g.moveTo(coords[i], coords[i + 1]);
  g.stroke();
  g.restore();
}
export function light(g, x, y, r, c) {
  const a = g.createRadialGradient(x, y, 0, x, y, r);
  a.addColorStop(0, c);
  a.addColorStop(1, c.slice(0, 7) + '00');
  rect(g, x - r, y - r, r * 2, r * 2, a);
}
export function ramp(g, x, y, x1, y1, stops) {
  let a = g.createLinearGradient(x, y, x1, y1);
  for (const [p, c] of stops) a.addColorStop(p, c);
  return a;
}
export function identity(g, x, y, sz, c = '#fff') {
  g.save();
  g.translate(x, y);
  g.transform(1, 0, -0.31, 1, 0, 0);
  for (let i = 0; i < 3; i++) rect(g, sz * i * 0.395, 0, 0.27 * sz, sz * (1 - i * 0.32), c);
  g.restore();
}
export const accent = (s, i, paper = false) => {
  const hex = s.colors?.[i];
  if (hex && /^#[0-9a-f]{6}$/i.test(hex)) {
    const rgb = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
    if (paper || rgb[0] * 0.3 + rgb[1] * 0.6 + rgb[2] * 0.1 < 117)
      return (
        '#' +
        rgb
          .map((v) =>
            Math.round(paper ? v * 0.61 : Math.min(255, v * 1.06 + 46))
              .toString(16)
              .padStart(2, '0')
          )
          .join('')
      );
    return hex;
  }
  return cars[s.skins[i]][paper ? 'dark' : 'color'];
};
export function splitCaption(g, str, max, fs) {
  g.font = '550 ' + fs + 'px ' + sans;
  const bits = str.match(/[A-Za-z\d]+(?:[.,'’]\d+)*[sS]?|[^\s]/gu) || [];
  if (g.measureText(str).width <= max) return [str];
  let lines = [],
    line = '';
  for (let m of str.matchAll(/[A-Za-z0-9]+(?:[.,'’]\d+)*[sS]?|./gu)) {
    let next = m[0];
    if (line && g.measureText(line + next).width > max && !/^[，。！,.!?:：？、；]$/.test(next)) {
      lines.push(line.trim());
      line = '';
    }
    line += next;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}
export function subtitle(g, str, w, h, p, tall) {
  if (!str) return;
  const fs = tall ? 35 : 34,
    max = tall ? w * 0.86 : w * 0.8,
    rows = splitCaption(g, str.replace(/\s*\n\s*/g, ' '), max, fs);
  let i = rows.length > 2 ? Math.floor(Math.min(0.999, p) * Math.ceil(rows.length / 2)) * 2 : 0;
  const text = rows.slice(i, i + 2);
  const y = h - (tall ? 156 : 85) - (text.length - 1) * 45;
  g.save();
  g.font = '550 ' + fs + 'px ' + sans;
  text.forEach((t, j) => {
    const width = Math.min(g.measureText(t).width + 38, max + 36),
      yy = y + j * 46;
    rect(g, (w - width) / 2, yy - 35, width, 48, '#06090ce6');
    txt(g, t, w / 2, yy, fs, '#f8f9fb', 550, 'center', sans, 0.1, max);
  });
  g.restore();
}
export function clockLabel(g, s, W, H, cn, light = false, utc) {
  const col = light ? '#202526' : '#f2f2ef';
  const note = s.archive
    ? (utc ? new Date(utc).toISOString().slice(11, 21) + ' UTC    ' : '') +
      (cn ? 'OpenF1  /  计时重建 · 线路示意' : 'OPENF1  /  TIMING RECONSTRUCTION')
    : s.source === 'scan'
      ? s.imported
        ? cn
          ? '导入计时 · 动画示意'
          : 'IMPORTED  /  ILLUSTRATION'
        : cn
          ? '模拟赛 · 动画示意'
          : 'SIMULATED  /  ILLUSTRATION'
      : s.numberSource === 'illustrative'
        ? cn
          ? '示例参数 · 动画示意'
          : 'EXAMPLE VALUES  /  ILLUSTRATION'
        : s.source === 'script'
          ? cn
            ? '解说配图 · 动画示意'
            : 'SCRIPT  /  ILLUSTRATION'
          : cn
            ? '模拟赛 · 动画示意'
            : 'SIMULATED  /  ILLUSTRATION';
  g.save();
  g.globalAlpha = 0.78;
  const pos = W === 900 ? 90 : 47;
  identity(g, 64, H - pos - 18, 19, col);
  txt(g, 'GAPFRAME', 95, H - pos, 18, col, 750, 'left', sans, 1.7);
  if (s.archive?.venue)
    txt(
      g,
      s.archive.year + '  /  ' + s.archive.venue,
      W === 900 ? 64 : 235,
      H - pos + (W === 900 ? 30 : 0),
      18,
      col,
      620,
      'left',
      sans,
      0.35,
      W === 900 ? 745 : 480
    );
  txt(g, note, W - 58, H - pos, cn ? 19 : 16, col, 550, 'right', cn ? sans : mono, 1.1, W - 335);
  g.restore();
}
