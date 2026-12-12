/**
 * Run from project root with node source/regression.cjs.
 * No route may leave the local build. All generated artifacts stay in this folder.
 */
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const { resolve, join } = require('node:path');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');

(async () => {
  const app = resolve(__dirname, '../output/Gapframe-Director.html');
  const hash = createHash('sha256').update(readFileSync(app)).digest('hex');
  const results = join(__dirname, '../tmp/regression', hash.slice(0, 12));
  mkdirSync(results, { recursive: true });
  const summary = [];
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  console.log('Gapframe Director SHA-256', hash);
  async function check(name, body) {
    const page = await browser.newPage({
      acceptDownloads: true,
      reducedMotion: 'reduce',
      viewport: name === 'caption' ? { width: 375, height: 667 } : { width: 1320, height: 880 },
    });
    const alerts = [];
    page.on('pageerror', (e) => alerts.push(e.message));
    await page.route(/^https?:\/\//, (r) => {
      alerts.push('network request');
      return r.abort();
    });
    page.setDefaultTimeout(5000);
    const q = (s) => page.locator(s);
    const click = (s) => q(s).click();
    const pause = async () => {
      if (['暂停', 'Pause'].includes(await q('#play').getAttribute('title'))) await click('#play');
    };
    const setValue = async (s, v) => {
      const el = q(s);
      await el.fill(String(v));
      await el.press('Tab');
    };
    const number = (key, v) => setValue('input[type=number][data-value=' + key + ']', v);
    const get = async (selector, filename) => {
      const wait = page.waitForEvent('download', { timeout: 10000 });
      await click(selector);
      const d = await wait;
      const file = join(results, filename);
      await d.saveAs(file);
      await d.delete();
      return readFileSync(file, 'utf8');
    };
    const saveProject = async (file) => {
      await click('#project');
      return JSON.parse(await get('#saveFile', file + '.gfd.json'));
    };
    const loadProject = async (file) => {
      await click('#project');
      const chooser = page.waitForEvent('filechooser');
      await click('#openFile');
      await (await chooser).setFiles(join(results, file + '.gfd.json'));
      await q('#pop').waitFor({ state: 'hidden' });
      await pause();
    };
    const shot = (file) => page.screenshot({ path: join(results, file + '.png') });
    try {
      await page.goto(pathToFileURL(app).href + '?play=0&lang=zh');
      await q('#loading').waitFor({ state: 'hidden' });
      await q('#templates [data-kind=chase]').waitFor();
      await body({ page, q, click, pause, number, setValue, get, saveProject, loadProject, shot });
      assert.deepEqual(alerts, []);
      summary.push({ name, status: 'PASS' });
      console.log('PASS', name);
    } catch (err) {
      await shot('fail-' + name).catch(() => {});
      const problem = err.message.split('\n').slice(0, 13).join('\n');
      summary.push({ name, status: 'FAIL', problem });
      console.log('FAIL', name, problem);
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
  try {
    await check('caption', async ({ q, click, pause, number, get, saveProject, loadProject, shot }) => {
      const original = '红车落后1.2秒，尝试 undercut，追回1.8秒。';
      await click('#script');
      await q('#raw').fill(original);
      await click('#generate');
      await pause();
      await number('gain', 0.9);
      assert.match(await q('#result').innerText(), /0\.300/);
      assert.equal(await q('#caption').inputValue(), original);
      await saveProject('dirty');
      await loadProject('dirty');
      assert.equal(await q('#caption').inputValue(), original);
      await click('#export');
      await q('[data-value=asset]').selectOption('srt');
      await shot('caption-choice');
      assert.equal(
        await q('#updateCaptions').count(),
        1,
        'No #updateCaptions option after parameter change'
      );
      assert(await q('#updateCaptions').isVisible(), 'Update captions not visible');
      assert(await q('#updateCaptions').isChecked(), 'Expected updated captions by default');
      const adjusted = await get('#render', 'corrected.srt');
      assert.doesNotMatch(adjusted, /1\.8/, 'Export still uses the old gain');
      assert.match(adjusted, /0\.(?:30*|90*)/, 'Export missing revised deficit or gain');
      assert.equal(await q('#caption').inputValue(), original, 'Export overwrote authored text');
      await click('#export');
      await q('[data-value=asset]').selectOption('srt');
      await q('#updateCaptions').uncheck();
      const authored = await get('#render', 'authored.srt');
      assert(authored.includes(original), 'Opting out did not preserve the exact original line');
      const final = await saveProject('post-export');
      assert.equal(final.list[0].caption, original);
      assert.equal(final.list[0].gain, 900);
      assert.equal(final.list[0].captionDirty, true, 'Export discarded the edit warning');
    });
    await check('metres', async ({ q, click, pause, number, saveProject, loadProject }) => {
      const observed = [];
      for (const kind of ['chase', 'bend']) {
        await click('#templates [data-kind=' + kind + ']');
        await pause();
        await number('initial', 10.5);
        await number('closing', 6.7);
        const saved = await saveProject(kind);
        await loadProject(kind);
        observed.push([
          saved.list[0].initial,
          saved.list[0].closing,
          Number(await q('[type=number][data-value=initial]').inputValue()),
          Number(await q('[type=number][data-value=closing]').inputValue()),
          (await q('#result').innerText()).includes('3.8'),
        ]);
      }
      assert.deepEqual(
        observed,
        Array.from({ length: 2 }, () => [10.5, 6.7, 10.5, 6.7, true])
      );
    });
    await check('driver-code', async ({ q, click, setValue, saveProject }) => {
      if (!(await q('#advanced').evaluate((d) => d.open))) await click('#advanced summary');
      const code = (index, v) => setValue('[data-code="' + index + '"]', v);
      await code(0, 'AAAA');
      await code(1, 'BETA');
      const previous = await saveProject('names');
      assert.deepEqual(previous.list[0].names, ['AAAA', 'BETA']);
      await code(1, '');
      const after = await saveProject('reset-b');
      assert.equal(after.list[0].names[0], 'AAAA', 'Clearing B also reset A');
      assert.notEqual(after.list[0].names[1], 'BETA', 'B did not return to default');
      assert.equal(after.list[0].customNames, true);
      await code(1, 'BETA');
      await code(0, '');
      const resetA = await saveProject('reset-a');
      assert.equal(resetA.list[0].names[1], 'BETA', 'Clearing A also reset B');
      assert.notEqual(resetA.list[0].names[0], 'AAAA');
    });
    await check('evidence-roundtrip', async ({ click, pause, saveProject, loadProject }) => {
      await click('#scout');
      await click('#raceAll');
      await pause();
      const before = await saveProject('race-before');
      await loadProject('race-before');
      const after = await saveProject('race-after');
      const fields = (project) =>
        project.list.map((s) => [s.kind, s.observed, s.rawFirst, s.source, s.confirmed]);
      assert.equal(before.list.length, 4);
      assert.equal(before.list[1].observed, 600);
      assert.equal(before.list[1].rawFirst, -21200);
      assert.deepEqual(
        fields(after),
        fields(before),
        'Saved and reopened projects must retain timing evidence'
      );
    });
    await check('motion-without-labels', async ({ page, click, pause, shot }) => {
      const choose = async (kind) => {
        await click('#templates button[data-kind="' + kind + '"]');
        await pause();
      };
      const read = async (frame) =>
        page.evaluate((f) => {
          const e = document.querySelector('#seek');
          e.value = f;
          e.dispatchEvent(new Event('input', { bubbles: true }));
          const c = document.querySelector('#film'),
            g = c.getContext('2d');
          const light = g.getImageData(445, 0, 390, 158).data;
          let red = 0;
          for (let i = 0; i < light.length; i += 4)
            if (light[i] > 200 && light[i + 1] < 99 && light[i + 2] < 85) red++;
          return { red, image: c.toDataURL('image/jpeg', 0.32).slice(-100000) };
        }, frame);
      await choose('under');
      await click('#withLabels');
      const a = await read(118),
        b = await read(135);
      assert.notEqual(a.image, b.image, 'The timing window must move even on a clean export');
      await shot('clean-replay');
      await choose('start');
      const lights = await read(55),
        off = await read(80);
      assert(lights.red > off.red + 2100, 'Lights must switch off even on a clean export');
      await shot('clean-start');
    });
    await check('unfinished-race', async ({ q, page, click }) => {
      await click('#scout');
      const data = readFileSync(resolve(__dirname, 'samples/harbor.csv'), 'utf8')
        .trim()
        .split('\n')
        .slice(0, 201)
        .join('\n');
      const pick = page.waitForEvent('filechooser');
      await click('#loadCSV');
      await (
        await pick
      ).setFiles({ name: 'partial.csv', mimeType: 'text/csv', buffer: Buffer.from(data) });
      await q('#completeRace').waitFor();
      assert.equal(await q('#completeRace').isChecked(), false);
      assert.doesNotMatch(await q('#results').innerText(), /冲线/);
      assert.equal(await q('#results input:checked').count(), 2);
    });
    await check('paused-srt', async ({ q, click, pause, saveProject, loadProject, get }) => {
      const data =
        '1\n00:00:00,500 --> 00:00:03,000\nFOX 超过 SOL。\n\n2\n00:00:04,000 --> 00:00:09,000\nSOL 领先 FOX 38 毫秒冲线。\n';
      await click('#script');
      await q('#raw').fill(data);
      await click('#generate');
      await pause();
      await saveProject('timed');
      await loadProject('timed');
      await click('#export');
      await q('[data-value=asset]').selectOption('srt');
      const copy = await get('#render', 'timed.srt');
      assert.equal(copy, data);
    });
    const sameBuild = hash === createHash('sha256').update(readFileSync(app)).digest('hex');
    if (!sameBuild) {
      console.log('The app changed while tests were running. Rerun on a stable build.');
      process.exitCode = 1;
    }
    writeFileSync(
      join(results, 'verification.json'),
      JSON.stringify({ hash, sameBuild, summary }, null, 2) + '\n'
    );
    console.log('Results in tmp/regression/' + hash.slice(0, 12));
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
