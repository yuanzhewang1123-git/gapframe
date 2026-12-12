// Local timing exercise. Pass an earlier, trusted studio HTML and the new build.
// Start with an empty browser process on every trial, alternating the order.
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');

// Regressing to a filter pass per light can block software Canvas for seconds.
// Exercise the actual displayed poster, including rasterization and readback.
async function softwarePoster(path) {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--disable-gpu'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 910 } });
    const start = performance.now();
    await page.goto(pathToFileURL(resolve(path)).href + '?lang=zh&style=story');
    await page.locator('#stories .story').first().waitFor({ timeout: 30000 });
    assert.equal(await page.locator('#cinematic').getAttribute('aria-pressed'), 'true');
    const painted = await page.locator('#chart').evaluate((canvas) => {
      const sample = document.createElement('canvas');
      sample.width = 64;
      sample.height = 36;
      const ctx = sample.getContext('2d');
      ctx.drawImage(canvas, 0, 0, 64, 36);
      const rgba = ctx.getImageData(0, 0, 64, 36).data;
      let count = 0;
      for (let i = 0; i < rgba.length; i += 4)
        if (rgba[i] > 100 && rgba[i] > rgba[i + 1] * 1.6) count++;
      return count;
    });
    assert.ok(painted > 20, 'Expected the red illustrated car and headline');
    const elapsed = Math.round(performance.now() - start);
    return { elapsed, browser: browser.version() };
  } finally {
    await browser.close();
  }
}

module.exports = { softwarePoster };

async function compare(before, after) {
  if (!before || !after) throw Error('Usage: node tools/poster-benchmark.cjs before.html studio.html');
  const results = [[], []];
  let version;
  for (let trial = 0; trial < 5; trial++) {
    for (const slot of trial % 2 ? [1, 0] : [0, 1]) {
      const report = await softwarePoster(slot ? after : before);
      results[slot].push(report.elapsed);
      version = report.browser;
    }
  }
  const summary = (ms) => ({ samples: ms, medianMs: [...ms].sort((a, b) => a - b)[2] });
  console.log(
    JSON.stringify(
      { browser: version, before: summary(results[0]), after: summary(results[1]) },
      null,
      2
    )
  );
}
if (require.main === module)
  compare(...process.argv.slice(2)).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
