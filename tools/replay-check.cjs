// Optional desktop check. A real H.264 encoder and FFmpeg must be available.
// Every input is one of the built-in synthetic examples. No remote requests.
const { chromium } = require('playwright');
const { spawnSync } = require('node:child_process');
const { mkdtemp, rm, readFile } = require('node:fs/promises');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');

const cuts = [
  ['bay', 46, -376, 'zh', 'landscape', 'sf26-w17', 'night'],
  ['bay', 47, 812, 'zh', 'portrait', 'sf26-w17', 'night'],
  ['ridge', 61, 771, 'en', 'landscape', 'mcl40-w17', 'day'],
  ['bay', 46, -376, 'en', 'portrait', 'sf26-mcl40', 'night'],
  ['bay', 47, 812, 'zh', 'landscape', 'orchid', 'day'],
  ['cape', 50, 238, 'en', 'portrait', 'arctic', 'day'],
];
function decode(file, ...options) {
  const run = spawnSync(
    process.env.FFMPEG || 'ffmpeg',
    ['-nostdin', '-hide_banner', '-xerror', '-i', file, ...options],
    { maxBuffer: 16 * 1024 * 1024 }
  );
  if (run.error) throw run.error;
  if (run.status !== 0) throw Error(run.stderr.toString());
  return { log: run.stderr.toString(), data: run.stdout };
}
async function inspect(page, folder, cut) {
  const [sample, replay, gap, lang, view, palette, theme] = cut;
  const query = new URLSearchParams({ sample, replay, lang, view, palette, theme });
  const app = pathToFileURL(resolve(__dirname, '../studio.html'));
  await page.goto(app.href + '?' + query);
  await page.locator('#replay').waitFor({ timeout: 12000 });
  const stem = join(folder, [sample, replay, lang, view, palette].join('-'));
  const getFile = async (id, extension) => {
    const download = page.waitForEvent('download', { timeout: 45000 });
    await page.locator(id).click();
    const item = await download;
    const file = stem + '.' + extension;
    assert.ok(
      item.suggestedFilename().endsWith('L' + replay + '-' + Math.abs(gap) + 'ms.' + extension)
    );
    await item.saveAs(file);
    await item.delete();
    return file;
  };
  assert.equal(await page.locator('#gateMovie').isEnabled(), true, 'H.264 encoder unavailable');
  const wave = await readFile(await getFile('#gateWave', 'wav'));
  const movie = await getFile('#gateMovie', 'mov');
  assert.equal(await page.locator('#gateLap').inputValue(), String(replay));
  assert.equal(await page.locator('#replay').isVisible(), true);
  assert.equal(wave.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wave.readUInt32LE(24), 48000);
  assert.equal(wave.readUInt16LE(22), 1);
  assert.equal(wave.readUInt16LE(34), 16);
  const { data: pcm, log } = decode(
    movie,
    '-map',
    '0:a:0',
    '-c:a',
    'pcm_s16le',
    '-f',
    's16le',
    'pipe:1'
  );
  assert.match(log, /Audio: pcm_s16le.*48000 Hz, mono/);
  assert.match(log, /Video: h264/);
  const shape = view === 'portrait' ? '1080x1920' : '1920x1080';
  assert.ok(log.includes(shape));
  assert.ok(pcm.equals(wave.subarray(44)), 'Audio differs between WAV and decoded MOV.');
  const { crossingPlan, crossingPCM } = await import('../src/replay.mjs');
  const rate = Number(log.match(/\b(24|48) fps\b/)?.[1]);
  const plan = crossingPlan(gap, rate);
  assert.ok(
    pcm.equals(Buffer.from(crossingPCM(plan))),
    'Decoded audio does not match the signed crossing.'
  );
  const { data: result } = decode(movie, '-map', '0:v:0', '-progress', 'pipe:1', '-f', 'null', '-');
  const frames = [...result.toString().matchAll(/^frame=(\d+)$/gm)].at(-1)?.[1];
  assert.equal(Number(frames), plan.frames);
  assert.equal(Number(frames) * 48000, (pcm.length / 2) * rate);
  console.log(
    sample,
    'L' + replay,
    shape,
    rate + 'fps',
    frames + ' frames',
    pcm.length / 2 + ' matching samples'
  );
  return rate;
}
(async () => {
  const keep = process.argv.includes('--keep');
  const folder = await mkdtemp(join(tmpdir(), 'gapframe-replays-'));
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const faults = [];
    page.on('request', (r) => {
      if (!/^(file|data|blob):/.test(r.url())) faults.push('External request');
    });
    page.on('pageerror', (e) => faults.push(e.message));
    for (const cut of cuts) await inspect(page, folder, cut);
    // Simulate a browser that only advertises the 24 fps profile. Still run the
    // platform encoder and decode the actual video and PCM with FFmpeg.
    await page.addInitScript(() => {
      const probe = VideoEncoder.isConfigSupported.bind(VideoEncoder);
      VideoEncoder.isConfigSupported = (config) =>
        config.framerate === 48 ? Promise.resolve({ supported: false, config }) : probe(config);
    });
    assert.equal(await inspect(page, folder, cuts[0]), 24);
    assert.deepEqual(faults, []);
  } finally {
    await browser.close();
    if (keep) console.log('Saved to', folder);
    else await rm(folder, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
