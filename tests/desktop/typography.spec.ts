// v0.10.4 Journey C: installed fonts, Comic Sans MS, independent categories, live update, restart.
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { openPage } from '../support/ui';

const out = 'artifacts/v0.10.4-verification/typography';

test('typography: Comic Sans MS for interface and conversation, Consolas for code, independent terminal font, persisted across restart', async () => {
  test.setTimeout(240000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-typography-'));
  const env = environment(path.join(root, 'data'));
  let app = await electron.launch({ args: ['.'], env });
  let page = await app.firstWindow();
  try {
    const list = await page.evaluate(async () => (window as any).milo.invoke('fonts.list', undefined));
    expect(list.ok).toBe(true);
    const families: string[] = list.value.fonts.map((f: { family: string }) => f.family);
    expect(families.length).toBeGreaterThan(20);
    // Windows ships Comic Sans MS; the test asserts what this computer actually has.
    const comic = families.includes('Comic Sans MS');
    test.skip(!comic, 'Comic Sans MS is not installed on this computer');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'Appearance', exact: true }).click();
    await openPage(page, 'Typography');
    const group = page.locator('#typography');
    await group.scrollIntoViewIfNeeded();
    await expect(group.getByLabel('Interface font family')).toBeVisible();
    await page.screenshot({ path: `${out}/01-font-selector.png` });
    // Search, then choose: the picker lists installed fonts.
    await group.getByLabel('Search interface fonts').fill('comic');
    await group.getByLabel('Interface font family').selectOption('Comic Sans MS');
    await group.getByLabel('Conversation font family').selectOption('Comic Sans MS');
    await group.getByLabel('Code font family').selectOption('Consolas');
    if (families.includes('Courier New')) await group.getByLabel('Terminal font family').selectOption('Courier New');
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontFamily)).toContain('Comic Sans MS');
    // All four choices are saved (quick successive changes never lose one).
    if (families.includes('Courier New'))
      await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font-terminal'))).toContain('Courier New');
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font-mono'))).toContain('Consolas');
    const vars = await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      return { chat: s.getPropertyValue('--font-chat'), mono: s.getPropertyValue('--font-mono'), terminal: s.getPropertyValue('--font-terminal'), nav: getComputedStyle(document.querySelector('.settings-categories button')!).fontFamily };
    });
    expect(vars.chat).toContain('Comic Sans MS');
    expect(vars.mono).toContain('Consolas');
    expect(vars.nav).toContain('Comic Sans MS');
    if (families.includes('Courier New')) expect(vars.terminal).toContain('Courier New');
    // The browser actually renders it (the face resolves to an installed font).
    expect(await page.evaluate(() => document.fonts.check('16px "Comic Sans MS"'))).toBe(true);
    await group.getByLabel('Typography preview').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/02-comic-sans-preview.png` });
    await group.getByLabel('Conversation text size').fill('17');
    await group.getByLabel('Conversation text size').blur();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font-chat-size'))).toBe('17px');

    // Restart: the choices persist.
    await app.close();
    app = await electron.launch({ args: ['.'], env });
    page = await app.firstWindow();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontFamily)).toContain('Comic Sans MS');
    const after = await page.evaluate(async () => (await (window as any).milo.invoke('snapshot', undefined)).value.preferences.typography);
    expect(after.ui).toBe('Comic Sans MS');
    expect(after.chat).toBe('Comic Sans MS');
    expect(after.code).toBe('Consolas');
    expect(after.chatSize).toBe(17);
    await page.screenshot({ path: `${out}/03-after-restart-comic-sans.png` });
    // Reset returns to the defaults.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'Appearance', exact: true }).click();
    await openPage(page, 'Typography');
    await page.locator('#typography').getByRole('button', { name: 'Reset fonts', exact: true }).click();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontFamily)).not.toContain('Comic Sans MS');
  } finally {
    await app.close();
  }
});
