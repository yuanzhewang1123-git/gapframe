const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdirSync, existsSync } = require('node:fs');
const { pathToFileURL, fileURLToPath } = require('node:url');
const repository = 'https://github.com/yuanzhewang1123-git/gapframe';
const release = repository + '/releases/tag/v' + require('../package.json').version;
const { resolve, join } = require('node:path');
const destination = process.env.GF_PROOF || resolve(__dirname, '../tmp/strategy');
const live = process.env.GAPFRAME_URL;
const base = live || pathToFileURL(resolve(__dirname, '../../index.html')).href;
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  const errors = [];
  mkdirSync(destination, { recursive: true });
  try {
    const p = await browser.newPage({ viewport: { width: 1480, height: 960 }, reducedMotion: 'reduce' });
    const $ = (s) => p.locator(s),
      click = async (s) => $(s).click();
    const shot = async (n) =>
      p.screenshot({ path: join(destination, n + '.png'), animations: 'disabled' });
    p.setDefaultTimeout(live ? 30000 : 12000);
    p.on('pageerror', (err) => errors.push(err.message));
    p.on('request', (r) => {
      if (/^(file:|blob:|data:)/.test(r.url())) return;
      if (!live || new URL(r.url()).origin !== new URL(live).origin) errors.push(r.url());
    });
    await p.goto(base);
    await click('#pitLink');
    const wait = async (t) =>
      p.waitForFunction((time) => {
        const v = document.querySelector('video.selected');
        return v && v.readyState >= 2 && !v.seeking && Math.abs(v.currentTime - time) < 0.044;
      }, t);
    await wait(0);
    assert.equal(await $('#redBox').innerText(), '2.30 s');
    assert.match(await $('#measured').innerText(), /0\.600/);
    await click('[data-time="4.54"]');
    await wait(4.54);
    await shot('stop');
    await click('#loss');
    await wait(4.54);
    assert.equal(await $('#redBox').innerText(), '3.30 s');
    assert.equal(await $('#redLane').innerText(), '25.300 s');
    assert.match(await $('#measured').innerText(), /0\.400/);
    assert.match(await $('#line').innerText(), /3\.3/);
    assert.match(await $('#mp4').getAttribute('href'), /Undercut-Held\.mp4/);
    await click('[data-time="13.05"]');
    await wait(13.05);
    for (const width of [1480, 1170, 960, 800, 700, 390, 320]) {
      await p.setViewportSize({ width, height: width >= 800 ? 945 : 842 });
      for (const lang of ['zh', 'en']) {
        if (!(await $('html').getAttribute('lang')).startsWith(lang)) await click('#lang');
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          'width ' + width + ' ' + lang
        );
        assert.equal(await $('video.selected').getAttribute('id'), 'vidLoss');
        assert.match(await $('#edit').getAttribute('href'), /outcome=loss/);
        const links = await $('a[href]').evaluateAll((es) => es.map((e) => e.href));
        assert(links.includes(release), 'Missing current release link');
        for (const href of links) {
          if (href === repository || href === release) continue;
          if (live) assert.equal(new URL(href).origin, new URL(live).origin);
          else assert(existsSync(fileURLToPath(href)), href);
        }
        if ([390, 1480, 320, 960].includes(width)) await shot('loss-' + width + '-' + lang);
      }
    }
    await p.setViewportSize({ width: 1480, height: 950 });
    await click('#win');
    await wait(13.05);
    await shot('win');
    await click('#sound');
    await p.waitForFunction(
      () =>
        !document.querySelector('#vidWin').paused &&
        !document.querySelector('#vidWin').muted &&
        document.querySelector('#vidWin').currentTime < 2.1
    );
    await click('#loss');
    await p.waitForFunction(
      () =>
        document.querySelector('#vidWin').paused &&
        !document.querySelector('#vidLoss').paused &&
        document.querySelector('#vidWin').muted &&
        !document.querySelector('#vidLoss').muted
    );
    await click('#sound');
    await click('#play');
    await click('#edit');
    await $('#box0').waitFor();
    assert.equal(await $('#box0').inputValue(), '3.3');
    await $('#box0').fill('2.3');
    await $('#box0').press('Tab');
    await click('#saveClocks');
    assert.match(await $('#result').innerText(), /0\.600/);
    await p.goBack({ waitUntil: 'domcontentloaded' });
    await click('#race');
    await $('#fieldDesk').waitFor();
    assert.equal(await $('[data-case]').count(), 2);
    assert.deepEqual(errors, []);
    console.log(
      'PASS same-frame switch, seek, voice handoff, bilingual layouts, edit clocks and full race handoff.'
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.stack?.slice(0, 1200));
  process.exitCode = 1;
});
