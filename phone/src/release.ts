/** Milo's phone app as it is published on GitHub: the tag `phone-v0.1.<build>`, the file, and the key it is signed with. */
export type PhoneRelease = { build: number; version: string; url: string; bytes: number; sha256: string; /** The fingerprint of its key. Android replaces an app only with one of the same key. */ key: string };
export const RELEASES = 'https://github.com/vaishnavg121/milo/releases';
export const RELEASES_API = 'https://api.github.com/repos/vaishnavg121/milo/releases?per_page=100';
export const FILE = 'Milo-phone.apk';

/** The newest one after `build`, or null. What has no checksum or no key does not count. */
export function newestPhone(list: unknown, build: number): PhoneRelease | null {
  let best: PhoneRelease | null = null;
  for (const r of Array.isArray(list) ? list : []) {
    const tag = String(r?.tag_name ?? '');
    const number = Number(/^phone-v0\.1\.(\d{1,9})$/.exec(tag)?.[1]);
    if (r?.draft || !(number > (best?.build ?? build))) continue;
    const file = Array.isArray(r.assets) ? r.assets.find((a: { name?: unknown }) => a?.name === FILE) : null;
    const sha256 = /^sha256:([0-9a-f]{64})$/.exec(file?.digest)?.[1];
    const key = /^Key: ([0-9a-f]{64})\s*$/m.exec(r.body)?.[1];
    if (sha256 && key && Number.isSafeInteger(file.size) && file.size > 0)
      best = { build: number, version: tag.slice('phone-v'.length), url: `${RELEASES}/download/${tag}/${FILE}`, bytes: file.size, sha256, key };
  }
  return best;
}
