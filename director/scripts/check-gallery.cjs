const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  { resolve, join } = require('node:path'),
  { pathToFileURL, fileURLToPath } = require('node:url');
const repository = 'https://github.com/yuanzhewang1123-git/gapframe';
const release = repository + '/releases/tag/v' + require('../package.json').version;
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  const dir = process.env.GF_GALLERY || 'output';
  const live = process.env.GAPFRAME_URL;
  const evidence = process.env.GF_PROOF || resolve(__dirname, '../tmp/gallery');
  try {
    fs.mkdirSync(evidence, { recursive: true });
    const tab = await b.newPage({ viewport: { width: 1480, height: 960 }, reducedMotion: 'reduce' });
    const err = [];
    tab.on('pageerror', (e) => {
      console.log(e.message);
      err.push(e.message);
    });
    tab.on('request', (r) => {
      if (live && new URL(r.url()).origin === new URL(live).origin) return;
      if (!/^(file:|blob:|data:)/.test(r.url())) err.push(r.url());
    });
    const $ = (s) => tab.locator(s),
      click = (s) => $(s).click(),
      shot = (name) => tab.screenshot({ path: join(evidence, name + '.png'), animations: 'disabled' });
    const url = live || pathToFileURL(resolve(dir, 'index.html')).href;
    await tab.goto(url);
    tab.setDefaultTimeout(live ? 30000 : 15000);
    for (const width of [1480, 1120, 955, 800, 390, 320]) {
      await tab.setViewportSize({ width, height: width > 800 ? 940 : 843 });
      for (const lang of ['zh', 'en']) {
        if (!(await $('html').getAttribute('lang')).startsWith(lang)) await click('#lang');
        for (const [id, mode] of [
          ['cutLink', 'video'],
          ['japanLink', 'japan'],
        ]) {
          const link = $('#' + id);
          assert(await link.isVisible(), mode + ' entry');
          const href = new URL(await link.evaluate((a) => a.href));
          assert.equal(href.searchParams.get('lang'), lang);
          assert.equal(href.searchParams.get('open'), mode);
        }
        for (let i of [0, 1, 2]) {
          await click('[data-id="' + i + '"]');
          await tab.waitForFunction((d) => {
            const v = document.querySelector('video');
            return v.readyState >= 1 && Math.abs(v.duration - d) < 0.06;
          }, [17, 34, 15][i]);
          assert.equal(await $('.cue').count(), [3, 4, 3][i]);
          assert.equal(await $('video').evaluate((v) => v.playbackRate), 0.8);
          if (!i) {
            await click('#pace');
            assert.equal(await $('video').evaluate((v) => v.playbackRate), 1);
            await click('#pace');
          }
          if (width === 1480 || width === 390) {
            const j = i === 1 ? 2 : 1;
            await $('.cue').nth(j).click();
            await tab.waitForFunction(() => !document.querySelector('video').paused);
            await tab.waitForFunction(() => document.querySelector('video').readyState >= 3);
            await $('video').evaluate((v, t) => {
              v.pause();
              v.currentTime = t;
            }, [8.65, 19.96, 6.12][i]);
            await tab.waitForFunction(() => !document.querySelector('video').seeking);
            await tab.waitForFunction(
              (j) => document.querySelector('.cue[aria-current=true]')?.dataset.index === String(j),
              j
            );
            await tab.evaluate(() => window.scrollTo(0, 0));
            await shot('show-' + width + '-' + lang + '-' + i);
          }
          assert(
            await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            [width, lang, i].join(' ')
          );
          const links = await tab
            .locator('a[href],img[src]')
            .evaluateAll((els) => els.map((n) => n.href || n.src));
          for (const href of links) {
            if (href === repository || href === release) continue;
            if (live) assert.equal(new URL(href).origin, new URL(live).origin);
            else assert(fs.existsSync(fileURLToPath(href)), href);
          }
        }
      }
    }
    await tab.setViewportSize({ width: 1440, height: 920 });
    await click('#lang');
    const check = await b.newPage({ viewport: { width: 1390, height: 850 }, reducedMotion: 'reduce' });
    check.on('pageerror', (e) => err.push(e.message));
    for (let i of [0, 1, 2]) {
      await click('[data-id="' + i + '"]');
      await check.goto(await $('#use').evaluate((a) => a.href));
      await check.locator('#pop').waitFor();
      if (!i) {
        assert.equal(await check.locator('#suggest span').count(), 3);
        await check.locator('#generate').click();
        await check.locator('.slot').nth(2).waitFor();
        assert.equal(await check.locator('.slot').count(), 3);
      } else assert.match(await check.locator('#totalReel').innerText(), i === 1 ? /34 s/ : /15 s/);
    }
    await click('[data-id="1"]');
    await check.goto(await $('#use').evaluate((a) => a.href));
    await check.locator('#raceAll').click();
    await check.locator('.slot').nth(3).waitFor();
    assert.equal(await check.locator('.slot').count(), 4);
    const download = async (button) => {
      const [file] = await Promise.all([check.waitForEvent('download'), check.locator(button).click()]);
      return fs.readFileSync(await file.path());
    };
    const png = await download('#freeze');
    assert.equal(png.readUInt32BE(16), 1920);
    assert.equal(png.readUInt32BE(20), 1080);
    await check.locator('#export').click();
    await check.locator('[data-value=asset]').selectOption('srt');
    const srt = (await download('#render')).toString();
    assert.equal(srt.split('-->').length, 13);
    assert.match(srt, /00:00:34,000/);
    await check.goto(await $('#batch').evaluate((a) => a.href));
    await check.locator('#batchRender').waitFor();
    assert.match(await check.locator('#batchSummary').innerText(), /30/);
    const links = await tab.locator('.tile a:last-child').evaluateAll((els) => els.map((n) => n.href));
    for (let href of links) {
      await check.goto(href);
      await check.locator('#loading').waitFor({ state: 'hidden' });
      if (href.includes('Vertical'))
        assert.equal(await check.locator('#film').getAttribute('height'), '1280');
      if (href.includes('Defense'))
        assert.equal(await check.locator('[data-value=move]').inputValue(), 'held');
    }
    assert.equal(links.length, 8);
    assert.deepEqual(err, []);
    console.log(
      'PASS 36 gallery states, 4 authoring links, 8 examples, playback, 1080p PNG and 34s subtitles.'
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.stack?.slice(0, 1000));
  process.exitCode = 1;
});
