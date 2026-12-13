// Synthetic clocks by default. Only --live requests OpenF1, and only --save
// writes a local reconstruction. Neither option belongs in CI or in a release.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { mkdirSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const live = process.argv.includes('--live'),
  mobile = process.argv.includes('--mobile');
const lang = process.argv.includes('--en') ? 'en' : 'zh',
  save = process.argv.includes('--save');
const folder = resolve(process.env.PROOF || 'tmp/story');
const url = process.env.GF_STORY || pathToFileURL(resolve(__dirname, '../index.html')).href;
const gallery = process.env.GF_GALLERY;

// Add an uneventful opening stint to an entirely fictional race. Nothing
// about the response clocks should match or be needed by the live test.
async function fictional() {
  const { archiveFixture } = await import('./archive-fixture.mjs');
  const { event, data } = archiveFixture({ failed: true });
  const pad = 15,
    session = 10006;
  const shift = (iso, n) =>
    new Date(Date.parse(iso.replace('2024-', '2025-')) + n * 60000).toISOString();
  Object.assign(event, {
    year: 2025,
    session_key: session,
    country_name: 'Japan',
    date_start: shift(event.date_start, 0),
    date_end: shift(event.date_end, pad),
  });
  const rows = data.laps.filter((r) => r.lap_number === 1).map((r) => ({ ...r }));
  const numbers = { 71: 81, 72: 4 };
  for (const [key, list] of Object.entries(data))
    for (const r of list) {
      r.session_key = session;
      if (r.driver_number) r.driver_number = numbers[r.driver_number] || r.driver_number;
      if (key === 'drivers')
        r.name_acronym = { 81: 'PIA', 4: 'NOR' }[r.driver_number] || r.name_acronym;
      if (key === 'session_result') {
        r.number_of_laps += pad;
        r.duration += pad * 60;
      }
      if (key === 'stints') {
        if (r.lap_start !== 1) r.lap_start += pad;
        r.lap_end += pad;
      }
      if (r.lap_number) r.lap_number += pad;
      if (r.date_start) r.date_start = shift(r.date_start, pad);
      if (r.date) r.date = shift(r.date, r.message === 'SESSION STARTED' ? 0 : pad);
    }
  for (const row of rows)
    for (let lap = 1; lap <= pad; lap++) {
      data.laps.push({
        ...row,
        session_key: session,
        driver_number: numbers[row.driver_number] || row.driver_number,
        lap_number: lap,
        lap_duration: 60,
        date_start: shift(row.date_start, lap - 1),
      });
    }
  data.pit[1].stop_duration = 2.6;
  data.pit[1].lane_duration = 22.21;
  data.overtakes = [];
  return { event, data };
}

