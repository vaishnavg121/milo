import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ambientDuration,
  ambientEase,
  contrast,
  defaultStudio,
  defaultLayout,
  palettes,
  readableAccent,
  resolveTheme,
  studioForLegacy,
} from '../../src/shared/appearance';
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
test('unset studio preferences are Milo green on a still background, and saved themes take precedence', () => {
  assert.equal(studioForLegacy('obsidian'), defaultStudio);
  assert.equal(defaultStudio.background, 'solid');
  assert.equal(defaultStudio.palette, 'milo');
  assert.equal(defaultStudio.motion, 'normal');
  assert.equal(studioForLegacy('warm').palette, 'sunset');
  assert.equal(studioForLegacy('warm').motion, 'off');
  const custom = { ...defaultStudio, base: 'light' as const };
  assert.equal(studioForLegacy('warm', custom), custom);
  // The soft backgrounds end once, the colours stay; whoever chooses one again afterwards keeps it.
  const soft = { ...custom, version: 2 as const, palette: 'sunset' as const, background: 'radial' as const };
  assert.deepEqual(studioForLegacy('obsidian', soft), { ...soft, version: 3, background: 'solid' });
  assert.equal(studioForLegacy('obsidian', { ...soft, version: 3 }).background, 'radial');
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
    { gradientIntensity: 101 },
    { animationSpeed: 0 },
    { motion: 'ignore-system' },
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
      colors: palettes[4].colors,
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
test('every theme keeps its text readable, even on the brightest moving background', () => {
  for (const base of ['dark', 'black', 'light'] as const)
    for (const palette of palettes)
      for (const gradientIntensity of [0, 26, 100]) {
        const theme = resolveTheme({ ...defaultStudio, base, colors: palette.colors, palette: palette.id, gradientIntensity });
        for (const background of [theme.background, theme.surface, theme.sidebar, theme.raised])
          for (const color of [...Object.values(theme.text), theme.accentText]) assert.ok(contrast(color, background) >= 4.5, `${base} ${palette.id} ${color} on ${background}`);
        assert.ok(contrast(theme.text.text, theme.surface) >= 7);
      }
});
test('the background moves in about 12 steps a second, eased, with its three layers in step', () => {
  for (const speed of [10, 35, 100]) {
    const seconds = ambientDuration(speed);
    const stops = ambientEase(seconds).match(/^linear\((.*)\)$/)![1].split(', ').map((s) => s.replace(/%/g, '').split(' ').map(Number));
    assert.equal(stops.length % 3, 0);
    assert.ok(Math.abs(stops.length / (seconds / 2) - 12) <= 1, `${stops.length} steps in ${seconds / 2}s`);
    assert.deepEqual([stops[0][0], stops[0][1], stops.at(-1)![2]], [0, 0, 100]);
    stops.slice(1).forEach((s, i) => assert.ok(s[0] > stops[i][0] && s[1] === stops[i][2]));
  }
});
