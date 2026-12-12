// Release check for the direct, shareable 15s exports. FFmpeg compares
// decoded audio to the original waveform independently of the browser.
const { chromium } = require('playwright');
const { spawnSync } = require('node:child_process');
const { mkdtemp, rm, readFile } = require('node:fs/promises');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');

function decode(file, ...args) {
  const r = spawnSync(
    process.env.FFMPEG || 'ffmpeg',
    ['-nostdin', '-hide_banner', '-xerror', '-i', file, ...args],
    { maxBuffer: 12 * 1024 * 1024 }
  );
  if (r.error) throw r.error;
  assert.equal(r.status, 0, r.stderr.toString());
  return [r.stdout, r.stderr.toString()];
}
async function run(folder) {
  const { measurePriming } = await import('../src/aac.mjs');
  const { studioMix, storyClock } = await import('../src/soundtrack.mjs');
  const source = studioMix(
    storyClock([{ point: { lap: 46, gap: -376 } }, null, { point: { lap: 47, gap: 812 } }])
  ).mix;
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  const app = pathToFileURL(resolve(__dirname, '../studio.html'));
  try {
    for (const mode of ['auto', 'pcm', 'error']) {
      const p = await browser.newPage();
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('request', (r) => {
        if (!/^(blob|file|data):/.test(r.url())) errors.push(r.url());
      });
      if (mode === 'pcm')
        await p.addInitScript(() => {
          window.AudioEncoder = undefined;
        });
      if (mode === 'error')
        await p.addInitScript(() => {
          window.AudioEncoder = class {
            static async isConfigSupported() {
              return { supported: true };
            }
            configure() {
              throw Error('Synthetic codec failure');
            }
            close() {}
          };
        });
      for (const [lang, view] of mode === 'auto'
        ? [
            ['zh', 'landscape'],
            ['en', 'portrait'],
          ]
        : [['en', 'landscape']]) {
        const url = new URL(app);
        url.search = new URLSearchParams({ lang, view, sound: 'on' });
        await p.goto(url.href);
        await p.locator('.story').first().waitFor();
        assert.equal(await p.locator('#mixToggle').getAttribute('aria-pressed'), 'true');
        const wait = p.waitForEvent('download', { timeout: 60000 });
        await p.locator('#mp4').click();
        const item = await wait;
        const name = item.suggestedFilename(),
          aac = name.endsWith('.mp4');
        if (mode !== 'auto') assert.ok(name.endsWith('.mov'));
        else if (process.argv.includes('--require-aac'))
          assert(aac, 'AAC requested but no MP4 was written');
        const file = join(folder, mode + '-' + name);
        await item.saveAs(file);
        await item.delete();
        const raw = await readFile(file);
        assert(raw.indexOf('moov') < raw.indexOf('mdat'));
        const [v, meta] = decode(file, '-map', '0:v:0', '-progress', 'pipe:1', '-f', 'null', '-');
        assert.equal([...v.toString().matchAll(/^frame=(\d+)$/gm)].at(-1)?.[1], '360');
        assert.match(meta, /24 fps/);
        assert(meta.includes(view === 'portrait' ? '1080x1920' : '1920x1080'));
        let note;
        if (aac) {
          assert.match(meta, /Audio: aac .*48000 Hz, mono/);
          assert(raw.includes('elst') && raw.includes('mp4a') && raw.includes('roll'));
          const [audio] = decode(file, '-map', '0:a:0', '-f', 'f32le', '-');
          assert(audio.length >= 720000 * 4 && audio.length < 721024 * 4);
          const samples = new Float32Array(audio.buffer, audio.byteOffset, audio.byteLength / 4);
          // Add 128 samples before measuring to detect an early signal too.
          const pad = new Float32Array(samples.length + 128);
          pad.set(samples, 128);
          const delta = measurePriming(new Int16Array(source.buffer), pad) - 128;
          assert(Math.abs(delta) <= 2, 'Unexpected residual delay of ' + delta + ' samples');
          note =
            'AAC, edit ' + raw.readUInt32BE(raw.indexOf('elst') + 16) + ' samples, residual ' + delta;
        } else {
          const [audio] = decode(file, '-map', '0:a:0', '-f', 's16le', '-');
          assert(audio.equals(Buffer.from(source)));
          note = 'PCM matches all 720000 samples';
        }
        console.log(mode, lang, view, '360 frames', note);
        assert.deepEqual(errors, []);
      }
      await p.close();
    }
  } finally {
    await browser.close();
  }
}
(async () => {
  const folder = await mkdtemp(join(tmpdir(), 'gapframe-sound-'));
  try {
    await run(folder);
  } finally {
    if (process.argv.includes('--keep')) console.log(folder);
    else await rm(folder, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
