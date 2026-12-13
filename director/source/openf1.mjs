// A read-only client for the public historical tier. There are no clocks, keys
// or fetch URLs in project files that can cause a request on their own.
const minute = 60000;
const tiers = ['session_result', 'drivers', 'laps', 'pit', 'race_control', 'stints', 'overtakes'];
const optional = new Set(['pit', 'race_control', 'stints', 'overtakes', 'car_data']);
const actualYear = (time) => new Date(time).getUTCFullYear();
const yearOK = (year, time) => Number.isInteger(year) && year >= 2023 && year <= actualYear(time);
export class ArchiveError extends Error {
  constructor(code, retry = 0) {
    super(code);
    this.name = 'ArchiveError';
    this.code = code;
    this.retry = retry;
  }
}
export function isHistoricalRace(r, now = Date.now()) {
  return (
    !!r &&
    yearOK(r.year, now) &&
    Number.isSafeInteger(r.session_key) &&
    r.session_key > 0 &&
    r.session_name === 'Race' &&
    r.session_type === 'Race' &&
    !r.is_cancelled &&
    new Date(r.date_start).getUTCFullYear() === r.year &&
    Date.parse(r.date_start) < Date.parse(r.date_end) &&
    Date.parse(r.date_end) + 30 * minute < now
  );
}

function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    const end = () => {
      signal?.removeEventListener('abort', stop);
      resolve();
    };
    const id = setTimeout(end, ms);
    function stop() {
      clearTimeout(id);
      reject(signal.reason);
    }
    signal?.addEventListener('abort', stop, { once: true });
  });
}
function cooldown(value, now) {
  const secs = /^\d+$/.test(value) ? Number(value) : (Date.parse(value) - now) / 1000;
  return Number.isFinite(secs) && secs > 0 ? Math.ceil(secs) : 60;
}

async function readList(res, cap) {
  if (Number(res.headers.get('content-length')) > cap) throw new ArchiveError('size');
  const reader = res.body?.getReader();
  if (!reader) throw new ArchiveError('empty');
  const decoder = new TextDecoder();
  let bytes = 0,
    text = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > cap) {
      await reader.cancel();
      throw new ArchiveError('size');
    }
    text += decoder.decode(value, { stream: true });
  }
  let list;
  try {
    list = JSON.parse(text + decoder.decode());
  } catch {
    throw new ArchiveError('invalid');
  }
  if (
    !Array.isArray(list) ||
    list.length > 25000 ||
    list.some((x) => !x || typeof x !== 'object' || Array.isArray(x))
  )
    throw new ArchiveError('invalid');
  return { list, bytes };
}

export function makeArchive({
  fetcher = globalThis.fetch.bind(globalThis),
  now = Date.now,
  wait = pause,
  timeout = 24000,
} = {}) {
  // Serialize across year changes, race loads and HUD requests. A tab keeps
  // a bounded LRU of successful responses and clears it on reload.
  let tail = Promise.resolve(),
    allowAfter = 0,
    bytes = 0;
  const starts = [],
    cache = new Map();
  function keep(key, record) {
    if (cache.delete(key)) bytes -= record.bytes;
    cache.set(key, record);
    bytes += record.bytes;
    while (bytes > 12000000 || cache.size > 64) {
      const [old, value] = cache.entries().next().value;
      bytes -= value.bytes;
      cache.delete(old);
    }
  }
  async function load(endpoint, params, { signal, progress, refresh = false } = {}) {
    signal?.throwIfAborted();
    const url = 'https://api.openf1.org/v1/' + endpoint + '?' + new URLSearchParams(params);
    const hit = cache.get(url);
    if (!refresh && hit && hit.until > now()) {
      keep(url, hit);
      return hit.list;
    }
    if (allowAfter > now()) throw new ArchiveError('rate', Math.ceil((allowAfter - now()) / 1000));
    while (starts.length && now() - starts[0] >= minute + 100) starts.shift();
    const delay = Math.max(
      0,
      (starts.at(-1) ?? -Infinity) + 420 - now(),
      starts.length >= 29 ? starts[0] + minute + 100 - now() : 0
    );
    if (delay > 0) {
      if (delay > 900) progress?.('wait', Math.ceil(delay / 1000));
      await wait(delay, signal);
      signal?.throwIfAborted();
    }
    const request = new AbortController();
    const stop = () => request.abort();
    signal?.addEventListener('abort', stop, { once: true });
    const id = setTimeout(stop, timeout);
    try {
      starts.push(now());
      const response = await fetcher(url, {
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: request.signal,
      });
      if (response.status === 429) {
        const retry = cooldown(response.headers.get('Retry-After'), now());
        allowAfter = now() + retry * 1000;
        throw new ArchiveError('rate', retry);
      }
      if (response.status === 404) {
        if (optional.has(endpoint)) return [];
        throw new ArchiveError('empty');
      }
      if (!response.ok)
        throw new ArchiveError([401, 403].includes(response.status) ? 'unavailable' : 'server');
      const record = await readList(response, endpoint === 'laps' ? 6000000 : 2000000);
      if (!record.list.length && !optional.has(endpoint)) throw new ArchiveError('empty');
      if (params.session_key && record.list.some((x) => x.session_key !== params.session_key))
        throw new ArchiveError('invalid');
      if (endpoint === 'sessions') {
        const found = new Map();
        for (const item of record.list)
          if (item.year === params.year && isHistoricalRace(item, now()))
            found.set(item.session_key, item);
        record.list = [...found.values()].sort(
          (a, b) => Date.parse(a.date_start) - Date.parse(b.date_start)
        );
        if (!record.list.length) throw new ArchiveError('empty');
      }
      if (record.list.length) {
        record.until = now() + (endpoint === 'sessions' ? 5 : 45) * minute;
        if (hit) {
          bytes -= hit.bytes;
          cache.delete(url);
        }
        keep(url, record);
      }
      return record.list;
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof ArchiveError) throw error;
      throw new ArchiveError(request.signal.aborted ? 'timeout' : 'network');
    } finally {
      clearTimeout(id);
      signal?.removeEventListener('abort', stop);
    }
  }
  function enqueue(...args) {
    const next = tail.then(() => load(...args));
    tail = next.catch(() => {});
    return next;
  }
  return {
    async races(year, options) {
      if (!yearOK(year, now())) throw new ArchiveError('invalid');
      return enqueue('sessions', { year, session_name: 'Race' }, options);
    },
    async timing(event, options = {}) {
      if (!isHistoricalRace(event, now())) throw new ArchiveError('unavailable');
      const data = {};
      for (const [i, endpoint] of tiers.entries()) {
        options.progress?.(endpoint, i + 1, tiers.length);
        data[endpoint] = await enqueue(endpoint, { session_key: event.session_key }, options);
      }
      return data;
    },
    async samples(event, number, from, to, options) {
      if (
        !isHistoricalRace(event, now()) ||
        !Number.isInteger(number) ||
        number < 1 ||
        number > 999 ||
        !Number.isSafeInteger(from) ||
        !Number.isSafeInteger(to) ||
        from < Date.parse(event.date_start) ||
        to > Date.parse(event.date_end) ||
        to <= from ||
        to - from > 90000
      )
        throw new ArchiveError('invalid');
      return enqueue(
        'car_data',
        {
          session_key: event.session_key,
          driver_number: number,
          'date>': new Date(from).toISOString(),
          'date<': new Date(to).toISOString(),
        },
        options
      );
    },
  };
}
