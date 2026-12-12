import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  fps,
  preset,
  parseScript,
  shotFor,
  parseSrt,
  makeScript,
  readRace,
  makeWeekend,
  scanRace,
  strategic,
  finishPlan,
  framesAt,
  locate,
  constrain,
  keys,
  formatSrt,
} from './events.mjs';
import {
  shortlist,
  makeReel,
  retime,
  formatCaptions,
  cues,
  subtitleAt,
  sourceNotes,
} from './director.mjs';
import { animState, camAt } from './motion.mjs';
import { mixSound, hz, wave } from './sound.mjs';
const sample = makeWeekend(),
  race = scanRace(readRace(sample)),
  cut = makeReel(shortlist(race));
test('correct actors, outcomes and reaction times in local commentary', () => {
  for (const line of ['银车被红车反超', 'Silver was overtaken by Red.', '红车超越银车'])
    assert.deepEqual(shotFor(line).skins, ['sf26', 'w17']);
  for (const line of ['红车没能完成超车', '红车尝试超车，但银车守住了。', 'Red failed to pass Silver.'])
    assert.equal(shotFor(line).move, 'held');
  assert.equal(shotFor('银车和橙车并排').move, 'level');
  assert.equal(shotFor('银车惜败红车，差 38 毫秒冲线').winner, 1);
  assert.equal(shotFor('橙车和银车同时冲线').gap, 0);
  assert.equal(shotFor('银车发车反应 181 ms，红车反应 0.150 秒').reactB, 150);
  assert.equal(shotFor('天空很蓝').unmatched, true);
  assert.equal(shotFor('红车咬住银车，从12米追到6.5米').closing, 6.5);
});
test('a paragraph can produce several shots without fragmenting one pit window', () => {
  const r = parseScript(
    '第 37 圈，橙车先完成超车，银车尝试 undercut，原本落后1.2秒，追回了1.8秒，最终红车以38毫秒冲线。'
  );
  assert.deepEqual(
    r.map((x) => x.kind),
    ['pass', 'under', 'finish']
  );
  assert.equal(strategic(r[1]).after, 600);
  assert.equal(r[2].gap, 38);
  assert.equal(shotFor('红车晚停两圈，先前落后2秒，最终仍落后0.3秒').gain, 1700);
  assert.equal(shotFor('红车早停，追回了1.8秒').numberSource, 'illustrative');
  assert.equal(shotFor('红车提前两圈进站，追回了1.7秒').stint, 2);
  assert.equal(shotFor('Red gains 0.4s in the undercut.').gain, 400);
  assert.equal(
    shotFor('Red was 0.9s behind and stayed out for one more lap, gaining 1.35s.').kind,
    'over'
  );
  assert.equal(shotFor('红车落后银车 1.2 秒，提前一圈换胎，随后领先 0.5 秒。').gain, 1700);
  assert.equal(shotFor('红车在直道上逐渐逼近银车。').kind, 'chase');
  assert.equal(
    parseScript('最后一个弯，红车咬住银车。\n红车在右侧完成超车。\n红车以 0.038 秒冲线。').length,
    3
  );
  assert.throws(() => parseScript('过线。'.repeat(25)));
});
test('sample CSV and auto selection are reproducible across input order and duration limits', () => {
  assert.equal(readFileSync(new URL('./samples/harbor.csv', import.meta.url), 'utf8'), sample);
  const [h, ...rows] = sample.trim().split('\n');
  assert.deepEqual(scanRace(readRace([h, ...rows.reverse()].join('\n'))), race);
  for (const [seconds, expected] of [
    [15, 15],
    [30, 30],
    [60, 34],
    [180, 34],
  ]) {
    const a = makeReel(shortlist(race, { seconds }), seconds);
    assert(!a.some((s) => s.kind === 'review'));
    assert.equal(framesAt(a), expected * fps);
    assert.deepEqual(
      [...a].sort((a, b) => a.lap - b.lap),
      a
    );
  }
  assert.deepEqual(
    shortlist(race, { onlyConfirmed: true }).map((s) => s.kind),
    ['pass', 'finish']
  );
  assert.deepEqual(
    shortlist(race, { driver: 'SOL' }).map((s) => s.kind),
    ['under', 'finish']
  );
  assert.equal(shortlist(race, { driver: 'LUX' }).length, 0);
  assert.throws(() => makeReel(cut, 15));
  assert.equal(makeScript(cut[0]).includes('侧'), false);
  assert.match(sourceNotes(cut), /推测/);
  assert.deepEqual(cut[1].skins, cut[3].skins);
});
test('the scanner preserves net timing when pit loss values differ or are absent', () => {
  const original = readRace(sample);
  for (const [loss, cost, net, known] of [
    [19800, 200, 1600, true],
    [null, 0, 1800, false],
    [20550, -550, 2350, true],
  ]) {
    const u = scanRace(original.map((r) => (r.car === 'SOL' && r.lap === 19 ? { ...r, loss } : r))).find(
      (s) => s.kind === 'under'
    );
    assert.equal(u.pitAdv, cost);
    assert.equal(u.gain, net);
    assert.equal(u.lossKnown, known);
    assert.equal(strategic(u).after, 600);
  }
  for (const flag of ['SC', 'Y', 'VSC', 'RED', 'PEN', 'UNK']) {
    assert(
      !scanRace(original.map((r) => (r.lap === 12 && r.car === 'BEX' ? { ...r, flag } : r))).some(
        (s) => s.kind === 'pass'
      )
    );
  }
  assert.throws(() =>
    readRace(
      sample
        .split('\n')
        .filter((line) => !line.startsWith('BAY,12,ARO,'))
        .join('\n')
    )
  );
});
test('fit to narration respects whole-frame, single-shot and overall limits', () => {
  const shots = [preset('pass'), preset('finish', { gap: 5000 }), preset('under')];
  for (let frames of [178, 241, 571, 934, 1742, 2160]) {
    const result = retime(shots, frames);
    assert.equal(framesAt(result), frames);
    for (const s of result) assert(s.frames >= fps && s.frames <= 30 * fps);
    assert(result[1].frames >= Math.ceil(5.4 * fps));
  }
  assert.throws(() => retime(shots, 100));
  assert.throws(() => retime(shots, 2161));
  assert.equal(shots[0].frames, 144);
});
test('caption and shot timelines stay aligned through the final frame', () => {
  for (const lang of ['zh', 'en']) {
    const srt = formatCaptions(cut, lang);
    const cuesParsed = parseSrt(srt);
    assert.equal(cuesParsed.length, 12);
    assert.equal(framesAt(cuesParsed), 34 * 24);
    assert.equal(parseSrt(formatSrt(cut, lang)).length, 4);
    for (const s of cut) {
      const lines = cues(s, lang);
      assert.equal(lines[0].start, 0);
      assert.equal(lines.at(-1).end, s.frames);
      for (let f = 0; f < s.frames; f++) {
        const active = lines.find((c) => f >= c.start && f < c.end);
        assert.equal(subtitleAt(s, f / (s.frames - 1), lang).text, active.text);
      }
    }
  }
  const original =
    '1\n00:00:00,000 --> 00:00:02,500\n两车并排。\n\n2\n00:00:02,500 --> 00:00:05,000\n红车先冲线。\n';
  assert.equal(formatCaptions(parseSrt(original)), original);
  assert.equal(locate(cut, 144).index, 1);
});
test('camera and animation evaluation are finite in every supported orientation', () => {
  for (const kind of keys.filter((k) => !['under', 'over'].includes(k)))
    for (const tall of [true, false])
      for (const side of [-1, 1]) {
        const s = preset(kind, { side }),
          cam = kind === 'finish' ? ['auto', 'top', 'line'] : ['auto', 'side', 'follow', 'front', 'top'];
        for (const mode of cam)
          for (let i = 0; i < 61; i++) {
            s.cam = mode;
            const st = animState(s, i / 60),
              lens = camAt(s, i / 60, st, tall);
            assert(
              [
                ...lens.look,
                ...lens.eye,
                ...st.cars.flatMap((v) => [v.x, v.z, v.angle, v.travel]),
              ].every(Number.isFinite)
            );
          }
      }
});
test('on pass moves, the two car envelopes stay disjoint before, during and after overlap', () => {
  for (const move of ['clear', 'held', 'level', 'attempt'])
    for (const side of [1, -1]) {
      const s = preset('pass', { side, move });
      for (let f = 0; f <= 2000; f++) {
        const [x, y] = animState(s, f / 2000).cars;
        const lateral = 2.04 + 2.78 * Math.abs(Math.sin(x.yaw)),
          longitudinal = 5.34 + 1.03 * Math.abs(Math.sin(x.yaw));
        assert(
          Math.abs(x.x - y.x) > longitudinal || Math.abs(x.z - y.z) > lateral,
          'body overlap at ' + move + ' / ' + f
        );
      }
      const [a, b] = animState(s, 1).cars;
      assert.equal(Math.sign(a.x - b.x), move === 'clear' ? 1 : move === 'level' ? 0 : -1);
    }
});
test('the front wing, crossing clock, slow-motion factor and exported frame index agree', () => {
  for (const gap of [0, 1, 38, 44, 188, 983, 5000])
    for (const winner of [0, 1])
      for (const frames of [24, 144, 720]) {
        const s = constrain(preset('finish', { gap, winner, frames })),
          plan = finishPlan(s);
        for (let i = 0; i < 2; i++) {
          const q = plan.t[i] / plan.duration;
          const car = animState(s, q).cars[i];
          assert(Math.abs(car.x + 2.775) < 1e-6);
          assert(car.passed);
          let frame = Math.ceil(plan.t[i] * fps - 1e-7);
          assert(!animState(s, (frame - 1) / (s.frames - 1)).cars[i].passed);
          assert(animState(s, frame / (s.frames - 1)).cars[i].passed);
        }
      }
});
test('start and end separations are the parameters displayed in the editor', () => {
  for (const k of ['bend', 'chase']) {
    const s = preset(k, { initial: 15, closing: 6.7 });
    for (const p of [0, 1]) {
      let [a, b] = animState(s, p).cars;
      assert(Math.abs(b.x - a.x - (p ? s.closing : s.initial)) < 1e-8);
    }
  }
});
test('mix and wave file are exactly the duration of the requested picture', async () => {
  const clips = [preset('pass', { frames: 167 }), preset('finish')];
  assert.equal(mixSound(clips, false, null), null);
  let voice = new Float32Array(hz);
  voice.fill(0.5, 1000, 2000);
  const out = mixSound(clips, false, voice);
  assert.equal(out.byteLength, ((framesAt(clips) * hz) / fps) * 2);
  assert.equal(new Int16Array(out.buffer)[1100], Math.round(0.5 * 0.96 * 32767));
  const wav = await wave(out).arrayBuffer();
  assert.equal(wav.byteLength, out.byteLength + 44);
});