(async () => {
  mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--mute-audio', ...(process.argv.includes('--flat') ? ['--disable-webgl'] : [])],
  });
  try {
    const p = await browser.newPage({
      isMobile: mobile,
      hasTouch: mobile,
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 923 },
      reducedMotion: 'reduce',
      acceptDownloads: true,
    });
    p.setDefaultTimeout(16000);
    const $ = (s) => p.locator(s),
      press = (s) => (mobile ? $(s).tap() : $(s).click());
    const capture = (n) => p.screenshot({ path: resolve(folder, n + '.png') });
    const calls = [],
      errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      const u = new URL(r.url());
      if (u.host === 'api.openf1.org') {
        calls.push(u.pathname.split('/').at(-1));
        if (r.method() !== 'GET' || r.headers().authorization || r.headers().cookie)
          errors.push('Unexpected credentials or write');
      }
    });
    let fail = 'offline';
    if (!live) {
      const { event, data } = await fictional();
      await p.route('https://api.openf1.org/**', async (route) => {
        const key = new URL(route.request().url()).pathname.split('/').at(-1);
        if (fail === 'offline') return route.abort();
        if (fail === 'delay') await new Promise((resolve) => setTimeout(resolve, 600));
        const json = key === 'sessions' ? [event] : data[key];
        if (!json) errors.push(key);
        return route.fulfill({
          status: fail === 'limit' ? 429 : 200,
          json: fail === 'empty' || fail === 'limit' ? [] : json,
          headers: {
            'access-control-allow-origin': '*',
            'retry-after': '1',
            'access-control-expose-headers': 'Retry-After',
          },
        });
      });
    }
    try {
      if (gallery) {
        await p.goto(gallery + '?lang=' + lang, { timeout: 65000 });
        await capture('gallery');
        await press('#japanLink');
      } else await p.goto(url + '?lang=' + lang + '&open=japan', { timeout: 65000 });
      // A streamed response can briefly contain neither the loading indicator
      // nor the player. Wait for the destination control after gallery navigation.
      await $('#storyLoad').waitFor({ state: 'visible', timeout: 65000 });
      assert.equal(calls.length, 0);
      await capture('cover');
      const load = async () => {
        await press('#storyLoad');
        await $('#storyPlayer:not([hidden]),#storyLoad:not([hidden])')
          .first()
          .waitFor({ timeout: 100000 });
      };
      if (!live) {
        fail = 'delay';
        await press('#storyLoad');
        await press('#storyCancel');
        assert(await $('#storyLoad').isEnabled());
        assert(!(await $('#storyPlayer').isVisible()));
        fail = 'offline';
        await load();
        assert.match(await $('#storyMessage').innerText(), /OpenF1/);
        assert(!(await $('#storyPlayer').isVisible()));
        fail = 'limit';
        await load();
        assert(await $('#storyLoad').isDisabled());
        await $('#storyLoad:enabled').waitFor();
        fail = 'empty';
        await load();
        assert(!(await $('#storyPlayer').isVisible()));
        fail = '';
      }
      await load();
      assert(await $('#storyPlayer').isVisible(), await $('#storyMessage').innerText());
      if (live) assert.equal(calls.length, 8);
      const n = calls.length;
      const seek = $('#storySeek'),
        position = async () => Number(await seek.inputValue());
      const driver = (i) => '[data-focus="' + i + '"]',
        node = (i) => '[data-chapter="' + i + '"]';
      assert.equal(await position(), 0);
      const g0 = await $('#storyMetric').innerText();
      assert.match(g0, /PIA/);
      assert.match(g0, lang === 'zh' ? /落后/ : /behind/i);
      assert(await $('#storyPlay').isVisible());
      await capture('start');
      const compare = async (i) => {
        const was = await position();
        if (mobile) await press(driver(i));
        else await $(driver(i)).press('Enter');
        assert.equal(await position(), was);
        assert.equal(await $(driver(i)).getAttribute('aria-pressed'), 'true');
        assert.match(await $('#storyMetric').innerText(), i ? /NOR/ : /PIA/);
      };
      await compare(1);
      assert.match(await $('#storyMetric').innerText(), lang === 'zh' ? /领先/ : /ahead/i);
      await press(node(1));
      assert.equal(await $('#storyPlayer').getAttribute('data-phase'), '3');
      await compare(0);
      assert.equal(await $('#storyPlayer').getAttribute('data-phase'), '3');
      await capture('pit');
      await press(node(1));
      assert.equal(await $('#storyPlayer').getAttribute('data-phase'), '1');
      await press('#storyPlay');
      await p.waitForFunction(() => Number(document.querySelector('#storySeek').value) > 174);
      await press('#storyPlay');
      const paused = await position();
      await compare(1);
      assert.equal(await position(), paused);
      // Exercise real range interactions, including a continuous touch drag.
      const bounds = await seek.boundingBox();
      const y = Math.floor(bounds.y + bounds.height / 2);
      const cx = (f) => Math.floor(bounds.x + bounds.width * f);
      if (mobile) {
        const client = await p.context().newCDPSession(p);
        for (const [type, f] of [
          ['touchStart', 0.28],
          ['touchMove', 0.37],
          ['touchMove', 0.49],
          ['touchEnd', 0],
        ])
          await client.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: f ? [{ x: cx(f), y }] : [],
          });
      } else {
        await p.mouse.move(cx(0.3), y);
        await p.mouse.down();
        await p.mouse.move(cx(0.49), y, { steps: 6 });
        await p.mouse.up();
      }
      await p.waitForFunction(() => document.querySelector('#storyPlayer').dataset.phase === '2');
      assert.match(await $('#storyMetric').innerText(), lang === 'zh' ? /暂/ : /temporary/i);
      await capture('provisional');
      await seek.press('ArrowRight');
      await press(node(2));
      assert.equal(await $('#storyPlayer').getAttribute('data-phase'), '5');
      await compare(0);
      await capture('result');
      const output = [g0, await $('#storyMetric').innerText(), await $('#storyStops').innerText()];
      console.log(output.map((t) => t.replaceAll('\n', ' ')).join(' / '));
      if (!live) {
        assert.match(output[0], /0\.670/);
        assert.match(output[1], /1\.000/);
        assert.match(output[2], /22\.210/);
      }
      await seek.press('End');
      assert.equal(await position(), 599);
      await press('#storyPlay');
      await p.waitForFunction(() => Number(document.querySelector('#storySeek').value) < 90);
      await press('#storyPlay');
      await press('#storyReplay');
      await p.waitForFunction(() => Number(document.querySelector('#storySeek').value) > 1);
      await press('#storyPlay');
      assert(await $('#pop').evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
      if (process.argv.includes('--playthrough')) {
        await press('#storyReplay');
        const begin = Date.now();
        await p.waitForFunction(
          () =>
            document.querySelector('#storyPlayer').dataset.playing === 'false' &&
            document.querySelector('#storySeek').value === '599',
          null,
          { timeout: 35000 }
        );
        assert(Math.abs(Date.now() - begin - 25000) < 1500);
        console.log('Full playback', Date.now() - begin, 'ms');
      }
      if (save) {
        for (const [s, file] of [
          ['#storySrt', 'story.srt'],
          ['#storySave', 'story.mp4'],
        ]) {
          const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 155000 }), press(s)]);
          assert(dl.suggestedFilename().endsWith(file.slice(-4)));
          await dl.saveAs(resolve(folder, file));
        }
      }
      assert.equal(calls.length, n);
      if (!live) {
        await press('#storyReplay');
        await p.waitForFunction(
          () => document.querySelector('#storyPlayer').dataset.playing === 'true'
        );
      }
      await press('#close');
      await $('#pop').waitFor({ state: 'hidden' });
      assert.deepEqual(errors, []);
      console.log(
        'PASS',
        mobile ? 'touch' : 'keyboard',
        lang,
        live ? 'anonymous archive' : 'synthetic / retry',
        calls.length,
        'requests'
      );
    } catch (e) {
      await capture('error');
      console.error(errors, await $('#storyMessage').allTextContents(), calls);
      throw e;
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
