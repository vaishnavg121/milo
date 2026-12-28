import type { FileReading } from './types';

/** Up to here Milo looks for words in a program, and this many of them it keeps. */
const LOOKED = 60 * 1024 * 1024;
const MOST = 200_000;
const FACTS = ['ProductName', 'FileDescription', 'ProductVersion', 'FileVersion', 'CompanyName', 'LegalCopyright', 'OriginalFilename'] as const;
const WINDOWS: Record<number, string> = { 0x14c: '32-bit', 0x8664: '64-bit', 0xaa64: '64-bit ARM' };

/** What Windows shows under "Details" of a program, read from its version block. */
function facts(data: Buffer) {
  const found: Partial<Record<(typeof FACTS)[number], string>> = {};
  for (const key of FACTS) {
    const at = data.lastIndexOf(Buffer.from(`${key}\0`, 'utf16le'));
    if (at < 0) continue;
    let from = at + key.length * 2;
    while (from + 1 < data.length && from < at + key.length * 2 + 8 && data.readUInt16LE(from) === 0) from += 2;
    let to = from;
    while (to + 1 < data.length && to < from + 400 && data.readUInt16LE(to) !== 0) to += 2;
    const value = data.toString('utf16le', from, to).replace(/\p{C}/gu, '').trim();
    if (value) found[key] = value;
  }
  return found;
}

/** Words that stand in a program: names, messages and addresses. */
function words(data: Buffer) {
  const text = data.toString('latin1', 0, LOOKED);
  const seen = new Set<string>();
  let size = 0;
  for (const m of text.matchAll(/[\x20-\x7e]{6,400}|(?:[\x20-\x7e]\0){5,400}/g)) {
    const word = m[0].replaceAll('\0', '').trim();
    // Machine code looks like words by chance. Those have few letters in a row.
    if (!/[A-Za-z]{4}/.test(word) || seen.has(word)) continue;
    seen.add(word);
    if ((size += word.length + 1) > MOST) break;
  }
  return [...seen];
}

/** Looks at a program from the outside, without ever starting it. Null when it is none. */
export function readProgram(data: Buffer): FileReading | null {
  let about = '';
  const lines: string[] = [];
  if (data.length > 0x40 && data.toString('latin1', 0, 2) === 'MZ') {
    const pe = data.readUInt32LE(0x3c);
    if (pe + 0x78 < data.length && data.toString('latin1', pe, pe + 4) === 'PE\0\0') {
      const library = Boolean(data.readUInt16LE(pe + 22) & 0x2000);
      about = `${library ? 'Program library' : 'Program'} for Windows${WINDOWS[data.readUInt16LE(pe + 4)] ? `, ${WINDOWS[data.readUInt16LE(pe + 4)]}` : ''}`;
      const known = facts(data);
      for (const key of FACTS) if (known[key]) lines.push(`- ${key}: ${known[key]}`);
      const called = /Operating System/.test(known.ProductName || '') ? known.FileDescription || known.ProductName : known.ProductName;
      if (called) about = `${called}${known.ProductVersion ? ` ${known.ProductVersion}` : ''}, ${about.toLowerCase().replace('windows', 'Windows').replace('arm', 'ARM')}`;
      const signature = pe + 24 + (data.readUInt16LE(pe + 24) === 0x20b ? 112 : 96) + 4 * 8 + 4;
      if (signature + 4 <= data.length) lines.push(data.readUInt32LE(signature) ? '- It carries a digital signature. Milo did not check whether it is valid.' : '- It carries no digital signature of its own. (Windows keeps those of some of its parts elsewhere.)');
    } else about = 'Program for DOS or old Windows';
  } else if (data.length > 0x40 && data.readUInt32BE(0) === 0x7f454c46) about = 'Program for Linux';
  else if (data.length > 0x40 && [0xcffaedfe, 0xcefaedfe].includes(data.readUInt32BE(0))) about = 'Program for macOS';
  if (!about) return null;
  const found = words(data);
  return {
    program: true,
    about: about.slice(0, 200),
    pictures: [],
    text: [`# ${about}`, 'Milo looked at this program from the outside and did not start it.', lines.join('\n'), found.length ? `## Words that stand in it\n\n${found.join('\n')}` : ''].filter(Boolean).join('\n\n'),
  };
}

/** What a file is that Milo cannot read, in plain words, by its name. */
const NAMED: [RegExp, string][] = [
  [/\.(exe|dll|msi|msix|appx|com|scr|sys|cpl|jar|apk|aab|dmg|pkg|deb|rpm|appimage|ocx|drv|ipa|bin|wasm|class|pyc|so|dylib)$/i, 'Program'],
  [/\.(rar|7z|tar|gz|tgz|bz2|xz|zst|zip|cab|lz|lzma|br)$/i, 'Archive'],
  [/\.(iso|img|vhdx?|vmdk|qcow2)$/i, 'Disk image'],
  [/\.(mp3|wav|m4a|aac|flac|ogg|opus|wma|aiff?|mid|midi)$/i, 'Sound'],
  [/\.(mp4|mov|mkv|avi|webm|wmv|m4v|mpe?g|3gp|flv)$/i, 'Video'],
  [/\.(ttf|otf|woff2?|eot)$/i, 'Font'],
  [/\.(sqlite3?|db3?|mdb|accdb|parquet|dbf)$/i, 'Database'],
  [/\.(psd|ai|fig|sketch|xd|indd|afdesign|afphoto|kra|xcf|cdr)$/i, 'Design file'],
  [/\.(blend|fbx|glb|stl|3mf|max|c4d|skp|3ds|dwg|step|stp|usdz)$/i, '3D or CAD file'],
  [/\.(cr2|cr3|nef|arw|dng|raf|orf|rw2)$/i, 'Raw photo'],
];
export const namedKind = (name: string) => NAMED.find(([is]) => is.test(name))?.[1] || '';
