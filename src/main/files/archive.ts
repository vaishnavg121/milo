import { crc32, inflateRawSync } from 'node:zlib';

/** Everything Milo unpacks at once stays below this. */
export const MAX_PART = 64 * 1024 * 1024;
const MAX_TOTAL = 400 * 1024 * 1024;

export type ZipEntry = { name: string; size: number; compressed: number; offset: number; method: number; checksum: number };

/**
 * The entries of an archive. An Office document is one too, but with many parts and large pictures
 * that Milo may never unpack, so there only the parts it reads are held to the size limits.
 */
export function inspectZip(data: Buffer, office = false): ZipEntry[] {
  let eocd = -1;
  for (let i = data.length - 22; i >= Math.max(0, data.length - 65557); i--)
    if (data.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw Error('Invalid ZIP directory.');
  const count = data.readUInt16LE(eocd + 10);
  const size = data.readUInt32LE(eocd + 12);
  const offset = data.readUInt32LE(eocd + 16);
  if (data.readUInt16LE(eocd + 4) || data.readUInt16LE(eocd + 6) || count !== data.readUInt16LE(eocd + 8) || count > (office ? 20_000 : 5000) || offset + size > eocd)
    throw Error('Unsupported or oversized archive directory.');
  let cursor = offset;
  let total = 0;
  const entries: ZipEntry[] = [];
  const names = new Set<string>();
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > offset + size || data.readUInt32LE(cursor) !== 0x02014b50) throw Error('Invalid ZIP entry.');
    const flags = data.readUInt16LE(cursor + 8);
    const method = data.readUInt16LE(cursor + 10);
    const compressed = data.readUInt32LE(cursor + 20);
    const expanded = data.readUInt32LE(cursor + 24);
    const length = data.readUInt16LE(cursor + 28);
    const extra = data.readUInt16LE(cursor + 30);
    const comment = data.readUInt16LE(cursor + 32);
    const attrs = data.readUInt32LE(cursor + 38);
    const local = data.readUInt32LE(cursor + 42);
    if (cursor + 46 + length + extra + comment > offset + size) throw Error('Invalid ZIP name bounds.');
    const name = data.subarray(cursor + 46, cursor + 46 + length).toString('utf8').replaceAll('\\', '/');
    if (!name || name.length > 500 || name.startsWith('/') || name.includes(':') || name.includes('\0') || name.split('/').some((p) => p === '..' || p === '.') || names.has(name) || ((attrs >>> 16) & 0xf000) === 0xa000)
      throw Error('Unsafe archive path, duplicate or symlink.');
    names.add(name);
    total += expanded;
    if (flags & 1 || ![0, 8].includes(method) || (!office && (expanded > MAX_PART || total > MAX_TOTAL || (expanded > 0 && expanded / Math.max(1, compressed) > 100))) || local + 30 > offset)
      throw Error('Encrypted, unsupported or oversized archive entry.');
    if (!name.endsWith('/')) entries.push({ name, size: expanded, compressed, offset: local, method, checksum: data.readUInt32LE(cursor + 16) });
    cursor += 46 + length + extra + comment;
  }
  return entries;
}

export function unzipSelected(data: Buffer, entry: ZipEntry, most = MAX_PART) {
  if (entry.size > most) throw Error('A part of this file is too large to read.');
  const off = entry.offset;
  if (data.readUInt32LE(off) !== 0x04034b50) throw Error('Invalid ZIP local entry.');
  const start = off + 30 + data.readUInt16LE(off + 26) + data.readUInt16LE(off + 28);
  if (start + entry.compressed > data.length) throw Error('Invalid ZIP content bounds.');
  const input = data.subarray(start, start + entry.compressed);
  const result = entry.method === 0 ? input : inflateRawSync(input, { maxOutputLength: most });
  if (result.length !== entry.size || crc32(result) !== entry.checksum) throw Error('ZIP expanded size does not match.');
  return result;
}

/** The parts of a document that is a ZIP file inside. */
export class Parts {
  private entries: Map<string, ZipEntry>;
  constructor(private data: Buffer) {
    this.entries = new Map(inspectZip(data, true).map((e) => [e.name, e]));
  }
  names = () => [...this.entries.keys()];
  has = (name: string) => this.entries.has(name);
  size = (name: string) => this.entries.get(name)?.size ?? 0;
  bytes(name: string) {
    const entry = this.entries.get(name);
    return entry ? unzipSelected(this.data, entry) : null;
  }
  text(name: string) {
    const bytes = this.bytes(name);
    return bytes ? new TextDecoder(bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8').decode(bytes) : null;
  }
}
