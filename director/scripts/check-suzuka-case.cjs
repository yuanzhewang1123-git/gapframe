const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const url = pathToFileURL(resolve(__dirname, '../../index.html')).href;
const dir = resolve(__dirname, '../tmp/suzuka-case');
fs.mkdirSync(dir, { recursive: true });

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const [lang, width] of [['zh', 1366], ['en', 390], ['zh', 320], ['en', 1280]]) {
      const p = await browser.newPage({
        viewport: { width, height: 844 }, hasTouch: width < 600, isMobile: width < 600,
      });
      p.setDefaultTimeout(15000);
      const errors = [], requests = [];
      p.on('pageerror', e => { errors.push(e.message); console.error(e); });
      await p.route(/^https?:/, r => { requests.push(r.request().url()); return r.abort(); });
      const go = () => p.goto(url + '?lang=' + lang);
      const press = id => width < 600 ? p.tap(id) : p.click(id);
      const snapshot = async name => {
        await p.screenshot({ path: resolve(dir, width + '-' + name + '.png') });
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('#pop[open],#storyDesk,.caseLinks')].every(el => el.scrollWidth <= el.clientWidth + 1)), name);
      };
      async function download(id) {
        const event = p.waitForEvent('download', { timeout: 240000 });
        await press(id);
        const item = await event, path = resolve(dir, width + '-' + item.suggestedFilename());
        await item.saveAs(path);
        return path;
      }
      await go();
      await snapshot('home');
      await press('#caseWatch');
      await p.waitForSelector('#storyPlayer[data-playing=true]');
      await snapshot('watch');
      if (width === 1366 && process.argv.includes('--film')) {
        await p.waitForSelector('#storyPlayer[data-playing=false]', { timeout: 35000 });
        assert.equal(await p.inputValue('#storySeek'), '599');
      } else await press('[data-chapter="2"]');
      assert.match(await p.textContent('#storyValue'), /1\.808/);
      assert.match(await p.textContent('#storyWhy'), /0\.712/);
      await press('#storyEdit');
      await press('[data-focus="1"]');
      await p.selectOption('#caseCue', '1');
      const line = lang === 'zh' ? '第 20 圈，PIA 先停。' : 'PIA pits first on lap 20.';
      await p.fill('#caseText', line);
      await snapshot('edit');
      const project = await download('#caseSave');
      const data = JSON.parse(fs.readFileSync(project));
      assert.equal(data.focus, 1);
      assert.equal(data.captions[1], line);
      await go();
      await press('#caseEdit');
      await p.waitForSelector('#caseForm');
      await p.setInputFiles('#caseFile', project);
      await p.waitForFunction(line => document.querySelector('#storyCaption').textContent === line, line);
      assert.equal(await p.getAttribute('[data-focus="1"]', 'aria-pressed'), 'true');
      assert.equal(await p.inputValue('#storySeek'), '84');
      const srt = fs.readFileSync(await download('#storySrt'), 'utf8');
      assert(srt.includes(line) && srt.includes('00:00:25,000') && srt.includes('OpenF1'));
      assert.equal(srt.match(/-->/g).length, 6);
      if (width === 1366 && process.argv.includes('--film')) {
        const file = await download('#storySave');
        await p.goto(pathToFileURL(file).href);
        const info = await p.evaluate(async () => {
          const v = document.querySelector('video');
          v.muted = true;
          await v.play();
          await new Promise((ok, fail) => { v.onended = ok; v.onerror = fail; });
          return [v.duration, v.videoWidth, v.videoHeight, v.getVideoPlaybackQuality().totalVideoFrames];
        });
        console.log(file, info);
        assert(Math.abs(info[0] - 25) < .1 && info[1] === 1920 && info[2] === 1080 && info[3] >= 599);
      }
      assert.deepEqual(requests, []);
      await go();
      await press('#japanLink');
      await press('#storyLoad');
      await p.waitForSelector('#storyLoad:not([hidden])');
      assert(requests.some(u => u.includes('api.openf1.org')));
      await press('#storyOffline');
      await p.waitForSelector('#storyPlayer[data-playing=true]');
      assert.match(await p.textContent('#storyValue'), /2\.520/);
      assert.deepEqual(errors, []);
      await p.close();
      console.log('PASS', lang, width);
    }
  } finally { await browser.close(); }
})();
