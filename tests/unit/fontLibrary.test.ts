// v0.10.5 font library: name tables read from real font files, Fontsource catalog and downloads
// through a fake network (license check, host allowlist, atomic writes, license file kept), imports
// validated by content, removal limited to Milo's own fonts, served paths that cannot escape.
import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FontLibrary } from '../../src/main/fontLibrary';
import { BUNDLED_FONTS, fontFaceCss, fontKind, readFontNames } from '../../src/shared/fontLibrary';
import { COMIC_SANS, QUICK_FONTS, familiesFromRegistry, normalizeTypography, withRecent } from '../../src/shared/typography';

const fontsDir = path.join(process.env.SystemRoot || 'C:\\Windows', 'Fonts');
const woff2 = (n = 64) => {
  const b = new Uint8Array(n);
  b.set([0x77, 0x4f, 0x46, 0x32]); // "wOF2"
  return b;
};
const LICENSE = 'SIL OPEN FONT LICENSE Version 1.1 '.repeat(20);
const meta = (id: string, license = 'OFL-1.1') => ({
  id,
  family: id === 'kalam' ? 'Kalam' : 'Patrick Hand',
  category: 'handwriting',
  license,
  variable: false,
  weights: [400, 700],
  styles: ['normal', 'italic'],
  defSubset: 'latin',
  npmVersion: '5.2.1',
  variants: Object.fromEntries(
    ['400', '700'].map((w) => [w, { normal: { latin: { url: { woff2: `https://cdn.jsdelivr.net/fontsource/fonts/${id}@5.2.1/latin-${w}-normal.woff2` } } }, italic: { latin: { url: { woff2: `https://cdn.jsdelivr.net/fontsource/fonts/${id}@5.2.1/latin-${w}-italic.woff2` } } } }]),
  ),
});

function fakeFetch(log: string[], overrides: Record<string, () => unknown> = {}) {
  return async (url: string) => {
    log.push(url);
    const body = overrides[url]?.() ?? (url.endsWith('/v1/fonts') ? [{ id: 'patrick-hand', family: 'Patrick Hand', category: 'handwriting', license: 'OFL-1.1', variable: false, weights: [400], styles: ['normal'], type: 'google' }, { id: 'material-icons', family: 'Material Icons', category: 'icons', license: 'Apache-2.0', weights: [400], styles: ['normal'] }] : url.includes('/v1/fonts/') ? meta(url.split('/').pop()!) : url.endsWith('/LICENSE') ? LICENSE : woff2());
    const bytes = body instanceof Uint8Array ? body : new TextEncoder().encode(typeof body === 'string' ? body : JSON.stringify(body));
    return { ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, text: async () => new TextDecoder().decode(bytes) };
  };
}

test('font names come from the files themselves: Comic Sans MS (when installed) and Arial', { skip: !existsSync(path.join(fontsDir, 'arial.ttf')) }, () => {
  const arial = readFontNames(new Uint8Array(readFileSync(path.join(fontsDir, 'arial.ttf'))));
  assert.equal(arial.family, 'Arial');
  assert.equal(fontKind(new Uint8Array(readFileSync(path.join(fontsDir, 'arial.ttf')))), 'ttf');
  if (existsSync(path.join(fontsDir, 'comic.ttf'))) {
    const comic = readFontNames(new Uint8Array(readFileSync(path.join(fontsDir, 'comic.ttf'))));
    assert.equal(comic.family, 'Comic Sans MS');
    assert.match(`${comic.manufacturer} ${comic.trademark}`, /Microsoft/i);
    const bold = readFontNames(new Uint8Array(readFileSync(path.join(fontsDir, 'comicbd.ttf'))));
    assert.equal(bold.subfamily, 'Bold');
  }
  // Garbage never throws.
  assert.equal(readFontNames(new Uint8Array([1, 2, 3])).family, null);
});

