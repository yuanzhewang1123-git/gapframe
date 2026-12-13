const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync, mkdirSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const evidence = process.env.GF_PROOF || resolve(__dirname, '../tmp/field');
const base = process.env.GF_EDITOR || pathToFileURL(resolve(__dirname, '../index.html')).href;
(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--mute-audio', ...(process.env.FLAT ? ['--disable-webgl'] : [])],
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 1480, height: 940 },
      reducedMotion: 'reduce',
      acceptDownloads: true,
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (/^(file:|data:|blob:)/.test(r.url())) return;
      if (!base.startsWith('https:') || new URL(r.url()).origin !== new URL(base).origin)
        errors.push(r.url());
    });
    mkdirSync(evidence, { recursive: true });
    const $ = (s) => p.locator(s),
      click = async (s) => $(s).click(),
      text = async (s) => $(s).innerText();
    p.setDefaultTimeout(18000);
    const shot = async (name) =>
      p.screenshot({ path: join(evidence, name + '.png'), animations: 'disabled' });
    const save = async (s) => {
      const [d] = await Promise.all([p.waitForEvent('download'), click(s)]);
      return readFileSync(await d.path());
    };
    const load = async (s, files) => {
      const [f] = await Promise.all([p.waitForEvent('filechooser'), click(s)]);
      await f.setFiles(files);
    };
    const home = async (query) => {
      await p.goto(base + '?' + query);
      await $('#loading').waitFor({ state: 'hidden' });
    };
    const pause = async () => {
      if (['暂停', 'Pause'].includes(await $('#play').getAttribute('title'))) await click('#play');
    };
    await home('lang=zh&open=analysis');
    assert.equal(await $('#fieldDesk').count(), 1);
    assert.equal(await $('[data-topic=pit]').getAttribute('aria-pressed'), 'true');
    assert.equal(await $('[data-case]').count(), 2);
    assert.match(await text('#fieldProof'), /2.30/);
    assert.match(await text('#fieldProof'), /24.300/);
    assert.match(await text('.clockFooter'), /停车和通行用时均相同/);
    await $('[data-case]').last().click();
    assert.match(await text('.clockFooter'), /过站慢 1\.000 s（停车慢 1\.000 s，通行用时相同）/);
    await $('[data-case]').first().click();
    assert(
      await $('[data-case]')
        .first()
        .evaluate((n) => n.scrollHeight <= n.clientHeight + 1),
      'clipped race title'
    );
    assert.equal(await $('#shotPreview').count(), 1);
    assert.match(await text('#allStops'), /16/);
    await click('#fieldClear');
    await $('input[data-pick]').last().check();
    await click('#allStops');
    assert.equal(await $('#pitRows tr').count(), 16);
    await $('#stopSort').selectOption('pitMs');
    assert.match(await text('#pitRows'), /25\.300/);
    await $('#stopHero').selectOption('SOL');
    assert.equal(await $('#pitRows tr').count(), 2);
    await click('#returnField');
    assert.equal(await $('input[data-pick]:checked').count(), 1);
    assert(await $('input[data-pick]').last().isChecked());
    await click('#fieldReset');
    await click('#previewToggle');
    await p.waitForFunction(() => Number(document.querySelector('#previewProgress')?.value) > 1);
    await click('#previewToggle');
    await shot('synthetic');
    const json = await save('#getField');
    assert.equal(JSON.parse(json).format, 'gapframe-race-v1');
    const sheet = await save('#eventCSV');
    assert.match(sheet.toString(), /SOL,RIV/);
    await click('[data-topic=offset]');
    assert(await $('#fieldPlay').isDisabled());
    assert.match(await text('.cycleGrid'), /再次对齐/);
    await click('[data-topic=exchange]');
    assert.equal(await $('[data-case]').count(), 1);
    assert.match(await text('#fieldProof'), /换位/);
    await click('#fieldPlay');
    await pause();
    assert.match(await text('#result'), /SKY.*[\s\S]*L5/);
    assert.equal(await $('#segments button').count(), 2);
    assert.equal(await $('[data-value=move]').count(), 0);
    await click('#scout');
    await $('#fieldDesk').waitFor();
    await click('[data-topic=duel]');
    assert.match(await text('#fieldProof'), /连续/);
    await click('#fieldPlay');
    await pause();
    assert.match(await text('#result'), /最小过线差/);
    await click('#scout');
    await $('#fieldDesk').waitFor();
    await click('[data-topic=pass]');
    assert.match(await text('#fieldProof'), /随后/);
    await click('[data-topic=review]');
    assert(await $('#fieldPlay').isDisabled());
    await click('[data-topic=pit]');
    await click('#compareStops');
    await pause();
    assert.equal(await $('.slot').count(), 2);
    await $('.slot').nth(1).click();
    await pause();
    assert.match(await text('#result'), /0.400/);
    assert.match(await text('#pitClocks'), /3.30/);
    await click('#project');
    const buffer = await save('#saveFile');
    const plan = JSON.parse(buffer);
    const tag = await $('meta[name=gapframe-version]').getAttribute('content');
    assert.equal(plan.editorVersion, tag);
    assert.match(tag, /^v\d+\.\d+\.\d+$/);
    assert.equal(plan.list[1].stops[0].lane, 25300);
    await click('#project');
    delete plan.editorVersion;
    await load('#openFile', {
      name: 'legacy.gfd.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(plan)),
    });
    await p.waitForFunction(() => !document.querySelector('#pop').open);
    assert.equal(await $('.slot').count(), 2);
    await click('#scout');
    await $('#fieldDesk').waitFor();
    await load('#fieldLoad', { name: 'second.race.json', mimeType: 'application/json', buffer: json });
    await p.waitForFunction(() => document.querySelector('#fieldDesk')?.dataset.source === 'local');
    await shot('imported');
    await click('#fieldBack');
    await click('#resumeField');
    await $('#fieldDesk').waitFor();
    assert.equal(await $('#fieldDesk').getAttribute('data-source'), 'local');
    const clockCsv =
      'session,lap,driver,elapsed_s,pit,pit_loss_s,flag,pass_on,stationary_s,pit_lane_s\n' +
      [
        'TEST,1,SOL,91.2,0,,G,,,',
        'TEST,1,RIV,90,0,,G,,,',
        'TEST,2,SOL,201.2,1,,G,,3.3,25.3',
        'TEST,2,RIV,180,0,,G,,,',
        'TEST,3,SOL,290.4,0,,G,,,',
        'TEST,3,RIV,290,1,,G,,2.3,24.3',
        'TEST,4,SOL,380.4,0,,G,,,',
        'TEST,4,RIV,380,0,,G,,,',
      ].join('\n');
    await load('#fieldLoad', {
      name: 'clocks.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(clockCsv),
    });
    await p.waitForFunction(() => document.querySelector('.fieldBanner h3')?.textContent === 'TEST');
    assert.match(await text('#fieldProof'), /25\.300/);
    assert.match(await text('#fieldProof'), /0\.400/);
    const noClocks = clockCsv
      .replace(',stationary_s,pit_lane_s', '')
      .split('\n')
      .map((r) => r.split(',').slice(0, 8).join(','))
      .join('\n')
      .replaceAll('TEST', 'PARTIAL');
    await load('#fieldLoad', {
      name: 'missing.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(noClocks),
    });
    await p.waitForFunction(() => document.querySelector('.fieldBanner h3')?.textContent === 'PARTIAL');
    await click('#fieldPlay');
    await pause();
    await click('#editClocks');
    await $('#lane0').pressSequentially('25.3');
    await $('#lane1').focus();
    await $('#lane1').pressSequentially('24.3');
    assert.match(await text('#clockEstimate'), /0\.400/);
    await click('#saveClocks');
    assert.match(await text('#result'), /0\.400/);
    await click('#scout');
    await $('#fieldDesk').waitFor();
    await load('#fieldLoad', { name: 'again.race.json', mimeType: 'application/json', buffer: json });
    await p.waitForFunction(() =>
      document.querySelector('.fieldBanner h3')?.textContent?.includes('Dusk')
    );
    for (const width of [1060, 780, 390, 320]) {
      await p.setViewportSize({ width, height: 850 });
      for (const topic of ['pit', 'offset', 'duel']) {
        await click('[data-topic=' + topic + ']');
        assert(await $('#pop').evaluate((n) => n.scrollWidth <= n.clientWidth + 1), width + ' ' + topic);
      }
      await click('[data-topic=pit]');
      await shot('width-' + width);
    }
    await p.setViewportSize({ width: 1480, height: 940 });
    await home('lang=en&open=analysis');
    await shot('english');
    await click('#fieldPlay');
    await pause();
    assert.equal(await $('.slot').count(), 1);
    await home('lang=zh&open=pit&outcome=loss&play=0');
    assert.match(await text('#result'), /0.400/);
    await click('#editClocks');
    await $('#box0').fill('2.30');
    await $('#box0').press('Tab');
    assert.equal(Number(await $('#lane0').inputValue()), 24.3);
    await click('#saveClocks');
    assert.match(await text('#result'), /0.600/);
    await shot('manual');
    await click('#showLoss');
    await pause();
    assert.match(await text('#result'), /0.400/);
    await click('#showWin');
    await pause();
    assert.match(await text('#result'), /0.600/);
    for (const lang of ['zh', 'en']) {
      await home('lang=' + lang + '&open=script&input=clocks');
      assert.equal(await $('#suggest span').count(), 1);
      await click('#generate');
      await pause();
      assert.match(await text('#pitClocks'), /25\.300/);
      assert.match(await text('#result'), /0\.400/);
    }
    await home('lang=en&open=analysis&table=stops');
    assert.equal(await $('#pitRows tr').count(), 16);
    await home('lang=en&open=scan');
    await click('#study');
    await $('#fieldDesk').waitFor();
    assert.deepEqual(errors, []);
    console.log(
      'PASS timing desk, verdict filters, evidence, import, review exclusions, project reload, service edit, bilingual layouts and pit comparison.'
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.stack?.slice(0, 1300));
  process.exitCode = 1;
});
