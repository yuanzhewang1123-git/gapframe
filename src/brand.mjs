import { defaultLook } from './desk.mjs';
export const sans = '"Helvetica Neue", Arial, "PingFang SC","Microsoft YaHei",sans-serif';
export const mono = '"SFMono-Regular", Menlo, Consolas, monospace';
export function sourceTag(race, lang) {
  const cn = lang === 'zh';
  if (race.mode === 'demo') return cn ? '模拟数据' : 'SYNTHETIC';
  if (race.mode === 'estimate') return cn ? '估算 · 待核验' : 'EST. · UNVERIFIED';
  return cn ? '本地导入' : 'IMPORTED';
}
export function mark(g, view, x, y, height, color) {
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
export function credit(view) {
  const channel = view.look?.channel || defaultLook.channel;
  return channel === defaultLook.channel ? channel.toUpperCase() : channel;
}
// Pick a balanced line break without splitting a decimal or an English word.
export function captionLines(g, cue, width) {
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