test('registry entries keep their files per style', () => {
  const fonts = familiesFromRegistry(['    Comic Sans MS (TrueType)    REG_SZ    comic.ttf', '    Comic Sans MS Bold (TrueType)    REG_SZ    comicbd.ttf', '    Comic Sans MS Italic (TrueType)    REG_SZ    comici.ttf'].join('\n'));
  assert.deepEqual(fonts[0].files, [
    { file: 'comic.ttf', style: 'Regular' },
    { file: 'comicbd.ttf', style: 'Bold' },
    { file: 'comici.ttf', style: 'Italic' },
  ]);
});

test('typography: new categories default to following their parent, weights snap, lists are cleaned', () => {
  const t = normalizeTypography({ chat: 'Comic Sans MS', uiWeight: 333, favorites: ['Inter', 'Inter', 'bad"name'], recent: Array(20).fill('Arial') } as never);
  assert.equal(t.sideChat, null);
  assert.equal(t.editor, null);
  assert.equal(t.uiWeight, 300);
  assert.deepEqual(t.favorites, ['Inter']);
  assert.deepEqual(t.recent, ['Arial']);
  assert.equal(t.codeLigatures, true);
  assert.deepEqual(withRecent(['A', 'B'], 'B'), ['B', 'A']);
  assert.equal(normalizeTypography(undefined).sideChatSize, null);
});

