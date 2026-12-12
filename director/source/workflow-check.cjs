// Integration checks run only against the freshly bundled local editor.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const dir = process.env.PROOF || 'tmp/creator';
  fs.mkdirSync(dir, { recursive: true });
  const url = pathToFileURL(resolve('output/Gapframe-Director.html')).href;
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  const warnings = [];
  try {
    const p = await browser.newPage({
      viewport: { width: 1456, height: 920 },
      acceptDownloads: true,
      reducedMotion: 'reduce',
    });
    p.on('pageerror', (e) => {
      console.log(e.message);
      warnings.push(e.message);
    });
    p.on('request', (r) => {
      if (!/^(blob:|data:|file:)/.test(r.url())) warnings.push(r.url());
    });
    p.setDefaultTimeout(11000);
    const $ = (q) => p.locator(q),
      click = (q) => $(q).click(),
      get = (q) => $(q).innerText(),
      attr = (q, a) => $(q).getAttribute(a);
    const home = async () => {
      await p.goto(url);
      await $('#loading').waitFor({ state: 'hidden' });
    };
    const pause = async () => {
      if ((await attr('#play', 'title')) === '暂停') await click('#play');
    };
    const input = async (q, files) => {
      let event = p.waitForEvent('filechooser');
      await click(q);
      let picker = await event;
      await picker.setFiles(files);
    };
    const screen = (name) => p.screenshot({ path: join(dir, name + '.png') });
    const seek = (f) =>
      $('#seek').evaluate((el, v) => {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, f);
    const take = async (q, name) => {
      let event = p.waitForEvent('download', { timeout: 240000 });
      await click(q);
      let d = await event;
      let actual = d.suggestedFilename();
      await d.saveAs(join(dir, name));
      await d.delete();
      return actual;
    };
    const select = (key, value) => $('[data-value=' + key + ']').selectOption(value);
    const getProject = async (name) => {
      await click('#project');
      await take('#saveFile', name);
      return JSON.parse(fs.readFileSync(join(dir, name)));
    };
    const movie = async (name, o = {}) => {
      await click('#export');
      await select('asset', o.type || 'film');
      if (o.caps) await $('#expCap').check();
      if (o.small) await select('quality', 'std');
      const file = await take('#render', name);
      console.log(name, file, fs.statSync(join(dir, name)).size);
      return file;
    };
    await home();
    await p.evaluate(() => {
      const data = new DataTransfer();
      data.setData('text/plain', '银车被红车反超，最终红车以38毫秒冲线。');
      document.body.dispatchEvent(
        new ClipboardEvent('paste', { bubbles: true, clipboardData: data, cancelable: true })
      );
    });
    await $('#suggest').waitFor();
    assert.equal(await $('#suggest span').count(), 2);
    await click('#close');
    await p.evaluate(() => {
      const d = new DataTransfer();
      d.items.add(
        new File(['第 11 圈，SOL 晚停一圈。\n最后 SOL 领先 RIV 40 毫秒冲线。'], 'voice.txt', {
          type: 'text/plain',
        })
      );
      document.body.dispatchEvent(
        new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })
      );
    });
    await $('#suggest').waitFor();
    assert.match(await get('#suggest'), /延后停站/);
    await click('#close');
    await click('#scout');
    await select('budget', '15');
    assert.match(await get('#totalReel'), /3 .*15 s/);
    await click('#clearList');
    assert(await $('#raceAll').isDisabled());
    await click('#autoPick');
    await select('hero', 'SOL');
    assert.match(await get('#totalReel'), /2 .*15 s/);
    await click('#onlyConfirmed');
    assert.match(await get('#totalReel'), /1 .*6 s/);
    await select('hero', '');
    assert.match(await get('#totalReel'), /2 .*12 s/);
    const base = fs.readFileSync('source/samples/harbor.csv', 'utf8');
    const other = base.replaceAll('BAY,', 'DELTA,').replace('G,ARO', 'G,');
    await input('#loadCSV', [
      { name: 'race1.csv', mimeType: 'text/csv', buffer: Buffer.from(base) },
      { name: 'race2.csv', mimeType: 'text/csv', buffer: Buffer.from(other) },
    ]);
    await $('[data-value=chooseRace]').waitFor();
    await select('chooseRace', '1');
    assert.equal(await $('#completeRace').isChecked(), false);
    assert.match(await get('#totalReel'), /2 .*22 s/);
    await click('#completeRace');
    assert.match(await get('#totalReel'), /3 .*28 s/);
    assert.equal(await $('#results input:disabled').count(), 2);
    await select('chooseRace', '0');
    assert.match(await get('#totalReel'), /3 .*28 s/);
    await click('#completeRace');
    assert.match(await get('#totalReel'), /4 .*34 s/);
    await select('chooseRace', '1');
    assert(await $('#completeRace').isChecked());
    await click('#csvDemo');
    await select('budget', '15');
    await screen('fifteen');
    await click('[data-found="1"]');
    await click('#scanBack');
    assert.match(await get('#totalReel'), /3 .*15 s/);
    await click('#raceAll');
    await pause();
    const h = await getProject('short.gfd.json');
    assert.deepEqual(
      h.list.map((s) => s.kind),
      ['pass', 'over', 'finish']
    );
    assert.equal(
      h.list.reduce((t, s) => t + s.frames, 0),
      360
    );
    if (process.env.RECORD) {
      await movie('short.mp4');
      await movie('short.srt', { type: 'srt' });
    }
    await click('#script');
    const narration = fs.readFileSync('source/samples/last-lap.txt', 'utf8');
    await $('#raw').fill(narration);
    assert.equal(await $('#suggest span').count(), 3);
    await screen('script');
    await click('#generate');
    await pause();
    assert.equal(Number(await attr('#seek', 'max')), 407);
    await seek(120 + 83);
    await screen('actual-editor');
    await click('#words summary');
    if (process.env.VOICE) {
      await input('#voiceChoice', resolve(process.env.VOICE));
      await $('#voiceinfo').waitFor();
      await p.waitForFunction(() => document.querySelector('#voiceinfo').innerText.includes('17s'));
      await click('#fitVoice');
      assert.equal(await attr('#seek', 'max'), '407');
      await seek(120 + 85);
      await screen('narration');
    }
    const script = await getProject('script.gfd.json');
    assert.deepEqual(
      script.list.map((s) => s.kind),
      ['bend', 'pass', 'finish']
    );
    assert.equal(script.list[2].gap, 38);
    assert(!JSON.stringify(script).includes('private-test'));
    if (process.env.RECORD) {
      await movie('script.mp4');
      await movie('script.srt', { type: 'srt' });
    }
    await seek(191);
    await select('move', 'held');
    await pause();
    assert.match(await get('#result'), /守住/);
    assert(await $('#captionWarning').isVisible());
    assert.match(await $('#caption').inputValue(), /完成超越/);
    await click('#regenerate');
    assert(!(await $('#captionWarning').isVisible()));
    assert.match(await $('#caption').inputValue(), /守住/);
    await select('move', 'level');
    await pause();
    assert.match(await get('#result'), /并排/);
    if (!(await $('#advanced').evaluate((d) => d.open))) await click('#advanced summary');
    const code = async (i, n) => {
      let el = $('[data-code="' + i + '"]');
      await el.fill(n);
      await el.press('Tab');
    };
    await code(0, 'max');
    await code(1, 'acr');
    const after = await getProject('edited.gfd.json');
    assert.deepEqual(after.list[1].names, ['MAX', 'ACR']);
    await click('#project');
    await input('#openFile', join(dir, 'edited.gfd.json'));
    await $('#pop').waitFor({ state: 'hidden' });
    await pause();
    await seek(188);
    assert.equal(await $('[data-value=move]').inputValue(), 'level');
    assert.equal(await $('[data-code="0"]').inputValue(), 'MAX');
    await click('#script');
    await $('#raw').fill('红车落后 1.2 秒，使用 Undercut，追回 1.8 秒。');
    await click('#generate');
    await pause();
    assert.match(await get('#result'), /0.600/);
    await click('#scout');
    await input('#loadCSV', {
      name: 'bad.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('bad\nprivate'),
    });
    await $('#modalMessage').waitFor({ state: 'visible' });
    assert.match(await get('#modalMessage'), /载入/);
    await click('#close');
    await p.setViewportSize({ width: 360, height: 800 });
    await click('#scout');
    await screen('phone-race');
    assert(await $('#pop').evaluate((d) => d.scrollWidth <= d.clientWidth + 2));
    await click('#close');
    await click('#lang');
    await click('#scout');
    await screen('phone-race-en');
    assert(await $('#pop').evaluate((d) => d.scrollWidth <= d.clientWidth + 2));
    await click('#close');
    if (process.env.RECORD) {
      await p.setViewportSize({ width: 1280, height: 860 });
      await p.addInitScript(() => {
        Object.defineProperty(globalThis, 'AudioEncoder', { value: undefined, configurable: true });
      });
      await home();
      await click('#export');
      await click('#render');
      await click('#cancel');
      await $('#pop').waitFor({ state: 'hidden' });
      assert.match(await get('#toast'), /已取消/);
      const fallback = await movie('fallback.mov', { small: true });
      assert(fallback.endsWith('.mov'));
    }
    assert.deepEqual(warnings, []);
    console.log('PASS creator flow');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.stack?.slice(0, 1500));
  process.exitCode = 1;
});
