import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeArchive, isHistoricalRace, ArchiveError } from './openf1.mjs';

const event = {
  session_key: 12345,
  session_name: 'Race',
  session_type: 'Race',
  is_cancelled: false,
  date_start: '2024-05-01T12:00:00Z',
  date_end: '2024-05-01T14:00:00Z',
  country_name: 'North',
  circuit_short_name: 'Port',
  year: 2024,
};
const entry = { session_key: event.session_key };
const json = (data) => Response.json(data);
function harness(fn, opts = {}) {
  let time = Date.parse('2024-05-01T14:31:00Z');
  const calls = [];
  const archive = makeArchive({
    now: () => time,
    wait: async (ms) => {
      time += ms;
    },
    fetcher: async (raw, init) => {
      const url = new URL(raw);
      assert.equal(url.origin, 'https://api.openf1.org');
      assert.equal(init.credentials, 'omit');
      assert.equal(init.referrerPolicy, 'no-referrer');
      assert.equal(init.redirect, 'error');
      calls.push({ time, url });
      return fn(url.pathname.slice(4), url.searchParams, init);
    },
    ...opts,
  });
  return {
    archive,
    calls,
    go: (ms) => {
      time += ms;
    },
  };
}

test('season contains only archived Grands Prix, ordered by start and de-duplicated', async () => {
  const clone = (extra) => ({ ...event, session_key: 20402, ...extra });
  const early = clone({ date_start: '2024-04-30T12:00:00Z', date_end: '2024-04-30T14:00:00Z' });
  const { archive, calls } = harness((endpoint, q) => {
    assert.equal(endpoint, 'sessions');
    assert.equal(q.get('year'), '2024');
    assert.equal(q.get('session_name'), 'Race');
    return json([
      event,
      event,
      clone({ is_cancelled: true }),
      clone({ session_name: 'Sprint' }),
      clone({ year: 2023 }),
      clone({ date_end: '2024-05-01T14:02:00Z' }),
      clone({ date_end: null }),
      clone({ session_key: 'latest' }),
      early,
    ]);
  });
  assert.equal(calls.length, 0);
  assert.deepEqual(
    (await archive.races(2024)).map((r) => r.session_key),
    [20402, 12345]
  );
  await archive.races(2024);
  await assert.rejects(archive.races(2022), ArchiveError);
  await assert.rejects(archive.races(2035), ArchiveError);
  assert.equal(calls.length, 1);
  assert.equal(isHistoricalRace(event, Date.parse(event.date_end) + 1800000), false);
  await assert.rejects(archive.timing(clone({ is_cancelled: true })), ArchiveError);
  assert.equal(calls.length, 1);
});

test('one session at a time. Load no telemetry, reuse results and reject mixed sessions', async () => {
  const { archive, calls } = harness((endpoint, q) => {
    assert.deepEqual([...q], [['session_key', '12345']]);
    return json([entry]);
  });
  const updates = [];
  const [a, b] = await Promise.all([
    archive.timing(event, { progress: (...a) => updates.push(a) }),
    archive.timing(event),
  ]);
  assert.deepEqual(a, b);
  assert.deepEqual(Object.keys(a).sort(), [
    'drivers',
    'laps',
    'overtakes',
    'pit',
    'race_control',
    'session_result',
    'stints',
  ]);
  assert.equal(calls.length, 7);
  assert.ok(updates.length >= 7);
  for (let i = 1; i < calls.length; i++) assert.ok(calls[i].time - calls[i - 1].time >= 350);
  await assert.rejects(harness(() => json([{ session_key: 999 }])).archive.timing(event), {
    code: 'invalid',
  });
  await assert.rejects(harness(() => json([])).archive.timing(event), { code: 'empty' });
});

