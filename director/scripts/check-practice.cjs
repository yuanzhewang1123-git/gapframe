// Use the same visible entry point as a visitor. The file version draws its
// own fictional recording. The Pages build should fetch just that example.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { mkdirSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const live = process.env.GAPFRAME_URL;
const address = live || pathToFileURL(resolve(__dirname, '../../index.html')).href;
const proof = resolve(process.env.PROOF || 'tmp/try-video');
const tall = process.argv.includes('--tall');
const en = process.argv.includes('--en');
const quick = process.argv.includes('--quick');
const pcm = process.argv.includes('--pcm');

(async () => {
  mkdirSync(proof, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  try {
    const p = await browser.newPage({
      viewport: tall ? { width: 390, height: 844 } : { width: 1414, height: 932 },
      isMobile: tall,
      hasTouch: tall,
      acceptDownloads: true,
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(18000);
    const errors = [],
      requests = [];
    if (pcm)
      await p.addInitScript(() => {
        Object.defineProperty(globalThis, 'AudioEncoder', { value: undefined });
      });
    p.on('pageerror', (e) => errors.push(String(e)));
    p.on('request', (r) => {
      const u = new URL(r.url());
      if (u.protocol.startsWith('http')) {
        if (!live || u.origin !== new URL(live).origin || r.method() !== 'GET')
          errors.push('Unexpected network request ' + u.host);
        requests.push(u.pathname);
      }
    });
    const $ = (s) => p.locator(s),
      press = async (s) => (tall ? $(s).tap() : $(s).click());
    const shoot = (name) => p.screenshot({ path: resolve(proof, name + '.png') });
    const download = async (s, name) => {
      const [file] = await Promise.all([p.waitForEvent('download'), press(s)]);
      const path = resolve(proof, name);
      await file.saveAs(path);
      return path;
    };
    try {
      await p.goto(address + '?lang=' + (en ? 'en' : 'zh'), { timeout: 65000 });
      await press('#cutLink');
      await $('#cutDemo').waitFor({ timeout: 60000 });
      assert(!requests.some((u) => u.endsWith('simulated.mp4')));
      await shoot('intro');
      await press('#cutDemo');
      await $('#cutSource, #cutError:not([hidden])').first().waitFor({ timeout: 630000 });
      assert(await $('#cutSource').isVisible(), await $('#cutError').textContent());
      if (live)
        assert.equal(requests.filter((u) => u.endsWith('Gapframe-Sprint-simulated.mp4')).length, 1);
      await p.waitForFunction(() => document.querySelector('#cutSource').readyState >= 2);
      assert.equal(await $('#cutOffset').inputValue(), '00:00:08.000');
      assert.equal(await $('[data-cut]').count(), 4);
      assert.equal(await $('[data-cut]:checked').count(), 0);
      assert.equal(await $('#cutPace').inputValue(), 'steady');
      assert(await $('#cutBuild').isDisabled());
      await press('#cutTotals');
      await press('#cutAuto');
      assert.equal(await $('[data-cut]:checked').count(), 3);
      await shoot('selection');
      await press('#cutClear');
      for (const topic of ['under', 'exchange']) {
        await press('[data-cat="' + topic + '"]');
        assert.equal(await $('[data-cut]').count(), 1);
        await press('[data-cut]');
        await press('[data-inspect]');
        await p.waitForFunction(() => !document.querySelector('#cutSource').seeking);
        await shoot(topic);
        await press('#cutTotals');
      }
      await press('[data-cat="all"]');
      assert.equal(await $('[data-cut]:checked').count(), 2);
      const ids = await p.locator('#cutDesk [id]').evaluateAll((els) => els.map((el) => el.id));
      assert.equal(ids.length, new Set(ids).size);
      await press('#cutOptions');
      if (tall) await $('#cutRatio').selectOption('tall');
      if (quick) await $('#cutQuality').selectOption('quick');
      assert.equal(await $('#cutTimeline .motion').count(), 2);
      assert.equal(await $('#cutTimeline .cutChip').count(), 7);
      await shoot('timeline');
      await press('#cutBuild');
      await $('#cutResult, #cutError:not([hidden])').first().waitFor({ timeout: 320000 });
      assert(await $('#cutResult').isVisible(), await $('#cutError').textContent());
      const plan = JSON.parse(readFileSync(await download('#cutList', 'timeline.json'), 'utf8'));
      const srt = readFileSync(await download('#cutSrt', 'film.srt'), 'utf8');
      assert(!/blob:|https?:|file:|\.mp4/i.test(JSON.stringify(plan)));
      assert.deepEqual(
        plan.blocks.map((b) => (b.type === 'animation' ? b.kind : b.sourceMs)),
        [16000, 'exchange', 35000, 38000, 51000, 'pit', 69000]
      );
      assert(
        srt.split('\n\n').filter((line) => line.includes(en ? 'Simulated' : '模拟赛')).length >= 7
      );
      await download('#cutSave', 'film.' + (pcm ? 'mov' : 'mp4'));
      if (!pcm) {
        await p.waitForFunction(() => document.querySelector('#cutResult').readyState >= 2);
        assert(Math.abs((await $('#cutResult').evaluate((v) => v.duration)) - plan.frames / 24) < 0.05);
        for (const i of [0, 1, 4, 5, 6]) {
          await press('#cutChapters [data-block="' + i + '"]');
          assert(
            await $('#cutResult').evaluate((v) => v.paused),
            'Seeking a paused cut keeps it paused'
          );
          await p.waitForFunction((f) => {
            const v = document.querySelector('#cutResult');
            return !v.seeking && Math.abs(v.currentTime - f / 24) < 0.65;
          }, plan.blocks[i].outputFrame);
        }
      }
      assert(!(await $('#cutError').isVisible()), 'No alert while changing chapters');
      assert(
        await $('#cutChapters [data-block]').evaluateAll((nodes) =>
          nodes.every((n) => n.scrollWidth <= n.clientWidth + 1 && n.scrollHeight <= n.clientHeight + 1)
        ),
        'Chapters remain readable'
      );
      if (!pcm)
        assert.equal(await $('#cutChapters [aria-current="true"]').getAttribute('data-block'), '6');
      await shoot('out');
      await press('#cutAdjust');
      assert.equal(await $('[data-cut]:checked').count(), 2);
      await press('#cutRemove');
      assert.equal(await $('#cutSource').count(), 0);
      assert.deepEqual(errors, []);
      console.log(
        'PASS sample from gallery, two picks, preview and export',
        plan.frames,
        'frames',
        tall ? 'portrait' : 'landscape',
        pcm ? 'PCM' : 'AAC'
      );
    } catch (e) {
      console.error(await $('#cutError').allTextContents(), errors);
      await shoot('error');
      throw e;
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
