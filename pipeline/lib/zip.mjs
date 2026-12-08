// Just enough of the zip format to read big downloads (Trase CSVs, UNODC Excel files) without dependencies.
// Reads the central directory, then inflates one entry as a stream, so a 1 GB CSV never has to fit in memory.
import { createReadStream, createWriteStream } from 'node:fs';
import { open, mkdir, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createInflateRaw } from 'node:zlib';
import { StringDecoder } from 'node:string_decoder';

/** Download a (large) file straight to disk. */
export async function downloadToFile(url, path, { timeoutMs = 900_000, headers = {} } = {}) {
  await mkdir(dirname(path), { recursive: true });
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (my-world-data-pipeline)', ...headers }, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(path));
  return (await stat(path)).size;
}

/** The files inside a zip: [{ name, method, compressedSize, size, dataStart }]. */
export async function zipEntries(path) {
  const fh = await open(path, 'r');
  try {
    const { size } = await fh.stat();
    // End of central directory: in the last 64 KB.
    const tailLen = Math.min(size, 66_000);
    const tail = Buffer.alloc(tailLen);
    await fh.read(tail, 0, tailLen, size - tailLen);
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('not a zip file');
    let count = tail.readUInt16LE(eocd + 10);
    let cdSize = tail.readUInt32LE(eocd + 12);
    let cdOffset = tail.readUInt32LE(eocd + 16);
    // Zip64 end of central directory locator, just before the normal one.
    const loc = eocd - 20;
    if (loc >= 0 && tail.readUInt32LE(loc) === 0x07064b50) {
      const z64 = Number(tail.readBigUInt64LE(loc + 8));
      const rec = Buffer.alloc(56);
      await fh.read(rec, 0, 56, z64);
      count = Number(rec.readBigUInt64LE(32));
      cdSize = Number(rec.readBigUInt64LE(40));
      cdOffset = Number(rec.readBigUInt64LE(48));
    }
    const cd = Buffer.alloc(cdSize);
    await fh.read(cd, 0, cdSize, cdOffset);
    const entries = [];
    let p = 0;
    for (let n = 0; n < count && cd.readUInt32LE(p) === 0x02014b50; n++) {
      const method = cd.readUInt16LE(p + 10);
      let compressedSize = cd.readUInt32LE(p + 20);
      let sizeU = cd.readUInt32LE(p + 24);
      const nameLen = cd.readUInt16LE(p + 28);
      const extraLen = cd.readUInt16LE(p + 30);
      const commentLen = cd.readUInt16LE(p + 32);
      let localOffset = cd.readUInt32LE(p + 42);
      const name = cd.toString('utf8', p + 46, p + 46 + nameLen);
      // Zip64 extra field holds the real sizes/offset when they don't fit in 32 bits.
      let e = p + 46 + nameLen;
      const eEnd = e + extraLen;
      while (e + 4 <= eEnd) {
        const id = cd.readUInt16LE(e);
        const len = cd.readUInt16LE(e + 2);
        if (id === 0x0001) {
          let q = e + 4;
          if (sizeU === 0xffffffff) { sizeU = Number(cd.readBigUInt64LE(q)); q += 8; }
          if (compressedSize === 0xffffffff) { compressedSize = Number(cd.readBigUInt64LE(q)); q += 8; }
          if (localOffset === 0xffffffff) { localOffset = Number(cd.readBigUInt64LE(q)); }
        }
        e += 4 + len;
      }
      const lh = Buffer.alloc(30);
      await fh.read(lh, 0, 30, localOffset);
      const dataStart = localOffset + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28);
      entries.push({ name, method, compressedSize, size: sizeU, dataStart });
      p = eEnd + commentLen;
    }
    return entries;
  } finally {
    await fh.close();
  }
}

/** A readable stream of one entry's uncompressed bytes. */
export function entryStream(path, entry) {
  const raw = createReadStream(path, { start: entry.dataStart, end: entry.dataStart + entry.compressedSize - 1 });
  if (entry.method === 0) return raw;
  if (entry.method !== 8) throw new Error(`zip method ${entry.method} not supported (${entry.name})`);
  return raw.pipe(createInflateRaw());
}

export async function entryText(path, entry) {
  const chunks = [];
  for await (const c of entryStream(path, entry)) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}

/** Line by line through an entry (for big CSVs). */
export async function* entryLines(path, entry) {
  let rest = '';
  const dec = new StringDecoder('utf8'); // keeps multi-byte characters whole across chunks
  for await (const chunk of entryStream(path, entry)) {
    const text = rest + dec.write(chunk);
    const lines = text.split('\n');
    rest = lines.pop();
    for (const l of lines) yield l.endsWith('\r') ? l.slice(0, -1) : l;
  }
  if (rest) yield rest;
}
