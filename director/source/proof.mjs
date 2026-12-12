import { makePainter } from './paint.mjs';
import { preset } from './events.mjs';
async function launch() {
  const paint = await makePainter();
  window.tool = paint;
  const cv = document.createElement('canvas');
  document.body.replaceChildren(cv);
  const g = cv.getContext('2d');
  window.renderX = (
    k,
    p,
    cam = 'auto',
    style = 'night',
    W = 960,
    H = 540,
    en = false,
    caption = false,
    params = {}
  ) => {
    cv.width = W;
    cv.height = H;
    paint.paint(g, preset(k, { cam, style, ...params }), p, { lang: en ? 'en' : 'zh', caption });
    return paint.world ? '3D' : 'flat: ' + paint.reason;
  };
  window.go = 1;
}
launch().catch((e) => {
  console.error(e);
  window.err = String(e);
});
import { movie, save, still } from './encode.mjs';
import { formatCaptions } from './director.mjs';
window.exportProof = async (settings, opt, file) => {
  const list = settings.map((item) => preset(item.kind, item));
  opt = { lang: 'zh', quick: true, sound: true, ...opt };
  const subject = window.tool;
  let now = performance.now();
  if (file.endsWith('-png')) {
    const frame = await still(subject, list[0], opt.p ?? 0.5, opt);
    save(frame, file + '.png');
    return { bytes: frame.size };
  }
  const video = await movie(subject, list, opt, (r) => {
    window.recording = +r.toFixed(3);
  });
  save(video.blob, file + '.' + video.ext);
  return {
    ext: video.ext,
    size: video.blob.size,
    time: ((performance.now() - now) / 1000).toFixed(1),
    delay: video.delay,
    fallback: video.fallback,
    srt: formatCaptions(list, opt.lang),
  };
};