test('driver codes keep their colours when the attacker changes', () => {
  const pair = parseScript(
    '第 28 圈，FOX 在直道上超过 SOL。\nSOL 从右侧反超 FOX。\nSOL 以 27 毫秒的优势领先 FOX 冲线。'
  );
  assert.deepEqual(pair[0].names, ['FOX', 'SOL']);
  assert.deepEqual(pair[1].names, ['SOL', 'FOX']);
  assert.equal(pair[0].skins[0], pair[1].skins[1]);
  assert.equal(pair[1].skins[1], pair[2].skins[1]);
  assert.equal(pair[2].gap, 27);
  assert.deepEqual(shotFor('RIV 被 SOL 反超。').names, ['SOL', 'RIV']);
  assert.equal(shotFor('DRS helps Red overtake Silver on LAP 12').customNames, false);
});
test('manual retiming is frame-safe under a wide range of lengths', () => {
  for (const n of [1, 2, 4, 8, 12, 20, 24]) {
    const shots = Array.from({ length: n }, (_, i) =>
      preset(keys[i % keys.length], { frames: 24 + (((i + 1) * 107) % 695) })
    );
    for (let seconds = n * 2; seconds <= Math.min(n * 30, 180); seconds += 7) {
      const target = seconds * 24,
        fit = retime(shots, target);
      assert.equal(framesAt(fit), target);
      assert(fit.every((s) => s.frames >= 24 && s.frames <= 720));
      assert(
        fit
          .filter((s) => s.kind === 'finish')
          .every((s) => finishPlan(s).t.every((t) => t < s.frames / 24))
      );
    }
  }
});

