// Local acceptance suite. Requires desktop Chrome, Playwright, and optional FFMPEG.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  { resolve, join } = require('node:path'),
  { pathToFileURL } = require('node:url'),
  { chromium } = require('playwright');
const path = process.env.PROOF || 'tmp/checked',
  url = process.env.STUDIO || pathToFileURL(resolve('output/Gapframe-Director.html')).href;
fs.mkdirSync(path, { recursive: true });
(async () => {
  const errors = [],
    traffic = [],
    b = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--mute-audio', ...(process.env.FLAT ? ['--disable-webgl'] : [])],
    });
  try {
    const p = await b.newPage({
      acceptDownloads: true,
      reducedMotion: 'reduce',
      viewport: { width: 1440, height: 920 },
    });
    p.setDefaultTimeout(8500);
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.log('PAGE ERROR', e.message);
    });
    p.on('console', (m) => {
      if (m.type() === 'error') {
        console.log('CONSOLE', m.text().slice(0, 350));
        errors.push(m.text().slice(0, 350));
      }
    });
    p.on('request', (r) => {
      if (!r.url().startsWith(url.split('?')[0]) && !/^(data|blob):/.test(r.url()))
        traffic.push(r.url());
    });
    let $ = (s) => p.locator(s),
      click = (s) => $(s).click(),
      txt = (s) => $(s).innerText(),
      shot = async (base, fullPage = false) =>
        p.screenshot({ path: join(path, base + '.png'), fullPage, animations: 'disabled' });
    const size = async (w, h) => {
      await p.setViewportSize({ width: w, height: h });
      await p.evaluate(
        () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res())))
      );
    };
    const home = async (target = url) => {
      await p.goto(target);
      await $('#loading').waitFor({ state: 'hidden' });
      assert.equal(await $('#templates button').count(), 7);
    };
    const stop = async () => {
      if (['暂停', 'Pause'].includes(await $('#play').getAttribute('title'))) await click('#play');
    };
    const seek = async (f) =>
      $('#seek').evaluate((el, value) => {
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, f);
    const num = async (k, v) => {
      let el = $('input[type=number][data-value=' + k + ']');
      await el.fill(String(v));
      await el.press('Tab');
    };
    const input = async (button, name, mime, content) => {
      const promise = p.waitForEvent('filechooser');
      await click(button);
      const picker = await promise;
      await picker.setFiles({ name, mimeType: mime, buffer: Buffer.from(content) });
    };
    const checkLayout = async () =>
      p.evaluate(() => {
        let els = [
          document.documentElement,
          ...document.querySelectorAll(
            'button,.transport,.editor,.labelrow,.subhead,.edit,.barin,.crew,.fields,.toggle,.modalhead,.race-row,.result,.layout'
          ),
        ];
        return els
          .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
          .map((el) => [
            el.className,
            el.id,
            el.textContent.slice(0, 29),
            el.scrollWidth - el.clientWidth,
          ]);
      });
    async function take(s, n) {
      const wait = p.waitForEvent('download', { timeout: 180000 });
      await click(s);
      const d = await wait,
        target = join(path, n || d.suggestedFilename());
      await d.saveAs(target);
      await d.delete();
      let buf = fs.readFileSync(target);
      assert(buf.length > 40);
      return { buf, target, name: d.suggestedFilename() };
    }
    const okPage = async () => {
      let err = await checkLayout();
      if (err.length) console.log('wide', p.viewportSize(), err);
      return err;
    };
    await home();
    console.log('Renderer', await txt('#runtime'));
    await shot('editor', true);
    const ratios = ['wide', 'tall'],
      template = ['pass', 'under', 'over', 'finish', 'bend', 'chase', 'start'],
      modes = ['night', 'day', 'ink'];
    let bad = [],
      checks = 0;
    const sweep = async () => {
      for (let width of [1440, 1280, 1024, 920, 870, 768, 460, 390, 360, 320]) {
        await size(width, width > 900 ? 850 : 844);
        let fail = await okPage();
        if (fail.length) bad.push([width, fail]);
      }
      await size(1440, 950);
    };
    if (!process.env.QUICK) {
      for (const language of ['zh', 'en']) {
        if (language === 'en') await click('#lang');
        for (const kind of template) {
          await click('#templates [data-kind=' + kind + ']');
          await stop();
          for (const mode of modes) {
            await click('[data-theme=' + mode + ']');
            for (const r of ratios) {
              await click('[data-r=' + r + ']');
              let total = Number(await $('#seek').getAttribute('max'));
              await seek(
                Math.round(
                  total *
                    (kind === 'under' || kind === 'over'
                      ? 0.286
                      : kind === 'finish'
                        ? 0.71
                        : kind === 'start'
                          ? 0.319
                          : 0.57)
                )
              );
              assert.equal(await $('canvas').count(), 1);
              assert.equal(await $('canvas').getAttribute('width'), r === 'wide' ? '1280' : '720');
              const mean = await $('#film').evaluate((c) => {
                let g = c.getContext('2d'),
                  img = g.getImageData(0, 0, c.width, c.height).data,
                  pix = [];
                for (let j = 0; j < img.length; j += 541 * 4) pix.push(img[j]);
                return Math.max(...pix) - Math.min(...pix);
              });
              assert(mean > 60, 'blank ' + [language, kind, mode, r]);
              checks++;
              if (language === 'zh' && (mode === 'night' || mode === 'ink'))
                await $('#film').screenshot({ path: join(path, [kind, mode, r].join('-') + '.png') });
            }
          }
          await click('[data-r=wide]');
          await click('[data-theme=night]');
          if (['pass', 'over', 'finish'].includes(kind)) await sweep();
        }
      }
      console.log('Template, language, format and look combinations:', checks);
      await click('#lang');
    }
    await home();
    await click('#templates [data-kind=under]');
    await stop();
    assert((await txt('#result')).includes('0.600'));
    await num('gain', 0.8);
    assert.match(await txt('#result'), /仍然落后/);
    assert.match(await txt('#result'), /0\.400/);
    await shot('failed-strategy');
    await num('gain', 1.2);
    assert.match(await txt('#result'), /并列/);
    await num('gain', 1.8);
    await click('#advanced summary');
    await num('pitAdv', -0.1);
    assert.match(await txt('#result'), /0\.500/);
    await click('#swap');
    assert.match(await txt('#result'), /银车/);
    await click('#undo');
    assert.match(await txt('#result'), /红车/);
    await click('#add');
    await click('#body [data-kind=over]');
    await stop();
    assert.equal(await $('.slot').count(), 2);
    await click('#earlier');
    assert.equal(await $('.slot[aria-current=true]').getAttribute('data-i'), '0');
    await click('#later');
    await click('#clone');
    assert.equal(await $('.slot').count(), 3);
    await click('#drop');
    assert.equal(await $('.slot').count(), 2);
    await click('#templates [data-kind=finish]');
    await stop();
    await num('gap', 0.188);
    assert.match(await txt('#result'), /188 ms/);
    await click('#project');
    const pr = await take('#saveFile', 'test.gfd.json');
    let project = JSON.parse(pr.buf);
    assert.equal(project.list.length, 2);
    assert.equal(project.list[1].gap, 188);
    await click('#project');
    await click('#fresh');
    await stop();
    assert.equal(await $('.slot').count(), 1);
    await click('#project');
    await input('#openFile', 'project.json', 'application/json', pr.buf);
    await p.waitForFunction(() => document.querySelectorAll('.slot').length === 2);
    await click('#script');
    await $('#raw').fill('最后一个弯，红车紧追银车。红车并排超过银车。红车以0.038秒冲线。');
    assert.equal(await $('#suggest span').count(), 3);
    await click('#generate');
    await stop();
    assert.equal(await $('.slot').count(), 3);
    await click('#script');
    await input(
      '#importScript',
      'local.srt',
      'application/x-subrip',
      '1\n00:00:00,000 --> 00:00:04,000\n红车超车。\n\n2\n00:00:04,000 --> 00:00:09,000\n银车领先0.038秒冲线。'
    );
    await p.waitForFunction(() => document.querySelectorAll('#suggest span').length === 2);
    await click('#generate');
    await stop();
    assert.equal(await $('#seek').getAttribute('max'), '215');
    await click('#scout');
    assert.equal(await $('.race-row').count(), 5);
    await shot('scout');
    await click('[data-found="3"]');
    assert.equal(await $('#take').count(), 0);
    await click('#scanBack');
    const templateFile = await take('#getCSV', 'import.csv');
    await input('#loadCSV', 'one.csv', 'text/csv', templateFile.buf);
    await p.waitForFunction(() => document.querySelector('#body').innerText.includes('本机导入'));
    await click('[data-found="1"]');
    await shot('evidence');
    await click('#take');
    await stop();
    assert.equal(await $('.slot').count(), 1);
    await click('#scout');
    await click('#csvDemo');
    await click('#raceAll');
    await stop();
    assert.equal(await $('.slot').count(), 4);
    await seek(6 * 24 + 75);
    await shot('race-under', true);
    assert.match(await txt('#result'), /0\.600/);
    await seek(18 * 24 + 12);
    assert.match(await txt('#result'), /0\.450/);
    await seek(32 * 24);
    assert.match(await txt('#result'), /38 ms/);
    const png = await take('#freeze', 'online-frame.png');
    assert.equal(png.buf.readUInt32BE(16), 1920);
    assert.equal(png.buf.readUInt32BE(20), 1080);
    await click('#export');
    await $('[data-value=asset]').selectOption('srt');
    const srt = await take('#render', 'race.srt');
    assert.equal(srt.buf.toString().split('-->').length, 13);
    assert.match(srt.buf.toString(), /00:00:34,000/);
    await click('#export');
    await $('[data-value=asset]').selectOption('png');
    const boards = await take('#render', 'boards.zip');
    assert.equal(boards.buf.toString('ascii', 0, 2), 'PK');
    if (process.env.RECORD) {
      await click('#export');
      await $('[data-value=asset]').selectOption('kit');
      let zip = await take('#render', 'race-kit.zip');
      console.log('Race ZIP:', zip.buf.length);
      await click('#script');
      await click('#example');
      await click('#generate');
      await stop();
      await click('[data-r=tall]');
      await click('#lang');
      await click('#export');
      await $('#expSound').uncheck();
      let v = await take('#render', 'no-audio.mp4');
      console.log('Silent portrait:', v.buf.length);
    }
    await size(390, 844);
    await home();
    await shot('phone');
    await click('#templates [data-kind=under]');
    await stop();
    await seek(76);
    await shot('phone-under');
    await p.evaluate(() => window.scrollTo(0, 680));
    await shot('phone-controls');
    console.log(
      'Layout errors:',
      JSON.stringify(bad).slice(0, 800),
      'Unexpected network',
      traffic.length,
      'Page errors',
      errors.length
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(traffic, []);
    assert.deepEqual(bad, []);
    console.log('PASS', process.env.FLAT ? 'fallback' : '3D');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.stack?.slice(0, 1550));
  process.exitCode = 1;
});
