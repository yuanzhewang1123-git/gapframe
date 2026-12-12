// Optional integration suite. Requires the Playwright dev tool and desktop Chrome.
// All pages and files are local. No HTTP server or live data source is involved.
const { chromium } = require('playwright');
const { softwarePoster } = require('./poster-benchmark.cjs');
const { pathToFileURL } = require('node:url');
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');

async function check(browser) {
  const app = pathToFileURL(resolve(__dirname, '../index.html')).href;
  const page = await browser.newPage({ viewport: { width: 1400, height: 910 } });
  page.setDefaultTimeout(6500);
  const errors = [],
    requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('request', (r) => {
    if (!/^(file|data|blob):/.test(r.url())) requests.push(r.url());
  });
  const $ = (s) => page.locator(s);
  const click = (s) => $(s).click();
  const fill = (s, value) => $(s).fill(value);
  const text = (s) => $(s).innerText();
  const goto = async (search = '') => {
    await page.goto(app + search);
    await $('.story').first().waitFor();
  };
  const noOverflow = async () => {
    const excess = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.equal(excess, 0, 'Horizontal overflow at ' + page.viewportSize().width + 'px');
  };
  const upload = (s, name, mimeType, content) =>
    $(s).setInputFiles({ name, mimeType, buffer: Buffer.from(content) });
  const getFile = async (selector, pattern) => {
    const [result] = await Promise.all([
      page.waitForEvent('download', { timeout: 45000 }),
      click(selector),
    ]);
    assert.match(result.suggestedFilename(), pattern);
    const body = await readFile(await result.path());
    await result.delete();
    return body;
  };
  await goto('?style=chart');
  assert.equal(await $('#technical').getAttribute('aria-pressed'), 'true');
  assert.equal(await $('#races option').count(), 3);
  assert.match(await text('#mode'), /Fictional/);
  assert.match(await text('#formula'), /\(\+0\.812\) − \(−0\.376\) = \+1\.188/);
  await click('#raw summary');
  assert.equal(await $('#records tr.selected').count(), 2);
  assert.equal(await $('#records tr').count(), 11);
  await click('#raw summary');
  await click('#play');
  await page.waitForFunction(() => Number(document.querySelector('#scrub').value) < 3);
  await click('#play');
  await click('#scrub');
  await click('#article');
  assert.match(await text('#lines'), /1.188s/);
  await click('#voice');
  await click('#edit');
  await fill('#line1', 'SOL had a 9.999s advantage.');
  assert.match(await text('#editWarning'), /9.999/);
  await fill('#line1', 'A 1.188s swing for SOL.');
  await fill('#headline', 'A reversal for SOL');
  assert.equal(await $('#editWarning').isVisible(), false);
  await click('#editForm [type=submit]');
  assert.match(await text('#lines'), /A 1.188s swing for SOL/);
  await click('#lang');
  assert.doesNotMatch(await text('#lines'), /s swing/);
  await click('#lang');
  await $('#endLap').selectOption('10');
  assert.equal(await text('#lapInfo'), 'L38 – L47');
  assert.doesNotMatch(await text('#lines'), /s swing/);
  await $('#endLap').selectOption('11');
  assert.match(await text('#lines'), /1.188s swing/);
  const png = await getFile('#png', /16x9\.png$/);
  assert.equal(png.readUInt32BE(16), 1920);
  assert.equal(png.readUInt32BE(20), 1080);
  await click('#designTab');
  await fill('#channel', 'Field test');
  await click('[data-palette="orchid"]');
  await upload('#logo', 'mark.png', 'image/png', png);
  await $('#dropLogo').waitFor();
  await click('#burn');
  await click('#tall');
  await click('#styleOverlay');
  const alpha = await $('#overlayCanvas').evaluate((canvas) => {
    const ctx = canvas.getContext('2d');
    return [ctx.getImageData(500, 500, 1, 1).data[3], ctx.getImageData(500, 1325, 1, 1).data[3]];
  });
  assert.equal(alpha[0], 0);
  assert.ok(alpha[1] > 220);
  const layer = await getFile('#getLayer', /overlay\.png$/);
  assert.equal(layer.readUInt32BE(16), 1080);
  assert.equal(layer.readUInt32BE(20), 1920);
  const cut = await getFile('#saveDraft', /\.gapframe\.json$/);
  assert.equal(JSON.parse(cut).style.channel, 'Field test');
  assert.doesNotMatch(cut.toString(), /base64|mark\.png|data:image/);
  await goto('?lang=zh');
  assert.match(await text('#mode'), /模拟/);
  await click('#openImport');
  await click('#kindCut');
  await upload('#csv', 'cut.json', 'application/json', cut);
  await click('#load');
  await $('#import').waitFor({ state: 'hidden' });
  assert.match(await text('#lines'), /1.188s swing/);
  assert.match(await text('#stories'), /A reversal for SOL/);
  assert.match(await text('#format'), /1080 × 1920/);
  await click('#designTab');
  assert.equal(await $('#channel').inputValue(), 'Field test');
  assert.equal(await $('#dropLogo').isVisible(), false);
  assert.equal(await $('#burn').isChecked(), true);
  assert.equal(await $('#palettes [aria-pressed=true]').getAttribute('data-palette'), 'orchid');
  await click('#storyTab');
  const srt = (await getFile('#srt', /\.srt$/)).toString();
  assert.match(srt, /1\.188s swing/);
  assert.equal(srt.match(/ --> /g).length, 3);
  assert.match(srt, /00:00:15,000/);
  const source = (await getFile('#brief', /\.md$/)).toString();
  assert.match(source, /Selected crossings/);
  assert.match(source, /1\.188s swing/);
  assert.match(source, /L46 \| −0\.376/);
  await click('#pack');
  await $('#withVideo').uncheck();
  const kit = await getFile('#getPack', /\.zip$/);
  assert.equal(kit.readUInt32LE(0), 0x04034b50);
  assert.equal(kit.readUInt16LE(kit.length - 12), 4);
  for (const name of ['chart.png', 'overlay.png', 'captions.srt', 'notes.md'])
    assert.ok(kit.includes(name));
  assert.ok(!kit.includes('clip.mp4'));
  await click('#edit');
  await click('#resetCopy');
  assert.doesNotMatch(await text('#lines'), /s swing/);
  await click('#help');
  await click('#tryRace');
  assert.equal(await $('#pitches button').count(), 3);
  const feed = await getFile('#exampleRace', /race\.json$/);
  await click('#pitches button:nth-child(2)');
  assert.match(await text('#pair'), /KAI/);
  assert.match(await text('#formula'), /0\.179/);
  await click('#openFinder');
  await click('#importRace');
  await upload('#csv', 'bad.json', 'application/json', '[]');
  await click('#load');
  await $('#error').filter({ hasText: 'Invalid' }).waitFor();
  const record = JSON.parse(feed);
  record.control.push({ session_key: 105, lap_number: 10, message: 'CAR 27 LAP DELETED' });
  await upload('#csv', 'demo.json', 'application/json', JSON.stringify(record));
  await click('#load');
  await click('#pitches button:first-child');
  assert.match(await text('#mode'), /Estimate/);
  assert.match(await text('#note'), /deletion/);
  assert.match((await getFile('#brief', /\.md$/)).toString(), /deletion/);
  await click('#openImport');
  await upload('#csv', 'bad.csv', 'text/csv', 'lap,gap_s\n1,2\n3,1\n4,-2');
  await click('#load');
  await $('#error').filter({ hasText: 'Check lap' }).waitFor();
  await fill('#inputName', '<span>Local</span>');
  await fill('#source', '[Demo](untrusted)');
  await fill('#sourceURL', 'https://example.org/test#page=4');
  await $('#csv').setInputFiles(resolve(__dirname, '../samples/ridge.csv'));
  await click('#load');
  await $('#import').waitFor({ state: 'hidden' });
  assert.equal(await $('#event span').count(), 0);
  assert.match(await text('#event'), /<span>/);
  assert.match(await text('#formula'), /7.676/);
  const md = (await getFile('#brief', /\.md$/)).toString();
  assert.match(md, /https:\/\/example.org\/test#page=4/);
  assert.ok(md.includes('\\[Demo\\]\\(untrusted\\)'));
  await goto('?lang=zh&sample=cape&view=portrait&theme=day');
  assert.equal(await text('#event'), '海角挑战赛');
  assert.match(await text('#format'), /1080 × 1920/);
  assert.equal(await $('#races option').count(), 3);
  console.log(
    'Local file imports, story edits, chart, overlay, captions, source notes, kit and project round trip passed.'
  );
  await goto('?lang=zh');
  assert.equal(await $('#cinematic').getAttribute('aria-pressed'), 'true');
  assert.match(await text('#lines'), /银车领先红车 0.376 秒/);
  assert.equal(await $('#teamA').inputValue(), 'sf26');
  assert.equal(await $('#teamB').inputValue(), 'w17');
  await click('#chart');
  await page.waitForFunction(() => +document.querySelector('#scrub').value < 3);
  await click('#play');
  await click('#edit');
  await fill('#headline', '第 10 圈，红车来到前面');
  assert.match(await text('#editWarning'), /L10/);
  await fill('#headline', '只用一圈，红车来到前面');
  assert.equal(await $('#editWarning').isVisible(), false);
  await click('#editForm [type=submit]');
  await click('#technical');
  assert.doesNotMatch(await text('#stories'), /来到前面/);
  assert.match(await text('#lines'), /SOL/);
  await click('#cinematic');
  assert.match(await text('#stories'), /来到前面/);
  await click('#designTab');
  await $('#teamA').selectOption('mcl40');
  await click('#swapCars');
  assert.equal(await $('#teamA').inputValue(), 'w17');
  assert.equal(await $('#teamB').inputValue(), 'mcl40');
  await $('#teamA').selectOption('mcl40');
  assert.equal(await $('#teamB').inputValue(), 'w17');
  await click('#storyTab');
  assert.doesNotMatch(await text('#stories'), /来到前面/);
  assert.match(await text('#lines'), /橙车比银车快了 1.188 秒/);
  await click('#designTab');
  await click('[data-palette=signal]');
  assert.ok(await $('#swapCars').isDisabled());
  await click('#storyTab');
  assert.match(await text('#lines'), /绿车比蓝车快了/);
  await click('#designTab');
  await click('#resetLook');
  await click('#storyTab');
  assert.match(await text('#stories'), /来到前面/);
  await click('#tall');
  const currentCut = await getFile('#saveDraft', /story.*9x16\.gapframe\.json$/);
  assert.equal(JSON.parse(currentCut).style.presentation, 'story');
  assert.equal(JSON.parse(currentCut).style.palette, 'sf26-w17');
  await goto('?style=chart');
  await click('#openImport');
  await click('#kindCut');
  await upload('#csv', 'story.json', 'application/json', currentCut);
  await click('#load');
  await $('#import').waitFor({ state: 'hidden' });
  assert.equal(await $('#cinematic').getAttribute('aria-pressed'), 'true');
  assert.match(await text('#stories'), /来到前面/);
  assert.equal(await $('#tall').getAttribute('aria-pressed'), 'true');
  await click('#pack');
  await $('#withVideo').uncheck();
  const storyKit = await getFile('#getPack', /\.zip$/);
  for (const name of ['poster.png', 'overlay.png', 'captions.srt', 'notes.md'])
    assert.ok(storyKit.includes(name));
  assert.ok(!storyKit.includes('chart.png'));
  const audienceNotes = (await getFile('#brief', /\.md$/)).toString();
  assert.match(audienceNotes, /车距仅示意/);
  assert.match(audienceNotes, /SF-26/);
  assert.match(audienceNotes, /0.376/);
  // Exercise each camera in both orientations, including rendered captions.
  await click('#designTab');
  await click('#burn');
  const frameId = () =>
    $('#chart').evaluate((canvas) => {
      const small = document.createElement('canvas');
      small.width = 42;
      small.height = 24;
      small.getContext('2d').drawImage(canvas, 0, 0, 42, 24);
      return small.toDataURL();
    });
  for (const id of ['#wide', '#tall']) {
    await click(id);
    const before = await frameId();
    const shots = new Set();
    for (const seconds of [2, 7.5, 12, 15]) {
      await $('#scrub').evaluate((range, t) => {
        range.value = String(t);
        range.dispatchEvent(new Event('input'));
      }, seconds);
      shots.add(await frameId());
    }
    assert.equal(shots.size, 4);
    assert.equal(await frameId(), before);
  }
  await click('#theme');
  await click('#storyTab');
  await click('#openImport');
  await upload('#csv', 'tie.csv', 'text/csv', 'lap,gap_s\n1,0\n2,0\n3,0');
  await click('#load');
  await $('#import').waitFor({ state: 'hidden' });
  assert.match(await text('#lines'), /计时相同/);
  assert.doesNotMatch(await text('#lines'), /反超/);
  console.log('Story export, car selection, cut restoration, camera changes and ties passed.');
  await goto();
  let views = 0;
  for (const style of ['#technical', '#cinematic']) {
    await click(style);
    for (let i = 0; i < 3; i++) {
      await $('#races').selectOption(String(i));
      for (let l = 0; l < 2; l++) {
        await click('#lang');
        for (const n of [0, 1, 2]) {
          await $('#intervals button').nth(n).click();
          for (const m of [0, 1, 2]) {
            await $('#stories button').nth(m).click();
            for (const format of ['#tall', '#wide']) {
              await click(format);
              assert.doesNotMatch(await text('#lines'), /undefined|NaN/);
              assert.equal(await $('#draftStatus').isVisible(), false);
              assert.equal(await $('.cue').count(), 3);
              views++;
            }
          }
        }
      }
    }
  }
  assert.equal(views, 216);
  for (const width of [1540, 1200, 1050, 940, 820, 720, 580, 435, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 840 });
    for (const lang of [1, 2]) {
      await click('#lang');
      await noOverflow();
      await click('#designTab');
      await noOverflow();
      await click('#storyTab');
      await click('#tall');
      await noOverflow();
      await click('#wide');
    }
  }
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log(
    'Checked 216 story and chart views, 11 viewport widths and both languages with no external requests or page errors.'
  );
}
(async () => {
  const { elapsed } = await softwarePoster(resolve(__dirname, '../index.html'));
  console.log('Software Canvas poster visible in ' + elapsed + ' ms.');
  assert.ok(elapsed < 4000, 'Software Canvas first frame blocked the UI for ' + elapsed + ' ms');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    await check(browser);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