test('consecutive passes and a single pass in three clauses have different storyboards', () => {
  const [a, b] = parseScript('第 28 圈，FOX 超过 SOL，下一圈 SOL 又反超 FOX。');
  assert.deepEqual(a.names, ['FOX', 'SOL']);
  assert.deepEqual(b.names, ['SOL', 'FOX']);
  assert.equal(a.skins[0], b.skins[1]);
  assert.equal(b.lap, 29);
  assert.equal(parseScript('红车从右侧抽头，两车并排，红车完成超越。').length, 1);
});

test('a result caption never precedes the crossing of the second front wing', () => {
  for (const gap of [0, 1, 10, 38, 250, 410, 830, 1590, 4010, 5000]) {
    for (const frames of [24, 52, 144, 240, 720]) {
      const s = constrain(preset('finish', { gap, frames }));
      const second = Math.max(...finishPlan(s).t);
      const track = cues(s, 'zh');
      assert.equal(track.length, 2);
      assert(track[1].start / fps + 1e-8 >= second);
      assert.equal(track[1].end, s.frames);
    }
  }
});

test('subtitle pauses survive text import, render, retiming and SRT export', () => {
  const txt =
    '1\n00:00:00,500 --> 00:00:03,000\nFOX 超过 SOL。\n\n2\n00:00:04,000 --> 00:00:09,000\nSOL 领先 FOX 38 毫秒冲线。\n';
  const shots = parseSrt(txt);
  assert.equal(framesAt(shots), fps * 9);
  assert.equal(formatCaptions(shots), txt);
  assert.equal(formatSrt(shots), txt);
  assert.equal(subtitleAt(shots[0], 0).text, '');
  assert.equal(subtitleAt(shots[0], 0.5).text, 'FOX 超过 SOL。');
  assert.equal(subtitleAt(shots[0], 0.98).text, '');
  assert.equal(shots[0].skins[0], shots[1].skins[1]);
  assert.deepEqual(cues(retime(shots, fps * 18)[0])[0], { start: 24, end: 144, text: 'FOX 超过 SOL。' });
  assert.throws(() => parseSrt(txt.replace('00:00:04,000', '00:00:02,500')));
});
