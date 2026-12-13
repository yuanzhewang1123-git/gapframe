// Recreate the README loop from the built-in fictional exchange. Use the
// public UI and refuse any network request while recording.
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { mkdirSync, writeFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
(async () => {
  const folder = resolve('tmp/hud-preview');
  mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  let total = 0;
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    const requests = [],
      errors = [];
    await page.route(/^https?:/, (r) => {
      requests.push(r.request().url());
      return r.abort();
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(pathToFileURL(resolve('index.html')).href + '?lang=en&open=analysis');
    await page.locator('#fieldPace').selectOption('original');
    await page.locator('[data-topic=exchange]').click();
    assert.equal(await page.locator('#fieldDesk').getAttribute('data-source'), 'sample');
    assert.match(await page.locator('#fieldProof').innerText(), /FOX/);
    await page.locator('#fieldPlay').click();
    if ((await page.locator('#play').getAttribute('title')) === 'Pause')
      await page.locator('#play').click();
    assert.equal(await page.locator('#hudToggle').getAttribute('aria-pressed'), 'true');
    assert.match(await page.locator('#runtime').innerText(), /WebGL 2/);
    const seek = page.locator('#seek');
    const frames = Number(await seek.getAttribute('max')) + 1;
    assert.equal(frames, 192);
    for (let f = 0; f < frames; f += 2) {
      const png = await seek.evaluate((el, frame) => {
        el.value = frame;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return document.getElementById('film').toDataURL('image/png').split(',')[1];
      }, f);
      writeFileSync(
        resolve(folder, String(total++).padStart(3, '0') + '.png'),
        Buffer.from(png, 'base64')
      );
    }
    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  const dest = resolve(folder, 'Car-HUD.webp');
  execFileSync(
    process.env.FFMPEG || 'ffmpeg',
    [
      '-nostdin',
      '-v',
      'error',
      '-y',
      '-framerate',
      '12',
      '-i',
      folder + '/%03d.png',
      '-vf',
      'scale=832:-2:flags=lanczos',
      '-c:v',
      'libwebp_anim',
      '-quality',
      '76',
      '-frames:v',
      String(total),
      '-loop',
      '0',
      dest,
    ],
    { stdio: 'inherit' }
  );
  console.log('Fictional exchange, ' + total + ' frames', dest);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
