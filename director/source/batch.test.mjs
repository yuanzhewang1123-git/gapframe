import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeWeekend, fps, framesAt } from './events.mjs';
import { prepareBatch, buildBatch } from './batch.mjs';

const sample = makeWeekend();
const race = (name, complete = false) => ({
  csv: sample.replaceAll('BAY,', name + ','),
  session: '1 · ignored display label',
  count: 99,
  complete,
});
const options = { quick: true, tall: true, lang: 'zh', labels: true, caption: false, sound: false };
const create = (plan, extra = {}) =>
  buildBatch({ plan, video: false, options, signal: new AbortController().signal, ...extra });

// Gapframe writes uncompressed ZIP32 records. Decode the local records here so
// the tests independently exercise names, archive boundaries and file contents.
async function documents(blob) {
  const bytes = Buffer.from(await blob.arrayBuffer());
  const files = new Map();
  let at = 0;
  while (bytes.readUInt32LE(at) === 0x04034b50) {
    assert.equal(bytes.readUInt16LE(at + 8), 0);
    const length = bytes.readUInt32LE(at + 18);
    const nameLength = bytes.readUInt16LE(at + 26);
    const extraLength = bytes.readUInt16LE(at + 28);
    const name = bytes.toString('utf8', at + 30, at + 30 + nameLength);
    assert(!files.has(name));
    at += 30 + nameLength + extraLength;
    files.set(name, bytes.toString('utf8', at, at + length));
    at += length;
  }
  assert.equal(bytes.readUInt32LE(at), 0x02014b50);
  assert.equal(bytes.readUInt16LE(bytes.length - 12), files.size);
  return files;
}

test('each race keeps its own finish flag and the override does not alter subsequent runs', () => {
  const inputs = [race('BAY'), race('HILL', true)];
  const tool = prepareBatch(inputs);
  const basic = tool.select();
  assert.deepEqual(
    basic.sessions.map((r) => [r.stem, r.count, r.frames / fps]),
    [
      ['BAY', 3, 28],
      ['HILL', 4, 34],
    ]
  );
  assert.equal(basic.total, 62 * fps);
  assert(basic.active.every((r) => r.list.every((s) => s.imported && s.kind !== 'review')));
  assert.deepEqual(
    tool.select({ allComplete: true }).active.map((r) => r.list.at(-1).kind),
    ['finish', 'finish']
  );
  assert.deepEqual(tool.select(), basic);
  assert.equal(inputs[0].complete, false);
  assert.deepEqual(
    tool.select({ driver: 'SOL', onlyConfirmed: true }).active.map((r) => r.stem),
    ['HILL']
  );
  assert.equal(tool.select({ driver: 'LUX' }).active.length, 0);
  assert.deepEqual(
    tool.select({ seconds: 15 }).active.map((r) => framesAt(r.list)),
    [360, 360]
  );
});

test('project ZIP keeps sources distinct, names from race codes, and only serializes editor settings', async () => {
  const example = { ...race('BAY', true), imported: false };
  const quiet = { csv: sample.split('\n').slice(0, 11).join('\n').replaceAll('BAY,', 'QUIET,') };
  const plan = prepareBatch([example, race('LAKE'), quiet]).select();
  const updates = [];
  const zip = await create(plan, {
    progress: (p) => updates.push(p),
    options: { ...options, voice: 'private', path: 'secret' },
  });
  const files = await documents(zip);
  assert.equal(files.size, 7);
  assert(files.has('BAY.srt') && files.has('BAY.notes.txt') && files.has('LAKE.gfd.json'));
  assert(!files.has('QUIET.gfd.json'));
  assert.match(files.get('batch-summary.txt'), /QUIET.*跳过/);
  assert.match(files.get('BAY.notes.txt'), /模拟比赛/);
  assert.match(files.get('LAKE.notes.txt'), /导入计时/);
  assert.match(files.get('BAY.srt'), /00:00:34,000/);
  assert.match(files.get('LAKE.srt'), /00:00:28,000/);
  const project = JSON.parse(files.get('LAKE.gfd.json'));
  assert.equal(project.format, 'gapframe-director-1');
  assert.match(project.editorVersion, /^v\d+\.\d+\.\d+$/);
  assert.deepEqual(project.options, options);
  assert.equal(project.list.length, 3);
  assert.equal(project.list[1].observed, 600);
  assert.deepEqual(
    updates,
    [...updates].sort((a, b) => a - b)
  );
  assert.equal(JSON.parse(files.get('BAY.gfd.json')).list[0].imported, false);
});

test('duplicate race IDs and uncommon valid IDs produce distinct portable filenames', async () => {
  const inputs = ['BAY', 'BAY', 'BAY-2', 'NUL', '_WET'].map((k) => race(k));
  const plan = prepareBatch(inputs).select();
  assert.deepEqual(
    plan.active.map((r) => r.stem),
    ['BAY', 'BAY-3', 'BAY-2', 'Race-NUL', 'Race-_WET']
  );
  const files = await documents(await create(plan));
  assert.equal(files.size, 16);
  assert([...files.keys()].every((k) => /^[A-Za-z0-9][A-Za-z0-9._-]+$/.test(k)));
});

test('long batches allow project-only output for 24 races and reject oversized movies before encoding', async () => {
  const tool = prepareBatch(Array.from({ length: 24 }, (_, i) => race('ROUND_' + (i + 1), true)));
  const plan = tool.select({ seconds: 15 });
  assert.equal(plan.total, 360 * fps);
  assert.equal(plan.overLimit, true);
  await assert.rejects(create(plan, { video: true }), /180/);
  const files = await documents(await create(plan));
  assert.equal(files.size, 73);
  assert(files.has('ROUND_24.gfd.json'));
  const exact = prepareBatch(Array.from({ length: 12 }, (_, i) => race('GP' + i, true))).select({
    seconds: 15,
  });
  assert.equal(exact.overLimit, false);
});

test('cancellation prevents packaging partial projects and a new run can still finish', async () => {
  const plan = prepareBatch([race('A'), race('B')]).select();
  const controller = new AbortController();
  await assert.rejects(create(plan, { signal: controller.signal, progress: () => controller.abort() }), {
    name: 'AbortError',
  });
  assert.equal((await documents(await create(plan))).size, 7);
  await assert.rejects(create(prepareBatch([]).select()), /没有可导出/);
});
