// Entirely synthetic browser regression. The optional live smoke check is
// separate from CI so the test suite never spends another service's quota.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const { archiveFixture, start } = await import('./archive-fixture.mjs');
  const fixture = archiveFixture();
  const base = pathToFileURL(resolve(__dirname, '../index.html')).href;
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--mute-audio', '--disable-webgl'],
  });
  try {
    const page = await browser.newPage({
      reducedMotion: 'reduce',
      viewport: { width: 1390, height: 940 },
      acceptDownloads: true,
    });
    page.setDefaultTimeout(14000);
    const calls = [],
      errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    let fail = 'offline';
    await page.route(/^https?:/, async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== 'https://api.openf1.org') {
        errors.push(url.origin);
        return route.abort();
      }
      const key = url.pathname.split('/').at(-1),
        q = url.searchParams;
      calls.push(key);
      const send = (x, status = 200, extra = {}) =>
        route.fulfill({ status, json: x, headers: { 'access-control-allow-origin': '*', ...extra } });
      if (fail === 'offline') return route.abort();
      if (fail === 'empty') return send([]);
      if (fail === 'limited')
        return send([], 429, { 'retry-after': '1', 'access-control-expose-headers': 'Retry-After' });
      if (key === 'sessions')
        return send([fixture.event, { ...fixture.event, is_cancelled: true, session_key: 11 }]);
      if (key === 'car_data') {
        if (fail === 'missing') return send([]);
        if (fail === 'telemetry') return send([], 503);
        const from = Date.parse(q.get('date>')),
          to = Date.parse(q.get('date<')),
          number = +q.get('driver_number');
        const list = [];
        for (let t = from; t <= to; t += 200) {
          const idle = number === 71 ? 320000 : 380000;
          const speed = t - start >= idle && t - start <= idle + 2300 ? 0 : 210;
          list.push({
            date: new Date(t).toISOString(),
            speed,
            n_gear: speed ? 5 : 1,
            session_key: 12345,
            driver_number: number,
          });
        }
        return send(list);
      }
      return send(fixture.data[key]);
    });
    const $ = (s) => page.locator(s);
    const click = (s) => $(s).first().click();
    const download = async (s) => {
      const [file] = await Promise.all([page.waitForEvent('download'), click(s)]);
      return fs.readFileSync(await file.path(), 'utf8');
    };
    const save = async () => {
      await click('#project');
      return JSON.parse(await download('#saveFile'));
    };
    await page.goto(base + '?open=real&lang=en');
    await $('#loading').waitFor({ state: 'hidden' });
    assert.equal(await $('#raceYear').count(), 1);
    assert.deepEqual(calls, []);
    await $('#raceYear').selectOption('2024');
    await $('#retryRace').waitFor();
    assert.match(await $('#archiveStatus').innerText(), /connection|network/i);
    assert.ok(await $('#realImport').isVisible());
    fail = 'empty';
    await click('#retryRace');
    await $('#archiveStatus')
      .getByText(/no .*available|no .*found/i)
      .waitFor();
    fail = 'limited';
    await click('#retryRace');
    await $('#archiveStatus').getByText(/limit/i).waitFor();
    assert.equal(calls.length, 3);
    fail = null;
    await $('#raceYear').selectOption('2024');
    if (await $('#raceRound').isDisabled()) await click('#retryRace');
    await $('#raceRound:not([disabled])').waitFor();
    assert.equal(await $('#raceRound option').count(), 2);
    await $('#raceRound').selectOption('12345');
    assert.ok(calls.every((k) => k === 'sessions'));
    await click('#loadRace');
    await $('#fieldDesk[data-source="openf1"]').waitFor();
    assert.equal(await $('[data-pick]:checked').count(), 0);
    assert.ok(!calls.includes('car_data'));
    await click('[data-topic=pit]');
    await click('[data-pick]');
    await click('[data-topic=pass]');
    await click('[data-pick]');
    await $('#fieldDriver').selectOption('ICE');
    await $('#fieldBudget').selectOption('15');
    assert.match(await $('#fieldCount').innerText(), /2 shots/);
    await $('#fieldDriver').selectOption('');
    await click('[data-topic=duel]');
    assert.ok(!calls.includes('car_data'));
    await click('#fieldBuild');
    await $('#pop').waitFor({ state: 'hidden' });
    assert.equal(calls.filter((x) => x === 'car_data').length, 6);
    const project = await save();
    assert.equal(project.options.hud, true);
    assert.deepEqual(
      project.list.map((s) => [s.kind, s.telemetry.length]),
      [
        ['pass', 1],
        ['under', 6],
      ]
    );
    assert.equal(project.list[1].stops[1].box, null);
    assert.ok(!JSON.stringify(project).includes('api.openf1.org'));
    const count = calls.length;
    await click('#hudToggle');
    assert.equal(await $('#hudToggle').getAttribute('aria-pressed'), 'false');
    await click('#project');
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), click('#openFile')]);
    await fc.setFiles({
      name: 'archive.gfd.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(project)),
    });
    await $('#pop').waitFor({ state: 'hidden' });
    assert.deepEqual(
      (await save()).list.map((s) => s.telemetry),
      project.list.map((s) => s.telemetry)
    );
    assert.equal(calls.length, count);
    await click('#export');
    await $('[data-value=asset]').selectOption('srt');
    assert.match(await download('#render'), /OpenF1 timing reconstruction/);
    await page.reload();
    await $('#raceYear').selectOption('2024');
    await $('#raceRound:not([disabled])').waitFor();
    await $('#raceRound').selectOption('12345');
    await click('#loadRace');
    await $('#fieldDesk[data-source="openf1"]').waitFor();
    await click('[data-topic=pass]');
    fail = 'telemetry';
    await click('#fieldPlay');
    await $('#retryHud').waitFor();
    fail = 'missing';
    await click('#retryHud');
    await $('#pop').waitFor({ state: 'hidden' });
    const sparse = await save();
    assert.equal(sparse.list[0].telemetry, undefined);
    assert.equal(sparse.list[0].archive.session, 12345);
    await page.setViewportSize({ width: 375, height: 810 });
    await click('#scout');
    await click('[data-topic=duel]');
    await $('#fieldHud').uncheck();
    const before = calls.length;
    await click('#fieldPlay');
    await $('#pop').waitFor({ state: 'hidden' });
    assert.equal((await save()).options.hud, false);
    assert.equal(calls.length, before);
    fail = null;
    await click('#hudToggle');
    await $('#pop').waitFor({ state: 'hidden' });
    const later = await save();
    assert.equal(later.options.hud, true);
    assert.ok(later.list[0].telemetry.length >= 3);
    // An offline JSON file has no permission to request the same windows.
    const atEnd = calls.length;
    delete later.list[0].telemetry;
    later.options.hud = false;
    await click('#project');
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), click('#openFile')]);
    await picker.setFiles({
      name: 'local.gfd.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(later)),
    });
    await $('#pop').waitFor({ state: 'hidden' });
    await click('#hudToggle');
    await click('#project');
    await download('#saveFile');
    assert.equal(calls.length, atEnd);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.deepEqual(errors, []);
    console.log(
      'PASS historical selector, retry, selected windows, re-open without network, HUD fallback and SRT'
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
