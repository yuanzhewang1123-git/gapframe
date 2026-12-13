// Rebuild the optional Pages practice file entirely from the local renderer.
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { mkdirSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
(async () => {
  const folder = resolve('tmp/recording');
  mkdirSync(folder, { recursive: true });
  const app = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  try {
    const page = await app.newPage({ acceptDownloads: true, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push('Unexpected network');
    });
    await page.goto(pathToFileURL(resolve('index.html')).href + '?lang=en&open=video');
    await page.locator('#cutDemo').click();
    await page.locator('#cutSource, #cutError:not([hidden])').first().waitFor({ timeout: 600000 });
    assert.equal(await page.locator('#cutError').textContent(), '');
    assert.deepEqual(errors, []);
    const [save] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#cutSource').evaluate((v) => {
        const link = document.createElement('a');
        link.href = v.src;
        link.download = 'Sprint.mp4';
        link.click();
      }),
    ]);
    await save.saveAs(resolve(folder, 'master.mp4'));
    await page.screenshot({ path: resolve(folder, 'desk.png') });
  } finally {
    await app.close();
  }
  execFileSync(
    process.env.FFMPEG || 'ffmpeg',
    [
      '-nostdin',
      '-loglevel',
      'error',
      '-y',
      '-i',
      resolve(folder, 'master.mp4'),
      '-vf',
      'scale=960:540:flags=lanczos',
      '-c:v',
      'libx264',
      '-crf',
      '26',
      '-preset',
      'slow',
      '-maxrate',
      '720k',
      '-bufsize',
      '1100k',
      '-g',
      '48',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      'faststart',
      '-c:a',
      'aac',
      '-b:a',
      '80k',
      resolve(folder, 'Gapframe-Sprint-simulated.mp4'),
    ],
    { stdio: 'inherit' }
  );
  console.log('Created the synthetic recording in tmp/recording.');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
