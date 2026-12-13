// Offline, real Chromium decoders. The source film and timing are fictional.
// No third-party video, archive request or external credentials are required.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const folder = resolve(process.env.PROOF || 'tmp/footage');
  mkdirSync(folder, { recursive: true });
  const editor = process.env.GF_CUTS || pathToFileURL(resolve(__dirname, '../index.html')).href;
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--mute-audio', '--disable-webgl'],
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 1430, height: 980 },
      reducedMotion: 'reduce',
      acceptDownloads: true,
    });
    const errors = [],
      calls = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(13000);
    await p.route(/^https?:/, (r) => {
      const u = new URL(r.request().url());
      if (u.href.startsWith(editor) && r.request().method() === 'GET') return r.continue();
      calls.push(u.origin);
      return r.abort();
    });
    const $ = (s) => p.locator(s),
      click = async (s) => $(s).first().click();
    const capture = (name) =>
      p.screenshot({ path: resolve(folder, name + '.png'), animations: 'disabled' });
    const save = async (s, name) => {
      const [d] = await Promise.all([p.waitForEvent('download'), click(s)]);
      const f = resolve(folder, name);
      await d.saveAs(f);
      return readFileSync(f);
    };
    const put = async (s, files) => {
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), click(s)]);
      await fc.setFiles(files);
    };
    await p.goto(editor + '?lang=en&open=video', { waitUntil: 'load', timeout: 45000 });
    await $('#loading').waitFor({ state: 'hidden' });
    assert.ok(await $('#cutDesk').isVisible(), 'Open the footage workspace from its public link');
    await capture('start');
    // An invalid selection is recoverable. A name containing markup stays text.
    await put('#cutFile', {
      name: '<b>bad</b>.mp4',
      mimeType: 'video/mp4',
      buffer: Buffer.from('broken'),
    });
    await $('#cutError:not([hidden])').waitFor();
    assert.equal(await $('#cutDesk b#bad').count(), 0);
    await put('#cutFile', resolve(__dirname, '../../media/films/Race-34s.mp4'));
    await $('#cutSource').waitFor();
    await p.waitForFunction(() => document.querySelector('#cutSource').duration > 33);
    await click('#cutSample');
    await $('#cutRows [data-cut]').first().waitFor({ state: 'attached' });
    assert.equal(await $('[data-cut]:checked').count(), 0);
    assert.equal(await $('[data-cut]:not(:disabled)').count(), 0);
    // Dusk's RIV pass is at 937 s. Our file begins 925 s after lights out.
    await $('#cutOffset').fill('-15:25');
    await click('#cutSync');
    await click('[data-cat=pass]');
    const row = p.locator('.cutCase').filter({ hasText: 'RIV' }).first();
    await row.locator('[data-cut]').check();
    assert.match(await row.innerText(), /00:12/);
    await row.locator('[data-inspect]').click();
    await p.waitForFunction(
      () => Math.abs(document.querySelector('#cutSource').currentTime - 12) < 0.2
    );
    // Cancelling a native play request is a normal editing gesture.
    await p.evaluate(async () => {
      document.querySelector('#cutPlay').click();
      document.querySelector('#cutSource').pause();
      await new Promise(requestAnimationFrame);
    });
    assert(!(await $('#cutError').isVisible()), 'Stopping a source preview should be silent');
    assert.equal(await $('#cutPace').inputValue(), 'steady');
    assert.equal(await $('#cutBuild').isDisabled(), false);
    await capture('matched');
    // A calibration change may put an existing pick outside the recording.
    // Keep it enabled until the user has cleared it.
    await $('#cutOffset').fill('0');
    await click('#cutSync');
    assert.equal(await row.locator('[data-cut]').isChecked(), true);
    await row.locator('[data-cut]').uncheck();
    assert.equal(await row.locator('[data-cut]').isDisabled(), true);
    await $('#cutOffset').fill('-15:25');
    await click('#cutSync');
    await row.locator('[data-cut]').check();
    for (const w of [320, 390, 768, 1024, 1400]) {
      await p.setViewportSize({ width: w, height: 900 });
      const overflow = await p.evaluate(() =>
        [
          document.documentElement,
          document.querySelector('#pop'),
          document.querySelector('#cutDesk'),
        ].some((el) => el.scrollWidth > el.clientWidth + 2)
      );
      assert.ok(!overflow, 'No page overflow at ' + w);
      const build = await $('#cutBuild').boundingBox();
      assert(build && build.y >= 0 && build.y + build.height <= 900, 'Build stays in view at ' + w);
      if (w === 390) await capture('mobile');
    }
    await click('#cutOptions');
    assert(await $('#cutPace').evaluate((el) => el.getBoundingClientRect().top < innerHeight));
    await click('#cutBuild');
    await $('#cutResult, #cutError:not([hidden])').first().waitFor({ timeout: 180000 });
    assert.ok(await $('#cutResult').isVisible(), await $('#cutError').textContent());
    await p.waitForFunction(() => document.querySelector('#cutResult').duration >= 18);
    const meta = await $('#cutResult').evaluate((v) => [v.duration, v.videoWidth, v.videoHeight]);
    assert.ok(Math.abs(meta[0] - 18.5) < 0.055);
    assert.equal(meta[1] / meta[2], 16 / 9);
    // Jumping between blocks must preserve a paused review even under rapid
    // input. Native playback can reject a pending play() when pause() wins.
    await $('#cutResult').evaluate((v) => v.pause());
    await click('#cutChapters [data-block="1"]');
    assert(await $('#cutResult').evaluate((v) => v.paused), 'A chapter jump must not start playback');
    await p.waitForFunction(() => {
      const v = document.querySelector('#cutResult');
      return !v.seeking && Math.abs(v.currentTime - 8) < 0.001;
    });
    assert.equal(await $('#cutChapters [data-block="1"]').getAttribute('aria-current'), 'true');
    await $('#cutResult').evaluate((v) => v.play());
    await click('#cutChapters [data-block="2"]');
    assert(!(await $('#cutResult').evaluate((v) => v.paused)), 'Do not pause an active review');
    await $('#cutResult').evaluate((v) => v.pause());
    await p.setViewportSize({ width: 390, height: 844 });
    for (const i of [0, 2, 1]) await click('#cutChapters [data-block="' + i + '"]');
    await p.waitForFunction(() => !document.querySelector('#cutResult').seeking);
    assert.equal(await $('#cutError').isVisible(), false);
    assert(await $('#cutResult').evaluate((v) => v.paused));
    assert(
      await $('#cutChapters button').evaluateAll((nodes) =>
        nodes.every((n) => n.scrollWidth <= n.clientWidth + 1 && n.scrollHeight <= n.clientHeight + 1)
      )
    );
    const player = await $('#cutResult').boundingBox();
    assert(
      Math.abs(player.height - (player.width * 9) / 16) < 4,
      'The wide player fits a narrow screen'
    );
    const colours = await $('#cutChapters button').evaluateAll((els) =>
      els.map((el) => getComputedStyle(el).color)
    );
    assert.notEqual(colours[0], colours[1], 'The timeline distinguishes animation and footage');
    await capture('chapters');
    await p.setViewportSize({ width: 1400, height: 900 });
    await capture('export');
    const list = JSON.parse((await save('#cutList', 'timeline.json')).toString());
    assert.deepEqual(
      list.blocks.map((b) => [b.type, b.sourceMs, b.frames]),
      [
        ['footage', 6000, 192],
        ['animation', null, 180],
        ['footage', 14000, 72],
      ]
    );
    const srt = (await save('#cutSrt', 'film.srt')).toString();
    assert.match(srt, /Simulated/i);
    assert.match(srt, /00:00:18,500/);
    assert.doesNotMatch(srt, /OpenF1/);
    const movie = await save('#cutSave', 'film.mp4');
    assert.equal(movie.toString('ascii', 4, 8), 'ftyp');
    assert.ok(movie.length > 100000);
    await click('#cutAdjust');
    await $('#cutPace').selectOption('original');
    await click('#cutBuild');
    await $('#cutCancel').click();
    await $('#cutBuild:not(:disabled)').waitFor();
    assert.equal(await $('#cutRows [data-cut]:checked').count(), 1);
    await click('#cutRemove');
    assert.equal(await $('#cutSource').count(), 0);
    assert.ok(await $('#cutBuild').isDisabled());
    assert.deepEqual(calls, []);
    assert.deepEqual(errors, []);
    console.log(
      'PASS local recording, invalid file, clock, source seek, clip + animation + clip, MP4, subtitle, edit list, cancellation, mobile and no external requests.'
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
