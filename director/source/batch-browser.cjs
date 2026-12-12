const { chromium } = require('playwright'),
  fs = require('node:fs'),
  { resolve, join } = require('node:path'),
  { pathToFileURL } = require('node:url'),
  assert = require('node:assert/strict');
const out = process.env.PROOF || 'tmp/batch';
const url = pathToFileURL(resolve('output/Gapframe-Director.html')).href;
fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  try {
    const p = await b.newPage({
        acceptDownloads: true,
        viewport: { width: 1360, height: 950 },
        reducedMotion: 'reduce',
      }),
      errors = [],
      downloads = [];
    const el = (s) => p.locator(s),
      click = (s) => el(s).click(),
      select = (s, v) => el(s).selectOption(v),
      text = (s) => el(s).innerText(),
      shot = (n) => p.screenshot({ path: join(out, n + '.png') });
    p.setDefaultTimeout(11000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('download', (d) => downloads.push(d.suggestedFilename()));
    p.on('request', (r) => {
      if (!/^(file|blob|data):/.test(r.url())) errors.push(r.url());
    });
    const render = async (name) => {
      let evt = p.waitForEvent('download', { timeout: 180000 });
      await click('#batchRender');
      let d = await evt;
      assert.equal(d.suggestedFilename(), 'Gapframe-batch.zip');
      await d.saveAs(join(out, name + '.zip'));
      await d.delete();
      const raw = fs.readFileSync(join(out, name + '.zip'));
      assert.equal(raw.toString('ascii', 0, 2), 'PK');
      return raw;
    };
    await p.goto(url + '?open=batch');
    await el('#batchRender').waitFor();
    assert.match(await text('#batchSummary'), /2 \/ 2 .*30/);
    await shot('batch');
    await select('#batchDriver', 'SOL');
    assert.match(await text('#batchSummary'), /1 \/ 2/);
    assert.match(await text('#batchRows'), /跳过/);
    await select('#batchDriver', '');
    await click('#batchConfirmed');
    assert.match(await text('#batchSummary'), /24/);
    await click('#batchConfirmed');
    await click('#batchRender');
    await click('#batchCancel');
    await p.waitForFunction(() => !document.querySelector('#batchRender').disabled);
    assert.match(await text('#batchStatus'), /已取消/);
    assert.equal(downloads.length, 0);
    if (process.env.RECORD) {
      const raw = await render('two-races');
      assert.equal(raw.readUInt16LE(raw.length - 12), 9);
      for (const r of ['BAY', 'RIDGE']) {
        assert(raw.includes(Buffer.from(r + '.gfd.json')));
        assert(raw.includes(Buffer.from(r + '.srt')));
        assert(raw.includes(Buffer.from(r + '.mp4')) || raw.includes(Buffer.from(r + '.mov')));
      }
      assert.equal(await el('#batchProgress').getAttribute('value'), '100');
      await shot('complete');
    }
    await click('#batchCancel');
    await el('#results').waitFor();
    const base = fs.readFileSync('source/samples/harbor.csv'),
      ridge = fs.readFileSync('source/samples/ridge.csv');
    const files = Array.from({ length: 24 }, (_, i) => ({
      name: 'sample' + i + '.csv',
      mimeType: 'text/csv',
      buffer: i === 0 ? ridge : base,
    }));
    const choose = p.waitForEvent('filechooser');
    await click('#loadCSV');
    await (await choose).setFiles(files);
    await el('#completeRace').waitFor();
    await click('#openBatch');
    await el('#batchRender').waitFor();
    assert(await el('#batchRender').isDisabled());
    assert(await el('#batchWarning').isVisible());
    assert.match(await text('#batchRows'), /未检查终点/);
    await click('#batchComplete');
    await select('#batchMode', 'project');
    const data = await render('season');
    assert.equal(data.readUInt16LE(data.length - 12), 73);
    assert(data.includes(Buffer.from('BAY-23.gfd.json')));
    assert(!data.includes(Buffer.from('BAY-23.mp4')));
    await shot('season');
    await click('#batchCancel');
    await click('#close');
    for (let width of [320, 375, 600, 930, 1300]) {
      await p.setViewportSize({ width, height: 780 });
      await p.goto(url + '?open=batch&lang=en');
      await el('#batchRender').waitFor();
      assert(await el('#pop').evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
      if (width === 375) await shot('mobile');
    }
    assert.deepEqual(errors, []);
    console.log(
      'PASS batch selection, cancellation, ZIP, 24 races and five widths. Files:',
      downloads.length
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.stack?.slice(0, 1800));
  process.exitCode = 1;
});
