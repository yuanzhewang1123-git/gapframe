// Capture the responsive showcase in a local browser, one actual frame at a time.
// No external footage or mock interface is substituted for the running demo.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events'),
  { resolve } = require('node:path'),
  { pathToFileURL } = require('node:url');
const fs = require('node:fs');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  let encoder;
  try {
    const tab = await browser.newPage({
      viewport: { width: 1490, height: 924 },
      reducedMotion: 'reduce',
      deviceScaleFactor: 1,
    });
    const gallery = pathToFileURL(resolve('output/index.html')).href;
    await tab.goto(gallery);
    await tab.waitForFunction(() => document.querySelector('video')?.readyState >= 2);
    await tab.evaluate(() => document.fonts.ready);
    const box = await tab.locator('.show').boundingBox(),
      head = await tab.locator('.head').boundingBox();
    const region = {
      x: Math.floor(box.x) - 24,
      y: Math.floor(head.y) + 5,
      width: Math.ceil((box.width + 49) / 2) * 2,
      height: Math.ceil((box.y + box.height - head.y + 16) / 2) * 2,
    };
    fs.mkdirSync('tmp/movie', { recursive: true });
    const ff = process.env.FFMPEG || 'ffmpeg',
      frames = 408;
    const out = 'tmp/movie/proof.mp4';
    encoder = spawn(
      ff,
      [
        '-v',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        '24',
        '-vcodec',
        'mjpeg',
        '-i',
        'pipe:0',
        '-i',
        'output/films/Last-Lap-17s.mp4',
        '-map',
        '0:v',
        '-map',
        '1:a',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'fast',
        '-crf',
        '16',
        '-c:a',
        'copy',
        '-movflags',
        '+faststart',
        out,
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] }
    );
    for (let i = 0; i < frames; i++) {
      await tab.evaluate(async (frame) => {
        const v = document.querySelector('video');
        const t = (frame + 0.1) / 24;
        if (v.currentTime !== t)
          await new Promise((done, err) => {
            v.onseeked = done;
            v.currentTime = t;
          });
        v.dispatchEvent(new Event('timeupdate'));
      }, i);
      const picture = await tab.screenshot({
        type: 'jpeg',
        quality: 96,
        clip: region,
        animations: 'disabled',
      });
      if ([20, 202, 329].includes(i)) fs.writeFileSync('tmp/movie/page' + i + '.jpg', picture);
      if (!encoder.stdin.write(picture)) await once(encoder.stdin, 'drain');
    }
    const wait = once(encoder, 'exit');
    encoder.stdin.end();
    if ((await wait)[0] !== 0) throw Error('Unable to encode capture');
    console.log('Captured 408 gallery frames.');
    const gif = spawn(
      ff,
      [
        '-loglevel',
        'error',
        '-y',
        '-i',
        out,
        '-filter_complex',
        '[0:v]fps=6,scale=720:-2:flags=lanczos,setpts=PTS/2,split[x][y];[x]palettegen=stats_mode=diff:max_colors=224[p];[y][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
        '-loop',
        '0',
        '-r',
        '12',
        'output/previews/Director.gif',
      ],
      { stdio: 'inherit' }
    );
    if ((await once(gif, 'exit'))[0] !== 0) throw Error('Unable to encode GIF');
    console.log('Preview ready.');
  } finally {
    if (encoder?.exitCode == null) encoder?.kill();
    await browser.close();
  }
})().catch((e) => {
  console.log(e.stack);
  process.exitCode = 1;
});