test('catalog and downloads: Fontsource only, license-checked, complete or nothing, license kept, removable', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-fonts-'));
  const log: string[] = [];
  try {
    const lib = new FontLibrary({ userRoot: path.join(root, 'user'), bundledRoot: path.join(root, 'bundled'), fetch: fakeFetch(log) as never });
    const c = await lib.catalog();
    assert.deepEqual(c.fonts.map((f) => f.id), ['patrick-hand'], 'icon fonts are left out');
    assert.equal(c.error, '');
    // Cached: a second read makes no request.
    const before = log.length;
    await lib.catalog();
    assert.equal(log.length, before);

    const f = await lib.download('patrick-hand');
    assert.equal(f.family, 'Patrick Hand');
    assert.equal(f.faces.length, 4);
    assert.equal(f.licenseFile, 'LICENSE');
    assert.equal(readFileSync(path.join(root, 'user', 'patrick-hand', 'LICENSE'), 'utf8'), LICENSE);
    assert.ok(log.every((u) => /^https:\/\/(api\.fontsource\.org|cdn\.jsdelivr\.net)\//.test(u)), 'only Fontsource hosts');
    const library = await lib.library();
    assert.deepEqual(library.local.map((l) => l.id), ['patrick-hand']);
    assert.match(fontFaceCss(library.local), /font-family:"Patrick Hand";src:url\("\/user-fonts\/patrick-hand\/patrick-hand-latin-400-normal\.woff2"\)/);
    // Served files stay inside the font folders.
    assert.ok(await lib.served('user-fonts', ['patrick-hand', 'patrick-hand-latin-400-normal.woff2']));
    assert.equal(await lib.served('user-fonts', ['..', 'catalog.json']), null);
    assert.equal(await lib.served('user-fonts', ['patrick-hand', '..\\..\\x.woff2']), null);
    assert.equal(await lib.served('bundled-fonts', ['patrick-hand', 'meta.json']), null);

    // A license Milo does not download for you.
    const strict = new FontLibrary({ userRoot: path.join(root, 'user'), bundledRoot: path.join(root, 'bundled'), fetch: fakeFetch(log, { 'https://api.fontsource.org/v1/fonts/kalam': () => meta('kalam', 'Proprietary') }) as never });
    await assert.rejects(strict.download('kalam'), /licensed Proprietary/);
    // A download that is not a font, or a missing license: nothing is kept (no temp folder either).
    const broken = new FontLibrary({ userRoot: path.join(root, 'user'), bundledRoot: path.join(root, 'bundled'), fetch: fakeFetch(log, { 'https://cdn.jsdelivr.net/fontsource/fonts/kalam@5.2.1/latin-700-italic.woff2': () => new TextEncoder().encode('<html>') }) as never });
    await assert.rejects(broken.download('kalam'), /not a WOFF2/);
    const unlicensed = new FontLibrary({ userRoot: path.join(root, 'user'), bundledRoot: path.join(root, 'bundled'), fetch: fakeFetch(log, { 'https://cdn.jsdelivr.net/npm/@fontsource/kalam@5.2.1/LICENSE': () => 'x' }) as never });
    await assert.rejects(unlicensed.download('kalam'), /license text/);
    assert.deepEqual((await readdir(path.join(root, 'user'))).sort(), ['catalog.json', 'patrick-hand']);
    await assert.rejects(lib.download('../etc'), /Unknown font/);

    assert.equal(await lib.remove('patrick-hand'), true);
    assert.equal(existsSync(path.join(root, 'user', 'patrick-hand')), false);
    await assert.rejects(lib.remove('inter'), /Only downloaded or imported/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('imports: validated by content (not extension), named from the file, copied into Milo only', { skip: !existsSync(path.join(fontsDir, 'arial.ttf')) }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-fonts-import-'));
  try {
    const lib = new FontLibrary({ userRoot: path.join(root, 'user'), bundledRoot: path.join(root, 'bundled'), fetch: fakeFetch([]) as never });
    const [arial] = await lib.importFiles([path.join(fontsDir, 'arial.ttf'), path.join(fontsDir, 'arialbd.ttf')]);
    assert.equal(arial.family, 'Arial');
    assert.equal(arial.source, 'imported');
    assert.deepEqual(arial.weights, [400, 700]);
    assert.match(arial.license, /check its license/);
    const fake = path.join(root, 'fake.ttf');
    await writeFile(fake, 'not a font at all');
    await assert.rejects(lib.importFiles([fake]), /not a valid TTF/);
    const renamed = path.join(root, 'evil.woff2');
    await writeFile(renamed, readFileSync(path.join(fontsDir, 'arial.ttf')));
    await assert.rejects(lib.importFiles([renamed]), /not a valid WOFF2/);
    await assert.rejects(lib.importFiles([path.join(root, 'x.exe')]), /not a TTF/);
    assert.equal(existsSync(path.join(fontsDir, `${arial.id}`)), false, 'nothing is written to the system font folder');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('host allowlist: a font URL anywhere else is refused before any request', async () => {
  const log: string[] = [];
  const lib = new FontLibrary({ userRoot: path.join(tmpdir(), 'unused'), bundledRoot: path.join(tmpdir(), 'unused'), fetch: fakeFetch(log, { 'https://api.fontsource.org/v1/fonts/patrick-hand': () => ({ ...meta('patrick-hand'), variants: { '400': { normal: { latin: { url: { woff2: 'https://evil.example/x.woff2' } } } } }, weights: [400], styles: ['normal'] }) }) as never });
  await assert.rejects(lib.download('patrick-hand'), /only from Fontsource/);
  assert.ok(!log.some((u) => u.includes('evil.example')));
});

test('the bundling script copies exactly the families the app lists, and every quick font is one of them', () => {
  const script = readFileSync('scripts/bundle-fonts.mjs', 'utf8');
  const copied = [...script.matchAll(/\{ id: '([^']+)', pkg: '([^']+)', family: '([^']+)', category: '([^']+)', variable: (true|false) \}/g)].map((m) => m.slice(1, 6).join('|'));
  assert.deepEqual(copied, BUNDLED_FONTS.map((f) => [f.id, f.pkg, f.family, f.category, f.variable].join('|')));
  const here = new Set([...BUNDLED_FONTS.map((f) => f.family), COMIC_SANS]);
  assert.deepEqual(QUICK_FONTS.filter((f) => f.family && !here.has(f.family)), []);
});
