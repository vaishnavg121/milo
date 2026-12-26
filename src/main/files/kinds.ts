/** What a picture is by its first bytes, whatever its name says. */
export function pictureType(data: Buffer): string | null {
  const word = (from: number, to: number) => data.toString('latin1', from, to);
  if (data.length < 12) return null;
  if (data.readUInt32BE(0) === 0x89504e47) return 'image/png';
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (word(0, 4) === 'GIF8') return 'image/gif';
  if (word(0, 4) === 'RIFF' && word(8, 12) === 'WEBP') return 'image/webp';
  if (word(0, 2) === 'BM' && data.readUInt32LE(6) === 0) return 'image/bmp';
  if (['II*\0', 'MM\0*'].includes(word(0, 4))) return 'image/tiff';
  if (data.readUInt32BE(0) === 0x00000100 && data.readUInt16LE(4) < 100) return 'image/x-icon';
  if (word(4, 8) === 'ftyp') {
    const brands = word(8, Math.min(data.length, data.readUInt32BE(0), 64));
    if (/avif|avis/.test(brands)) return 'image/avif';
    if (/hei[cxmsf]|hevc|mif1/.test(brands)) return 'image/heic';
  }
  return null;
}

/** Text in the encodings that Windows programs write. Null when it is no text. */
export function plainText(data: Buffer): string | null {
  const wide = data[0] === 0xff && data[1] === 0xfe ? 'utf-16le' : data[0] === 0xfe && data[1] === 0xff ? 'utf-16be' : null;
  if (wide) return new TextDecoder(wide).decode(data);
  if (data.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    // An old single-byte text, as long as it holds no control characters.
    const strange = data.subarray(0, 65536).reduce((n, b) => n + (b < 9 || (b > 13 && b < 32) ? 1 : 0), 0);
    return strange ? null : new TextDecoder('windows-1252').decode(data);
  }
}
