// The outline around what has the keyboard: whole on every page. A list that scrolls cuts off what stands over its edge
// (the owner saw it on the search field of the Skills page). STUB CLIs; disposable profile.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

/** Gives each control in view the keyboard, and names the ones whose outline is cut off by something around them. */
const cut = (page: Page) => page.evaluate(() => {
  const faults: string[] = [];
  const was = document.activeElement as HTMLElement | null;
  const open = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
  for (const e of open.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], summary, [tabindex="0"]')) {
    if (e.matches(':disabled') || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    e.scrollIntoView({ block: 'center', inline: 'nearest' });
    e.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
    if (document.activeElement !== e) continue;
    const look = getComputedStyle(e);
    const wide = look.outlineStyle === 'none' ? 0 : parseFloat(look.outlineWidth) + parseFloat(look.outlineOffset);
    if (wide <= 0) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    for (let box = e.parentElement; box; box = box.parentElement) {
      const s = getComputedStyle(box);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') { if (s.position === 'fixed') break; continue; }
      const b = box.getBoundingClientRect();
      const left = b.left + box.clientLeft, top = b.top + box.clientTop;
      const over = { left: left - (r.left - wide), right: r.right + wide - (left + box.clientWidth), top: top - (r.top - wide), bottom: r.bottom + wide - (top + box.clientHeight) };
      const sides = Object.entries(over).filter(([side, n]) => n > 0.6
        // Scrolled away from the edge it would be whole.
        && !(side === 'top' && box!.scrollTop > 0) && !(side === 'bottom' && box!.scrollTop + box!.clientHeight < box!.scrollHeight - 1)
        && !(side === 'left' && box!.scrollLeft > 0) && !(side === 'right' && box!.scrollLeft + box!.clientWidth < box!.scrollWidth - 1));
      if (sides.length) {
        faults.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ').join('.')} "${(e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || '').trim().slice(0, 40)}" in .${String(box.className).split(' ').join('.')}: ${sides.map(([side, n]) => `${side} ${n.toFixed(1)}`).join(', ')}`);
        break;
      }
    }
  }
  was?.focus?.();
  return [...new Set(faults)];
});

test('the outline of what has the keyboard is never cut off', async () => {
  test.setTimeout(180_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-outline-'));
  const project = path.join(root, 'project');
  const data = path.join(root, 'data');
  await mkdir(project, { recursive: true });
  await mkdir(data, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Project\n');
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  repo.createProject('Semester planner', '', null);
  for (let i = 0; i < 5; i++) repo.saveMessage(repo.createChat(`Chat number ${i}`, null).id, 'Hello');
  repo.close();
  const fakes = installFakeClis(root);
  const app = await electron.launch({ args: ['.'], env: { ...fakeCliEnvironment(environment(data), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' } });
  const page = await app.firstWindow();
  const faults: string[] = [];
  const look = async (where: string) => {
    await page.waitForTimeout(500);
    faults.push(...(await cut(page)).map((f) => `${where}: ${f}`));
  };
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  try {
    await expect(page.locator('.sidebar .recent-item').first()).toBeVisible();
    for (const width of [1280, 900]) {
      await app.evaluate(({ BrowserWindow }, w) => BrowserWindow.getAllWindows()[0].setBounds({ width: w, height: 760 }), width);
      const at = (where: string) => look(`${width}, ${where}`);
      await page.locator('.sidebar .recent-item').first().click();
      await at('a conversation');
      await button('Projects').click();
      await at('projects');
      await button('Plugins').click();
      await at('plugins');
      for (const tab of await page.locator('.plugins-tabs button').all()) {
        await tab.click();
        await at(`plugins, ${await tab.textContent()}`);
      }
      await button('Routines').click();
      await at('routines');
      await button('Skills').click();
      await at('skills');
      await page.getByRole('tab', { name: 'Find more' }).click();
      await at('skills, find more');
      if (process.env.MILO_SHOTS) {
        await page.getByRole('searchbox', { name: 'Search for skills' }).or(page.getByPlaceholder(/search/i)).first().focus();
        await page.screenshot({ path: path.join(process.env.MILO_SHOTS, `outline-${width}.png`) });
      }
      await page.locator('.settings-nav').click();
      // A narrow window has a list to choose from instead of the row of sections.
      const sections = page.getByRole('combobox', { name: 'Settings section' });
      for (const name of await page.locator('.settings-categories .button').allTextContents()) {
        const go = () => (width > 1000 ? page.locator('.settings-categories').getByText(name, { exact: true }).click() : sections.selectOption({ label: name }));
        await go();
        await at(`settings, ${name}`);
        const rows = page.locator('.settings-content .page-row:visible');
        for (let k = 0; k < await rows.count(); k++) {
          const row = (await rows.nth(k).textContent())?.slice(0, 40);
          await rows.nth(k).click();
          await at(`settings, ${name}, ${row}`);
          await page.locator('.settings-content').getByRole('button', { name: /^Back/ }).first().click();
        }
      }
    }
    expect(faults).toEqual([]);
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
