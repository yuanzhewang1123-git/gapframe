// Opt-in network check. Test through the gallery, with a fresh anonymous
// Chrome context and no response fixtures. Playwright removes downloads
// when the context closes. This script is deliberately absent from CI.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const version = 'v' + require('../package.json').version;
const site = process.argv.includes('--pages')
  ? 'https://yuanzhewang1123-git.github.io/gapframe/'
  : pathToFileURL(resolve(__dirname, '../../index.html')).href;
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce', acceptDownloads: true });
    const calls = [],
      errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (req) => {
      const u = new URL(req.url());
      if (u.hostname === 'api.openf1.org') {
        assert.equal(req.method(), 'GET');
        assert.ok(!req.headers()['authorization'] && !req.headers()['cookie']);
        calls.push(u);
      }
    });
    const $ = (s) => page.locator(s);
    const click = async (s) => $(s).first().click();
    const download = async (s) => {
      const [file] = await Promise.all([page.waitForEvent('download'), click(s)]);
      return readFileSync(await file.path(), 'utf8');
    };
    await page.goto(site + '?lang=en', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await click('#real');
    await $('#raceYear').waitFor();
    assert.equal(await $('meta[name=gapframe-version]').getAttribute('content'), version);
    assert.equal(calls.length, 0);
    for (const [year, key, attacker, defender, positive, topic] of [
      ['2024', '9472', 'HAM', 'PIA', true, 'pass'],
      ['2025', '10006', 'PIA', 'NOR', false, 'duel'],
    ]) {
      if (year === '2025') {
        await page.setViewportSize({ width: 390, height: 845 });
        await click('#realRace');
      }
      const first = calls.length;
      await $('#raceYear').selectOption(year);
      await $('#raceRound:not([disabled]),#retryRace:not([hidden])').first().waitFor();
      if (await $('#retryRace').isVisible()) throw Error(await $('#archiveStatus').innerText());
      await $('#raceRound').selectOption(key);
      assert.equal(calls.length - first, 1);
      await click('#loadRace');
      await $('#fieldDesk,#retryRace:not([hidden])').first().waitFor({ timeout: 180000 });
      if (await $('#retryRace').isVisible()) throw Error(await $('#archiveStatus').innerText());
      assert.equal(await $('#fieldDesk').getAttribute('data-source'), 'openf1');
      assert.equal(await $('[data-pick]:checked').count(), 0);
      const labels = (await $('#fieldTabs').innerText()).replace(/\s+/g, ' ');
      console.log(year, labels);
      for (const tab of ['pit', 'duel', 'pass'])
        assert.ok(await $('[data-topic=' + tab + ']').isEnabled());
      await click('[data-topic=pit]');
      const stop = $('.fieldItem').filter({ hasText: attacker }).filter({ hasText: defender }).first();
      await stop.locator('[data-pick]').check();
      await click('[data-topic=' + topic + ']');
      await $('[data-pick]:enabled').first().check();
      assert.equal(await $('#pickedShots button').count(), 2);
      assert.ok(!calls.slice(first).some((u) => u.pathname.endsWith('/car_data')));
      await click('#fieldBuild');
      await page.waitForFunction(
        () => !document.getElementById('pop').open || document.querySelector('#retryHud:not([hidden])'),
        {},
        { timeout: 180000 }
      );
      if (await $('#retryHud').isVisible()) throw Error(await $('#hudStatus').innerText());
      if (year === '2025') await click('[data-r=tall]');
      await click('#project');
      const project = JSON.parse(await download('#saveFile'));
      assert.equal(project.editorVersion, version);
      assert.equal(project.list.length, 2);
      assert.equal(project.options.hud, true);
      const pit = project.list.find((s) => s.kind === 'under');
      assert.equal(pit.observed > 0, positive);
      assert.equal(pit.trace.post, pit.trace.lateLap + 1);
      assert.ok(pit.stops.every((s) => s.lane > 0));
      assert.ok(pit.stops.every((s) => (year === '2024' ? s.box == null : s.box > 0)));
      const windows = calls.slice(first).filter((u) => u.pathname.endsWith('/car_data'));
      const numbers = project.list.flatMap((s) => s.archive.numbers);
      assert.ok(windows.length);
      for (const { searchParams: q } of windows) {
        assert.equal(q.get('session_key'), key);
        assert.ok(numbers.includes(+q.get('driver_number')));
        const ms = Date.parse(q.get('date<')) - Date.parse(q.get('date>'));
        assert.ok(ms > 0 && ms <= 90000);
      }
      for (const shot of project.list) {
        assert.equal(shot.archive.session, +key);
        assert.ok(
          shot.telemetry?.some((part) => part.samples.some(([, speed, gear]) => speed > 0 && gear > 0))
        );
      }
      await click('#export');
      await $('[data-value=asset]').selectOption('srt');
      assert.match(await download('#render'), /OpenF1/);
      console.log(
        year,
        project.list.map((s) => s.names.join('/') + ' L' + s.lap).join(' · '),
        windows.length,
        'car windows'
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      'PASS ' + version + ' · real race selection, stop evidence, car telemetry, project and SRT'
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
