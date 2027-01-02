import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  contrast,
  defaultStudio,
  defaultLayout,
  PALETTE_IDS,
  palettes,
  readableAccent,
  resolveTheme,
  studioForLegacy,
  type OldStudio,
  type PlainStudio,
  calmFor,
  studioForOlder,
  studioWithNewer,
  THEME_IDS,
  type ThemeStudio,
} from '../../src/shared/appearance';
import { blend, LOOK_IDS, lookGroups, lookColours } from '../../src/shared/looks';
import { WAY_NAMES, WAYS } from '../../src/shared/ways';
import { schemas } from '../../src/shared/validation';
import { Repository } from '../../src/main/database';

test('all base themes and palette accents produce readable foregrounds', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21);
  assert.equal(contrast('#777777', '#777777'), 1);
  for (const palette of palettes)
    for (const base of ['dark', 'light', 'black'] as const) {
      const resolved = resolveTheme({ ...defaultStudio, base, colors: palette.colors });
      assert.ok(contrast(resolved.accentText, resolved.surface) >= 4.5, `${palette.name}/${base}`);
      assert.ok(contrast(resolved.onAccent, resolved.primary) >= 4.5, `${palette.name} button`);
    }
  for (const color of ['#000000', '#ffffff', '#777777', '#ff0000', '#0000ff', '#00ff00'])
    for (const background of ['#20212b', '#ffffff', '#111116'])
      assert.ok(contrast(readableAccent(color, background), background) >= 4.5);
});
test('single, dual, triple accents and System resolution stay independent', () => {
  const single = resolveTheme({ ...defaultStudio, accentMode: 'single' });
  assert.equal(single.secondary, single.primary);
  assert.equal(single.tertiary, single.primary);
  const dual = resolveTheme({...defaultStudio,accentMode:'dual'});
  assert.notEqual(dual.secondary, dual.primary);
  assert.equal(dual.tertiary, dual.primary);
  const triple = resolveTheme({ ...defaultStudio, accentMode: 'triple' });
  assert.notEqual(triple.tertiary, triple.primary);
  assert.notEqual(triple.tertiary, triple.secondary);
  assert.equal(resolveTheme({ ...defaultStudio, base: 'system' }, true).base, 'light');
  assert.equal(resolveTheme({ ...defaultStudio, base: 'system' }, false).base, 'dark');
});
test('unset studio preferences are Milo green, and saved themes keep their colours without the old moving background', () => {
  assert.equal(studioForLegacy('obsidian'), defaultStudio);
  assert.equal(defaultStudio.palette, 'milo');
  assert.equal(studioForLegacy('warm').palette, 'sunset');
  const custom = { ...defaultStudio, base: 'light' as const };
  assert.equal(studioForLegacy('warm', custom), custom);
  const soft: OldStudio = { ...custom, version: 3, palette: 'sunset', colors: ['#e6b38c', '#dfa29e', '#c7abd3'], accentMode: 'dual', glass: 'frosted', background: 'radial', motion: 'subtle', gradientIntensity: 60, animationSpeed: 40 };
  assert.deepEqual(studioForLegacy('obsidian', soft), { ...defaultStudio, base: 'light', palette: 'sunset', colors: soft.colors, accentMode: 'dual', glass: 'frosted' });
  // a.36 to a.66: everything stays, and the new settings start at their defaults.
  const plain: PlainStudio = { version: 4, base: 'black', palette: 'plum', colors: soft.colors, accentMode: 'dual', glass: 'off' };
  assert.deepEqual(studioForLegacy('obsidian', plain), { ...defaultStudio, ...plain, version: 5, night: 'black' });
  assert.ok(schemas['preferences.update'].safeParse({ themeStudio: plain }).success, 'an older phone app still sends this');
  // Whoever never chose colours before the redesign gets the new ones.
  assert.deepEqual(studioForLegacy('obsidian', { ...soft, version: 1, palette: 'aurora' }).colors, defaultStudio.colors);
  assert.equal(studioForLegacy('obsidian', { ...soft, version: 1 }).palette, 'sunset');
  // What an old version saved can be saved again.
  assert.ok(schemas['preferences.update'].safeParse({ themeStudio: studioForLegacy('obsidian', { ...soft, palette: 'obsidian' }) }).success);
});
test('every preset has as many colours as it says, and they are told apart', () => {
  assert.equal(new Set(palettes.map((p) => p.id)).size, PALETTE_IDS.length - 1);
  for (const p of palettes) {
    assert.equal(new Set(p.colors).size, { single: 1, dual: 2, triple: 3 }[p.tones], p.name);
    assert.equal(p.description.split(' · ').length, new Set(p.colors).size, p.name);
    const { containers, primary, secondary } = resolveTheme({ ...defaultStudio, palette: p.id, colors: p.colors, accentMode: p.tones });
    assert.equal(primary === secondary, p.tones === 'single', p.name);
    assert.ok(contrast(containers.onSecondary, containers.secondary) >= 4.5 && contrast(containers.onTertiary, containers.tertiary) >= 4.5, p.name);
  }
});
test('nothing in Milo is painted with a gradient', () => {
  // These draw a shape with hard edges in one colour: the two halves of the tool panel, the feet of its tabs, a dashed line.
  const shapes = ['linear-gradient(var(--bg) 42px, var(--surface) 42px)', 'radial-gradient(circle at 0 0, transparent 11.5px, var(--surface) 12px)', 'radial-gradient(circle at 100% 0, transparent 11.5px, var(--surface) 12px)', 'repeating-linear-gradient(90deg, var(--accent) 0 5px, transparent 5px 10px)'];
  for (const root of ['src', 'phone/src'])
    for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(css|tsx?)$/.test(f))) {
      // The one exception, asked for on 1 January 2027: the change between light and dark spreads gradually.
      if (file.endsWith('spread.ts')) continue;
      // Parts for the websites that users build, not for Milo's own windows.
      if (file.startsWith('sitekit')) continue;
      const text = shapes.reduce((t, shape) => t.replaceAll(shape, ''), readFileSync(join(root, file), 'utf8'));
      assert.doesNotMatch(text, /gradient\(|Gradient\b/, file);
    }
});
test('theme and panel IPC extensions reject CSS injection and unsafe values', () => {
  const valid = schemas['preferences.update'].safeParse({
    themeStudio: defaultStudio,
    workspaceLayout: defaultLayout,
    chatHistoryCollapsed: true,
  });
  assert.ok(valid.success);
  for (const patch of [
    { colors: ['url(https://evil.example)', '#ffffff', '#000000'] },
    { palette: 'neon' },
    { background: 'aurora' },
    { extra: 'no' },
  ])
    assert.equal(
      schemas['preferences.update'].safeParse({ themeStudio: { ...defaultStudio, ...patch } })
        .success,
      false,
    );
  assert.equal(
    schemas['preferences.update'].safeParse({ workspaceLayout: { ...defaultLayout, explorer: 90 } })
      .success,
    false,
  );
  assert.equal(
    schemas['preferences.update'].safeParse({
      workspaceLayout: { ...defaultLayout, projectId: '../outside' },
    }).success,
    false,
  );
});
test('appearance and workspace settings survive reopen without migrating or changing project data', () => {
  const directory = mkdtempSync(join(tmpdir(), 'milo-appearance-')),
    filename = join(directory, 'milo.sqlite3');
  let repo = new Repository(filename);
  try {
    const project = repo.createProject('Existing source', 'Preserve me', null);
    const chat = repo.createChat('Existing conversation', project.id);
    repo.saveMessage(chat.id, 'Keep this content.');
    const theme = {
      ...defaultStudio,
      base: 'black' as const,
      palette: 'cosmic' as const,
      colors: palettes.find((p) => p.id === 'cosmic')!.colors,
      accentMode: 'triple' as const,
    };
    const layout = { ...defaultLayout, projectId: project.id, focus: true, agent: 34 };
    repo.updatePreferences({
      themeStudio: theme,
      workspaceLayout: layout,
      chatHistoryCollapsed: true,
    });
    repo.close();
    repo = new Repository(filename);
    assert.deepEqual(repo.preferences().themeStudio, theme);
    assert.deepEqual(repo.preferences().workspaceLayout, layout);
    assert.equal(repo.chat(chat.id).messages[0].content, 'Keep this content.');
    assert.equal(repo.project(project.id).description, 'Preserve me');
    assert.equal(
      (repo.db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version,
      9,
    );
  } finally {
    repo.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
test('every theme keeps its text readable', () => {
  for (const base of ['dark', 'black', 'light'] as const)
    for (const palette of palettes) {
      const theme = resolveTheme({ ...defaultStudio, base, colors: palette.colors, palette: palette.id, accentMode: palette.tones });
      for (const background of [theme.background, theme.surface, theme.sidebar, theme.raised])
        for (const color of [...Object.values(theme.text), theme.accentText]) assert.ok(contrast(color, background) >= 4.5, `${base} ${palette.id} ${color} on ${background}`);
      assert.ok(contrast(theme.text.text, theme.surface) >= 7);
    }
});
test('the calm palettes: all there, each with a name of its own, and readable on every surface and on the dots', () => {
  assert.equal(LOOK_IDS.length, 146);
  assert.equal(lookGroups.length, 9);
  const names = [...lookGroups.flatMap((g) => g.looks.map((l) => l.name)), ...palettes.map((p) => p.name)];
  assert.equal(new Set(names).size, 164);
  assert.ok(!LOOK_IDS.some((id) => (PALETTE_IDS as readonly string[]).includes(id)));
  for (const id of [...LOOK_IDS, ...palettes.map((p) => p.id)])
    for (const base of ['dark', 'light', 'black'] as const) {
      const preset = palettes.find((p) => p.id === id);
      const colors = preset?.colors || lookColours(id);
      const theme = resolveTheme({ ...defaultStudio, base, palette: id, colors: [0, 1, 2].map((i) => colors[i % colors.length]) as [string, string, string], accentMode: preset?.tones || 'triple' });
      const at = `${id} ${base}`;
      for (const ground of [theme.background, theme.sidebar, theme.surface, theme.raised, theme.highest]) {
        assert.ok(contrast(theme.text.text, ground) >= 7, at);
        for (const color of [...Object.values(theme.text), theme.accentText, theme.secondaryText]) assert.ok(contrast(color, ground) >= 4.45, `${at} ${color} on ${ground}`);
      }
      const c = theme.containers;
      for (const [on, under] of [[theme.onAccent, theme.primary], [c.onPrimary, c.primary], [c.onSecondary, c.secondary], [c.onTertiary, c.tertiary], [c.onDanger, c.danger]]) assert.ok(contrast(on, under) >= 4.5, `${at} ${on} on ${under}`);
      assert.equal(theme.dots.length, 15, at);
      const calm = calmFor(theme);
      assert.ok(calm > 0.05, `${at}: the dots cannot be seen behind words`);
      for (const dot of theme.dots) assert.ok(contrast(theme.text.text, blend(theme.background, dot, calm)) >= 7, at);
    }
});
test('a warning stands out where the palette itself is red', () => {
  const colourful = (hex: string) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v); };
  for (const palette of ['crimson-rose', 'burgundy-rose', 'sakura', 'cranberry-snow'])
    for (const base of ['dark', 'light'] as const) {
      const theme = resolveTheme({ ...defaultStudio, palette, base });
      assert.ok(colourful(theme.text.danger) > colourful(theme.accentText) * 1.8, `${palette} ${base}`);
      assert.ok(colourful(theme.containers.danger) > colourful(theme.containers.primary) * 1.8, `${palette} ${base}`);
    }
});
test('all 69 ways of moving are there, and only known ones can be saved', () => {
  assert.deepEqual(WAYS.map((g) => g.ways.length), [29, 30, 10]);
  assert.equal(WAY_NAMES.length, 69);
  const save = (moving: object) => schemas['preferences.update'].safeParse({ themeStudio: { ...defaultStudio, moving: { ...defaultStudio.moving, ...moving } } }).success;
  assert.ok(save({ way: 'Milk in tea', strength: 'calm', dots: 'finer', speed: 'slow', on: false }));
  assert.ok(!save({ way: 'v=1.;}' }) && !save({ speed: 9 }));
});

test('a theme also goes to a computer with an older Milo, and the phone keeps what that one does not know', () => {
  const studio = { ...defaultStudio, palette: THEME_IDS.find((id) => !(PALETTE_IDS as readonly string[]).includes(id))!, colors: ['#111111', '#222222', '#333333'] } as ThemeStudio;
  const older = studioForOlder(studio);
  assert.deepEqual(Object.keys(older).sort(), ['accentMode', 'base', 'colors', 'glass', 'palette', 'version']);
  assert.equal(older.version, 4);
  assert.equal(older.palette, 'custom');
  assert.deepEqual(studioWithNewer({ ...defaultStudio, ...older, version: studio.version } as ThemeStudio, studio), studio);
  // Colours that were changed on that computer win over the palette that was chosen here.
  assert.equal(studioWithNewer({ ...studio, palette: 'custom', colors: ['#444444', '#222222', '#333333'] } as ThemeStudio, studio).palette, 'custom');
});
