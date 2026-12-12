// ZIP32 store mode. PNG and MP4 assets are already compressed. Use Blob slices
// for payloads so the browser can assemble the package without re-encoding it.
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export function checksum(data) {
  let c = 0xffffffff;
  for (const byte of data) c = (c >>> 8) ^ table[(c ^ byte) & 255];
  return (c ^ 0xffffffff) >>> 0;
}
const le = (...values) =>
  new Uint8Array(
    values.flatMap(([size, n]) => Array.from({ length: size }, (_, i) => (n >>> (8 * i)) & 255))
  );
export async function zipFiles(files) {
  const local = [],
    central = [];
  let offset = 0,
    dirSize = 0;
  const entries = Object.entries(files);
  if (!entries.length || entries.length > 128) throw Error('Invalid export count.');
  for (const [name, value] of entries) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,150}$/.test(name)) throw Error('Invalid export name.');
    const path = new TextEncoder().encode(name);
    const payload = value instanceof Blob ? value : new Blob([value]);
    if (payload.size > 250 * 1024 * 1024) throw Error('Export exceeds size limit.');
    // Iterate blob chunks so an entire multi-race movie is never copied back
    // into a single JS buffer during ZIP assembly.
    const reader = payload.stream().getReader();
    let sum = 0xffffffff;
    try {
      while (true) {
        const { done, value: bytes } = await reader.read();
        if (done) break;
        for (let j = 0; j < bytes.length; j++) sum = table[(sum ^ bytes[j]) & 255] ^ (sum >>> 8);
      }
    } finally {
      reader.releaseLock();
    }
    const crc = (sum ^ 0xffffffff) >>> 0;
    const common = le(
      [2, 20],
      [2, 2048],
      [2, 0],
      [2, 0],
      [2, 33],
      [4, crc],
      [4, payload.size],
      [4, payload.size],
      [2, path.length],
      [2, 0]
    );
    const header = new Blob([le([4, 0x04034b50]), common, path]);
    local.push(header, payload);
    const entry = new Blob([
      le([4, 0x02014b50], [2, 20]),
      common,
      le([2, 0], [2, 0], [2, 0], [4, 0], [4, offset]),
      path,
    ]);
    central.push(entry);
    offset += header.size + payload.size;
    dirSize += entry.size;
    if (offset + dirSize >= 2 ** 32) throw Error('Package exceeds ZIP32.');
  }
  return new Blob(
    [
      ...local,
      ...central,
      le(
        [4, 0x06054b50],
        [2, 0],
        [2, 0],
        [2, entries.length],
        [2, entries.length],
        [4, dirSize],
        [4, offset],
        [2, 0]
      ),
    ],
    { type: 'application/zip' }
  );
}
