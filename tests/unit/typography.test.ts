import assert from 'node:assert/strict';
import test from 'node:test';
import { cssFamily, DEFAULT_STACK, familiesFromRegistry, normalizeTypography, SAFE_FAMILY } from '../../src/shared/typography';

const sample = `
HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts
    Arial (TrueType)    REG_SZ    arial.ttf
    Arial Black (TrueType)    REG_SZ    ariblk.ttf
    Arial Bold Italic (TrueType)    REG_SZ    arialbi.ttf
    Comic Sans MS (TrueType)    REG_SZ    comic.ttf
    Comic Sans MS Bold (TrueType)    REG_SZ    comicbd.ttf
    Segoe UI Variable (TrueType)    REG_SZ    SegUIVar.ttf
    Cambria & Cambria Math (TrueType)    REG_SZ    cambria.ttc
    Cascadia Code SemiBold (OpenType)    REG_SZ    CascadiaCode-SemiBold.otf
    Bad"Name (TrueType)    REG_SZ    x.ttf
`;

test('installed families come from the font registry, once each, with their styles', () => {
  const fonts = familiesFromRegistry(sample);
  const names = fonts.map((f) => f.family);
  assert.deepEqual(names, ['Arial', 'Arial Black', 'Cambria', 'Cambria Math', 'Cascadia Code', 'Comic Sans MS', 'Segoe UI Variable']);
  assert.deepEqual(fonts.find((f) => f.family === 'Comic Sans MS')!.styles, ['Bold', 'Regular']);
  assert.equal(fonts.find((f) => f.family === 'Cascadia Code')!.monospace, true);
  assert.equal(fonts.find((f) => f.family === 'Arial')!.monospace, false);
  assert.ok(!names.some((n) => n.includes('"')), 'unsafe names are dropped');
});

test('a chosen family keeps its category fallback; unsafe names never reach CSS', () => {
  assert.equal(cssFamily('ui', 'Comic Sans MS'), `"Comic Sans MS", "Comic Relief", ${DEFAULT_STACK.ui}`);
  assert.equal(cssFamily('code', null), DEFAULT_STACK.code);
  assert.equal(cssFamily('chat', 'x"; background: url(evil)'), DEFAULT_STACK.chat);
  assert.ok(!SAFE_FAMILY.test('a}b'));
});

test('typography preferences are normalised and clamped', () => {
  const t = normalizeTypography({ ui: 'Comic Sans MS', chatSize: 99, chatLineHeight: 0.5, terminal: 'evil;"' } as any);
  assert.equal(t.ui, 'Comic Sans MS');
  assert.equal(t.chatSize, 22);
  assert.equal(t.chatLineHeight, 1.2);
  assert.equal(t.terminal, null);
  assert.equal(normalizeTypography(undefined).code, null);
});
