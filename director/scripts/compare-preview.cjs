// Render two synchronized versions of the fictional early stop for the README.
const { chromium } = require('playwright');
const { spawnSync } = require('node:child_process');
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const { pairedExample, serviceTiming, clockSplit } = await import('../source/service.mjs');
  const { strategic } = await import('../source/events.mjs');
  const { bundle } = await import('../source/bundle.mjs');
  await bundle('proof', false);
  const folder = resolve('tmp/duel');
  mkdirSync(folder, { recursive: true });
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  try {
    const p = await b.newPage();
    await p.goto(pathToFileURL(resolve('tmp/render.html')).href);
    await p.waitForFunction(() => window.go || window.err);
    if (!(await p.evaluate(() => !!window.tool?.world)))
      throw Error('A 3D renderer is needed for this capture.');
    const shots = [pairedExample(true), pairedExample(false)];
    for (let f = 0; f < 88; f++) {
      const time =
        f < 39
          ? 0.178 + (0.18 * f) / 39
          : f < 48
            ? 0.358
            : f < 72
              ? 0.77 + (0.147 * (f - 48)) / 24
              : 0.917;
      const pair = shots.map((s) => ({
        s,
        net: strategic(s).after,
        reading: serviceTiming(s, time),
        lane: clockSplit(s).lane,
      }));
      const frame = await p.evaluate(
        ([pair, time]) => {
          const out = document.createElement('canvas'),
            cv = document.querySelector('canvas');
          cv.width = 1024;
          cv.height = 576;
          out.width = 1028;
          out.height = 354;
          const g = out.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.fillStyle = '#090b10';
          g.fillRect(0, 0, out.width, out.height);
          for (const [i, { s, reading, net, lane }] of pair.entries()) {
            window.tool.paint(cv.getContext('2d'), s, time, { labels: false, lang: 'en' });
            g.save();
            g.translate(i * 516, 0);
            g.drawImage(cv, 0, 42, 512, 288);
            g.fillStyle = '#11151b';
            g.fillRect(0, 0, 512, 48);
            g.fillRect(0, 306, 512, 48);
            const color = net > 0 ? '#79ecc4' : '#ff865d';
            const stripe = i ? '#ff875c' : '#7bf0c4';
            g.fillStyle = stripe;
            g.fillRect(17, 16, 5, 17);
            g.fillStyle = '#faf9f6';
            g.font = 'bold 17px Helvetica Neue, Arial, sans-serif';
            g.fillText(i ? 'B   /   3.30 s service' : 'A   /   2.30 s service', 32, 31);
            g.fillStyle = '#a6b0be';
            g.font = '600 13px Menlo,monospace';
            g.textAlign = 'right';
            g.fillText(i ? '25.300 s in pit lane' : '24.300 s in pit lane', 494, 30);
            g.textAlign = 'left';
            g.font = 'bold 16px Helvetica Neue,Arial,sans-serif';
            const result = time >= 0.88,
              box = time < 0.39;
            g.fillStyle = result ? color : '#eef1f5';
            g.fillText(
              result
                ? net > 0
                  ? 'RED TAKES THE PLACE'
                  : 'SILVER STAYS AHEAD'
                : box
                  ? reading.t === 1
                    ? 'RELEASED'
                    : reading.t > 0
                      ? 'CHANGING TYRES'
                      : 'INTO THE BOX'
                  : 'REJOIN',
              17,
              336
            );
            g.textAlign = 'right';
            g.font = 'bold 23px Menlo,monospace';
            g.fillStyle = result ? color : '#f6f9fc';
            g.fillText(
              result
                ? (net > 0 ? '+' : '−') + (Math.abs(net) / 1000).toFixed(3) + ' s'
                : box
                  ? (reading.boxNow / 1000).toFixed(2) + ' s'
                  : lane === 0
                    ? 'Equal pit times'
                    : '1.00 s slower',
              495,
              338
            );
            if (box) {
              g.fillStyle = '#394048';
              g.fillRect(0, 304, 512, 3);
              g.fillStyle = stripe;
              g.fillRect(0, 304, Math.round((512 * reading.boxNow) / 3300), 3);
            }
            g.restore();
          }
          return out.toDataURL('image/png').split(',')[1];
        },
        [pair, time]
      );
      writeFileSync(resolve(folder, String(f).padStart(3, '0') + '.png'), Buffer.from(frame, 'base64'));
    }
  } finally {
    await b.close();
  }
  const ff = process.env.FFMPEG || 'ffmpeg',
    path = resolve(folder, 'Pit-duel.gif');
  const result = spawnSync(
    ff,
    [
      '-nostdin',
      '-v',
      'error',
      '-y',
      '-framerate',
      '12',
      '-i',
      folder + '/%03d.png',
      '-filter_complex',
      '[0:v]scale=824:-2:flags=lanczos,split[pa][pb];[pa]palettegen=stats_mode=diff[colors];[pb][colors]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
      '-loop',
      '0',
      path,
    ],
    { stdio: 'inherit' }
  );
  if (result.status !== 0) throw Error('Animation capture failed');
  console.log(path, readFileSync(path).length);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
