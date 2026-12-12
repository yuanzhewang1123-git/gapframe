// Optional release check for the published films. Use a desktop Chrome with
// H.264/AAC decoding. Default to the local checkout, muted throughout.
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

async function run(browser) {
  const entry = process.argv[2] || pathToFileURL(resolve(__dirname, '../docs/one-lap.html')).href;
  const page = await browser.newPage();
  const errors = [];
  const local = new URL(entry).protocol === 'file:';
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (
      !['data:', 'blob:'].includes(url.protocol) &&
      (local ? url.protocol !== 'file:' : url.origin !== new URL(entry).origin)
    )
      errors.push('Unexpected request to ' + url.origin);
  });
  page.setDefaultTimeout(local ? 8000 : 30000);
  const el = (s) => page.locator(s),
    click = (s) => el(s).click();
  const load = async (lang, w, h, view) => {
    await page.setViewportSize({ width: w, height: h });
    const url = new URL(entry);
    url.searchParams.set('lang', lang);
    if (view) url.searchParams.set('view', view);
    await page.goto(url.href);
    assert.equal(await el('#intro').isVisible(), true);
    assert.equal(await el('#film').evaluate((v) => v.paused), true);
    assert.equal(await el('#wide').count(), 1, 'Two film formats are available');
  };
  for (const [lang, w, h] of [
    ['zh', 1440, 920],
    ['en', 390, 844],
  ]) {
    await load(lang, w, h);
    const vertical = w < h;
    assert.equal(await el(vertical ? '#tall' : '#wide').getAttribute('aria-pressed'), 'true');
    for (const portrait of [vertical, !vertical]) {
      if (portrait !== vertical) await click(portrait ? '#tall' : '#wide');
      const file = 'one-lap-' + (portrait ? 'portrait-' : '') + lang;
      assert.equal(await el('#getMovie').getAttribute('href'), file + '.mp4');
      assert.equal(await el('#getSrt').getAttribute('href'), 'one-lap-' + lang + '.srt');
      assert.equal(await el('#film').evaluate((v) => v.paused), true);
      assert.equal((await el('#editSignal').getAttribute('href')).includes('view=portrait'), portrait);
      const spill = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      assert(!spill);
      await click('#intro');
      await page.waitForFunction(() => document.querySelector('video').currentTime > 0.14);
      const info = await el('#film').evaluate((v) => [
        v.videoWidth,
        v.videoHeight,
        v.duration,
        v.muted,
      ]);
      assert.deepEqual(info, [...(portrait ? [1080, 1920] : [1920, 1080]), 15, false]);
      if (!local) {
        // File URLs use the adjacent SRT download. On HTTP the native CC
        // menu also loads a same-origin track on demand.
        const track = el('#film track');
        assert.equal(await track.getAttribute('srclang'), lang);
        assert.equal(await track.getAttribute('src'), 'one-lap-' + lang + '.vtt');
        await el('#film').evaluate((v) => {
          v.pause();
          v.textTracks[0].mode = 'showing';
        });
        await page.waitForFunction(
          () => document.querySelector('video').textTracks[0]?.cues?.length === 7
        );
        const cues = await el('#film').evaluate((v) =>
          Array.from(v.textTracks[0].cues, (c) => [c.startTime, c.endTime, c.text])
        );
        assert.deepEqual(
          cues.map((c) => c[0]),
          [0, 1.75, 3.126, 5, 8.75, 10.562, 12.5]
        );
        assert.equal(cues.at(-1)[1], 15);
        assert(cues.at(-1)[2].includes('0.376') && cues.at(-1)[2].includes('0.812'));
        await el('#film').evaluate((v) => v.play());
      }
      await click('#lap46');
      assert.equal(await el('#film').evaluate((v) => v.paused), true);
      await click('#lap47');
      assert.equal(await el('#lap46').getAttribute('aria-pressed'), 'false');
      assert.equal(await el('#lap47').getAttribute('aria-pressed'), 'true');
      assert.match(await el('#editSignal').getAttribute('href'), /replay=47/);
      for (const link of ['#studio', '#editSignal']) {
        const target = new URL(await el(link).getAttribute('href'), entry);
        assert.equal(target.searchParams.get('film'), local ? 'local' : null);
      }
      await click('#lap47');
      assert.equal(await el('#notice').isVisible(), false);
      console.log(file + ' checked position, playback, download links and audio handoff.');
    }
    await click('#language');
    assert.equal((await el('html').getAttribute('lang')).slice(0, 2), lang === 'en' ? 'zh' : 'en');
    await click('#editSignal');
    await el('#replay[open]').waitFor();
    assert.equal(await el('#gateLap').inputValue(), '47');
    assert.equal(await el('#gatePlay').getAttribute('aria-pressed'), 'false');
  }
  await load('en', 320, 590, 'landscape');
  assert.equal(await el('#wide').getAttribute('aria-pressed'), 'true');
  await load('zh', 1440, 940, 'portrait');
  assert.equal(await el('#tall').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(errors, []);
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  try {
    await run(browser);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