test('car samples are restricted by race, number and UTC window. A rolling minute caps requests', async () => {
  const start = Date.parse(event.date_start) + 100000;
  const { archive, calls } = harness((key, q) => {
    assert.equal(key, 'car_data');
    assert.equal(q.get('driver_number'), '71');
    assert.equal(q.get('session_key'), '12345');
    assert.equal(Date.parse(q.get('date<')) - Date.parse(q.get('date>')), 11000);
    return json([{ ...entry, driver_number: 71, date: q.get('date>'), speed: 99, n_gear: 3 }]);
  });
  const fetchWindow = (i) => archive.samples(event, 71, start + i * 20000, start + i * 20000 + 11000);
  const value = await fetchWindow(0);
  assert.equal(value[0].speed, 99);
  await fetchWindow(0);
  assert.equal(calls.length, 1);
  for (let i = 1; i <= 32; i++) await fetchWindow(i);
  assert.ok(calls[30].time - calls[0].time > 60000);
  await assert.rejects(archive.samples(event, 71, start, start + 200000), ArchiveError);
  await assert.rejects(archive.samples(event, '1&foo', start, start + 10000), ArchiveError);
  await assert.rejects(archive.samples(event, 71, start - 200000, start), ArchiveError);
  await assert.rejects(
    archive.samples(event, 71, +new Date(event.date_end), +new Date(event.date_end) + 3000),
    ArchiveError
  );
  assert.equal(calls.length, 33);
});

test('failure is recoverable. Never retry 429 internally or cache an error', async () => {
  let rate = true;
  const { archive, calls, go } = harness(() =>
    rate ? new Response('', { status: 429, headers: { 'retry-after': '12' } }) : json([event])
  );
  await assert.rejects(archive.races(2024), { code: 'rate', retry: 12 });
  rate = false;
  await assert.rejects(archive.races(2024), { code: 'rate' });
  assert.equal(calls.length, 1);
  go(12001);
  assert.equal((await archive.races(2024)).length, 1);
  assert.equal(calls.length, 2);
  for (const [fn, code] of [
    [() => new Response('x', { status: 503 }), 'server'],
    [() => new Response('invalid'), 'invalid'],
    [
      () => {
        throw TypeError('CORS');
      },
      'network',
    ],
    [() => json([]), 'empty'],
    [() => new Response('[]', { headers: { 'content-length': '98000000' } }), 'size'],
  ])
    await assert.rejects(harness(fn).archive.races(2024), { code });
});

test('cancellation and timeout release the queue before a retry', async () => {
  const { archive, calls } = harness(
    (key, q, { signal }) =>
      calls.length > 1
        ? json([event])
        : new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
    { timeout: 16 }
  );
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(archive.races(2024, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(calls.length, 0);
  await assert.rejects(archive.races(2024), { code: 'timeout' });
  assert.equal((await archive.races(2024))[0].session_key, 12345);
  assert.equal(calls.length, 2);
});

test('a missing optional stream does not discard valid laps. An access denial still stops the request', async () => {
  const status = (code) =>
    harness((key) => (key === 'pit' ? new Response('', { status: code }) : json([entry])));
  const result = await status(404).archive.timing(event);
  assert.deepEqual(result.pit, []);
  assert.equal(result.laps.length, 1);
  await assert.rejects(status(403).archive.timing(event), { code: 'unavailable' });
  await assert.rejects(harness(() => new Response('', { status: 404 })).archive.timing(event), {
    code: 'empty',
  });
});

test('a deliberate retry refreshes incomplete data without bypassing the shared request budget', async () => {
  let revision = 1;
  const { archive, calls } = harness(() => json([{ ...entry, revision }]));
  await archive.timing(event);
  revision = 2;
  assert.equal((await archive.timing(event)).pit[0].revision, 1);
  assert.equal((await archive.timing(event, { refresh: true })).pit[0].revision, 2);
  assert.equal((await archive.timing(event)).pit[0].revision, 2);
  assert.equal(calls.length, 14);
  for (let i = 1; i < calls.length; i++) assert(calls[i].time - calls[i - 1].time >= 350);
});
