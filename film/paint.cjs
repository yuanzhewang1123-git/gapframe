// Produce transparent title frames from the same manifest as the sound mix.
// Run via build.py. The current directory is an isolated output directory.
const { chromium } = require('playwright');
const { join } = require('node:path');
const { readFile, writeFile, mkdir } = require('node:fs/promises');

async function main() {
  const plan = JSON.parse(await readFile('plan.json', 'utf8'));
  const [width, height] = plan.size;
  const scripts = ['titles.js', 'phone.js'];
  const graphics = (
    await Promise.all(scripts.map((name) => readFile(join(__dirname, name), 'utf8')))
  ).join('\n');
  const selected = process.argv.slice(2).map(Number);
  const frames = selected.length ? selected : plan.frames.map((f) => f.n);
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu'] });
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent('<!doctype html><meta charset="utf-8"><script>' + graphics + '</script>');
    for (const lang of ['zh', 'en']) {
      const folder = 'type-' + lang;
      await mkdir(folder, { recursive: true });
      await page.evaluate(
        (data) => {
          window.drawPlate = titleStudio(data.plan, data.lang);
        },
        { plan, lang }
      );
      for (const n of frames) {
        const bytes = Buffer.from(await page.evaluate((i) => window.drawPlate(i), n), 'base64');
        if (bytes.readUInt32BE(16) !== width || bytes.readUInt32BE(20) !== height)
          throw Error('Bad frame shape');
        await writeFile(join(folder, String(n).padStart(4, '0') + '.png'), bytes);
        if (!selected.length && n % 120 === 119) console.log(lang, n + 1, 'title frames');
      }
    }
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
