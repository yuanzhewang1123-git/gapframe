const { chromium } = require('playwright'),
  { resolve } = require('node:path'),
  { pathToFileURL } = require('node:url'),
  fs = require('node:fs');
(async () => {
  const { bundle } = await import('../source/bundle.mjs');
  await bundle('proof', false);
  for (const folder of ['output/films', 'output/stills']) fs.mkdirSync(folder, { recursive: true });
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  try {
    const p = await b.newPage({ acceptDownloads: true });
    p.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 430));
    });
    p.on('pageerror', (e) => console.log(e.message.slice(0, 600)));
    await p.goto(pathToFileURL(resolve('tmp/render.html')).href);
    await p.waitForFunction(() => window.go || window.err);
    if (await p.evaluate(() => window.err)) throw Error(await p.evaluate(() => window.err));
    let entries = JSON.parse(fs.readFileSync(process.argv[2] || 'scripts/examples.json', 'utf8'));
    for (const [file, list, options] of entries) {
      const shot = options?.p !== undefined;
      const item = p.waitForEvent('download', { timeout: 600000 });
      const r = await p.evaluate(
        async ([l, o, f]) => window.exportProof(l, o, f),
        [list, options, shot ? 'film-png' : 'film']
      );
      let download = await item;
      const base = (file.startsWith('tmp/') ? '' : 'output/' + (shot ? 'stills/' : 'films/')) + file;
      const ext = download.suggestedFilename().split('.').at(-1);
      await download.saveAs(base + '.' + ext);
      if (r.srt) fs.writeFileSync(base + '.srt', r.srt);
      delete r.srt;
      console.log(file, r);
      await download.delete();
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
