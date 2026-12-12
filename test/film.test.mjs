import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCSV } from '../src/model.mjs';
import { crossingPlan, crossingWave } from '../src/replay.mjs';

const data = (name) => readFileSync(new URL('../' + name, import.meta.url));
const sample = parseCSV(data('samples/bay.csv').toString());
const crossing = (lap) => sample.find((r) => r.lap === lap).gap;

test('the featured film project and isolated timing tones use the public Bay Circuit fixture', () => {
  const { event, style } = JSON.parse(data('film/bay.json'));
  assert.equal(event.provenance, 'demo');
  assert.equal(event.fromFeed, false);
  assert.deepEqual(event.rows, sample);
  assert.equal(style.palette, 'sf26-w17');
  for (const lap of [46, 47]) {
    const wanted = Buffer.from(crossingWave(crossingPlan(crossing(lap))));
    assert(data('docs/lap-' + lap + '.wav').equals(wanted), 'Edited audio for lap ' + lap);
  }
});

test('bilingual film captions cover 15s and reveal each gap only at the second tone', () => {
  const a = crossing(46),
    b = crossing(47);
  const edges = [0, 1750, 2750 + Math.abs(a), 5000, 8750, 9750 + Math.abs(b), 12500, 15000];
  const digits = (ms) => (Math.abs(ms) / 1000).toFixed(3);
  const time = (ms) => '00:00:' + digits(ms).padStart(6, '0');
  for (const lang of ['zh', 'en']) {
    const path = 'docs/one-lap-' + lang;
    const srt = data(path + '.srt')
      .toString()
      .trim()
      .split(/\r?\n\r?\n/);
    const [header, ...vtt] = data(path + '.vtt')
      .toString()
      .trim()
      .split(/\r?\n\r?\n/);
    assert.equal(header, 'WEBVTT');
    assert.equal(srt.length, edges.length - 1);
    assert.equal(vtt.length, srt.length);
    for (const [i, cue] of srt.entries()) {
      const [number, interval, ...text] = cue.split(/\r?\n/);
      assert.equal(number, String(i + 1));
      const range = time(edges[i]) + ' --> ' + time(edges[i + 1]);
      assert.equal(interval, range.replaceAll('.', ','));
      assert.equal(vtt[i].replaceAll('\r', ''), [range, ...text].join('\n'));
      assert(text.join('').trim().length > 0);
    }
    for (const [i, amount] of [
      [2, a],
      [3, b - a],
      [5, b],
    ]) {
      assert(srt[i].includes(digits(amount)));
      assert(!srt.slice(0, i).some((cue) => cue.includes(digits(amount))));
    }
  }
});

// Read only bounded ISO BMFF headers. Decoder checks remain in the optional
// release tools, so the core tests run on Node without a media installation.
function boxes(buf) {
  const list = [];
  for (let start = 0; start < buf.length; ) {
    const size = buf.readUInt32BE(start);
    assert(size >= 8 && start + size <= buf.length);
    list.push({
      type: buf.toString('ascii', start + 4, start + 8),
      body: buf.subarray(start + 8, start + size),
    });
    start += size;
  }
  return list;
}
function child(buf, type) {
  const part = boxes(buf).find((s) => s.type === type);
  assert(part, 'Missing ' + type);
  return part.body;
}
function videoInfo(name) {
  const top = data(name);
  const file = boxes(top).map((b) => b.type);
  assert(file.includes('mdat') && file.indexOf('moov') < file.indexOf('mdat'));
  const movie = child(top, 'moov');
  const header = child(movie, 'mvhd');
  assert.equal(header[0], 0);
  const length = header.readUInt32BE(16) / header.readUInt32BE(12);
  const tracks = boxes(movie).filter((b) => b.type === 'trak');
  assert.equal(tracks.length, 2);
  let frames, shape;
  for (const track of tracks) {
    const mdia = child(track.body, 'mdia');
    const hdlr = child(mdia, 'hdlr').toString('ascii', 8, 12);
    const table = child(child(mdia, 'minf'), 'stbl');
    const codec = child(table, 'stsd').toString('ascii', 12, 16);
    if (hdlr === 'vide') {
      const tkhd = child(track.body, 'tkhd');
      shape = [tkhd.readUInt32BE(tkhd.length - 8) >>> 16, tkhd.readUInt32BE(tkhd.length - 4) >>> 16];
      assert.equal(codec, 'avc1');
      frames = child(table, 'stsz').readUInt32BE(8);
    } else {
      assert.equal(hdlr, 'soun');
      assert.equal(codec, 'mp4a');
      assert.equal(child(mdia, 'mdhd').readUInt32BE(12), 48000);
      assert.equal(child(child(track.body, 'edts'), 'elst').readUInt32BE(4), 1);
    }
  }
  return { length, shape, frames };
}

test('public studio examples have an indexed sound track, correct orientation and three matching captions', () => {
  const page = data('docs/watch.html').toString();
  for (const [name, tall] of [
    ['demo', false],
    ['story-zh', false],
    ['portrait', true],
    ['portrait-zh', true],
  ]) {
    assert.deepEqual(videoInfo('docs/' + name + '.mp4'), {
      length: 15,
      shape: tall ? [1080, 1920] : [1920, 1080],
      frames: 360,
    });
    const srt = data('docs/' + (name.endsWith('-zh') ? 'story-zh' : 'demo') + '.srt')
      .toString()
      .trim()
      .split(/\r?\n\r?\n/);
    assert.equal(srt.length, 3);
    for (const [i, cue] of srt.entries()) {
      const seconds = (k) => String(k * 5).padStart(2, '0');
      const [number, time, body] = cue.split(/\r?\n/);
      assert.equal(number, '' + (i + 1));
      assert.equal(time, `00:00:${seconds(i)},000 --> 00:00:${seconds(i + 1)},000`);
      assert(page.includes(body));
    }
  }
});

test('both edited walkthroughs run for a minute and their step captions reach the last frame', () => {
  for (const suffix of ['', '-zh']) {
    const file = 'docs/walkthrough' + suffix;
    assert.deepEqual(videoInfo(file + '.mp4'), { length: 60, shape: [1664, 936], frames: 1800 });
    const captions = data(file + '.srt')
      .toString()
      .trim()
      .split(/\r?\n\r?\n/);
    let end = '00:00:00,000';
    for (const [n, block] of captions.entries()) {
      const [num, line, copy] = block.split(/\r?\n/);
      const [from, to] = line.split(' --> ');
      assert.equal(num, String(n + 1));
      assert.equal(from, end);
      assert(to > from && copy.length > 0);
      end = to;
    }
    assert.equal(end, '00:01:00,000');
  }
});

test('each language has a complete 48 fps film in both orientations', () => {
  for (const lang of ['zh', 'en']) {
    for (const tall of [false, true]) {
      const file = 'docs/one-lap-' + (tall ? 'portrait-' : '') + lang + '.mp4';
      assert.deepEqual(videoInfo(file), {
        length: 15,
        shape: tall ? [1080, 1920] : [1920, 1080],
        frames: 720,
      });
    }
  }
});
