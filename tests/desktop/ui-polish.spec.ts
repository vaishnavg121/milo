import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openPage } from '../support/ui';
import { pickAgent, toProviders } from '../support/choices';

async function start() {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-polish-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as any;
  }, project);
  await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
  return { app, page };
}
const size = (app: ElectronApplication, w: number, h: number) =>
  app.evaluate(({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.unmaximize();
    win.setContentSize(w, h);
  }, [w, h]);
const zoom = (app: ElectronApplication, z: number) => app.evaluate(({ BrowserWindow }, f) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(f), z);
/** The scale part of an element's computed transform (1 when none). */
const scaleOf = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const t = getComputedStyle(el).transform;
    if (!t || t === 'none') return 1;
    const m = t.match(/matrix\(([^)]+)\)/);
    return m ? Number(m[1].split(',')[0]) : 1;
  });
async function toCodex(page: Page) {
  await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
  const picker = page.getByRole('dialog', { name: 'Choose model' });
  await pickAgent(picker, 'Codex');
  const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true });
  await page.keyboard.press('Escape').catch(() => {});
  return { picker, chip };
}

test('buttons give immediate press feedback; disabled ones do nothing; reduced motion keeps feedback without movement', async () => {
  test.setTimeout(120000);
  const { app, page } = await start();
  try {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Jev');
    const jev = page.locator('#jev-management');
    await jev.scrollIntoViewIfNeeded();
    // The request-preview toggle (its label alternates between Preview and Hide when clicked).
    const docs = jev.getByRole('button', { name: /^(Preview|Hide) request$/ });
    await docs.scrollIntoViewIfNeeded();
    const box = (await docs.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(120);
    const pressed = await docs.evaluate((el) => getComputedStyle(el).transform);
    expect(pressed).toMatch(/matrix\(0\.9[4-8]/);
    await page.mouse.up();
    // It springs back to full size.
    await expect.poll(() => docs.evaluate((el) => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, )/);
    // Disabled primary: plain instead of the accent colour, with a readable label, and inert.
    const run = jev.getByRole('button', { name: 'Run evaluation', exact: true });
    await expect(run).toBeDisabled();
    const look = await run.evaluate((el) => {
      const accent = document.body.appendChild(Object.assign(document.createElement('i'), { style: 'background: var(--accent)' }));
      const colours = { own: getComputedStyle(el).backgroundColor, accent: getComputedStyle(accent).backgroundColor, cursor: getComputedStyle(el).cursor };
      accent.remove();
      return colours;
    });
    expect(look.own).not.toBe(look.accent);
    expect(look.cursor).toBe('not-allowed');
    // The release was a click: the preview opened. Keyboard activation works too (Enter closes it).
    await expect(jev.getByLabel('Request preview')).toBeVisible();
    await docs.focus();
    await page.keyboard.press('Enter');
    await expect(jev.getByLabel('Request preview')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(jev.getByLabel('Request preview')).toBeVisible();
    // Reduced motion: no movement on press, but the state change is still visible.
    await page.evaluate(() => (document.documentElement.dataset.reducedMotion = 'true'));
    const hide = jev.getByRole('button', { name: 'Hide request', exact: true });
    const b2 = (await hide.boundingBox())!;
    await page.mouse.move(b2.x + 5, b2.y + 5);
    await page.mouse.down();
    // The hover lift that began before the switch ends first (150 ms); then nothing moves while pressed.
    await expect.poll(() => hide.evaluate((el) => getComputedStyle(el).transform), { timeout: 2000 }).toBe('none');
    await page.waitForTimeout(200);
    expect(await hide.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
    await page.mouse.up();
  } finally {
    await app.close();
  }
});

test('picker → exact Settings section (in view, highlighted, focused) → back with the draft and picker restored', async () => {
  test.setTimeout(120000);
  const { app, page } = await start();
  try {
    await size(app, 1280, 800);
    const { picker, chip } = await toCodex(page);
    await page.getByLabel('Codex draft message').fill('Keep this draft.');
    await chip.click();
    await toProviders(picker);
    await picker.getByRole('button', { name: /^(Get more|Connect) free models$/ }).click();
    const section = page.locator('#free-models');
    await expect(section).toBeVisible();
    // The highlight lasts only a moment, so it is looked for before the scrolling has ended.
    await expect.poll(() => section.evaluate((el) => el.classList.contains('settings-target') || document.activeElement === el), { intervals: [50] }).toBe(true);
    await expect(page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'AI & Agents', exact: true })).toHaveAttribute('aria-pressed', 'true');
    // At the top of the content area, not behind the header and not at the page top.
    await expect
      .poll(async () => {
        const [s, c] = await Promise.all([section.boundingBox(), page.locator('.settings-content').boundingBox()]);
        return Math.round(s!.y - c!.y);
      })
      .toBeLessThan(40);
    // The window for all free services opens over them as soon as Milo knows them, and closes again.
    const all = page.getByRole('dialog', { name: 'Connect all free services' });
    await expect(all).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(all).toHaveCount(0);
    // One return path, in the header.
    await expect(page.getByRole('button', { name: 'Return to model picker' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Back to conversation', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Choose model' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Codex draft message')).toHaveValue('Keep this draft.');
  } finally {
    await app.close();
  }
});

test('layout: Settings never scrolls sideways at 1024×768 and 125% zoom; the picker stays inside the window at 150%', async () => {
  test.setTimeout(150000);
  const { app, page } = await start();
  try {
    await size(app, 1024, 768);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    for (const z of [1, 1.25]) {
      await zoom(app, z);
      await page.waitForTimeout(400);
      for (const name of ['General', 'Appearance', 'AI & Agents', 'Account Management', 'Workspace', 'Advanced']) {
        await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name, exact: true }).click().catch(async () => {
          await page.locator('.settings-mobile-navigation').selectOption({ label: name });
        });
        await page.waitForTimeout(150);
        const overflow = await page.locator('.settings-content').evaluate((el) => el.scrollWidth - el.clientWidth);
        expect(overflow, `${name} at ${z * 100}%`).toBeLessThanOrEqual(2);
        // Nothing of the page is pushed past the window's right edge (clipping, not scrolling).
        const beyond = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('.settings-page, .settings-page > .page-heading button, .settings-content .control-card')]
            .filter((el) => el.offsetParent && el.getBoundingClientRect().right > innerWidth + 1)
            .map((el) => el.className || el.textContent),
        );
        expect(beyond, `${name} at ${z * 100}%`).toEqual([]);
      }
    }
    await zoom(app, 1);
    await page.getByRole('button', { name: /^Create|Milo/ }).first().click().catch(() => {});
    await page.goBack?.().catch(() => {});
    await page.getByRole('button', { name: 'New chat', exact: true }).first().click();
    const { chip } = await toCodex(page);
    await zoom(app, 1.5);
    await page.waitForTimeout(300);
    await chip.click();
    const pop = page.getByRole('dialog', { name: 'Choose model' });
    await expect(pop).toBeVisible();
    await page.waitForTimeout(250);
    const inside = await pop.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
    });
    expect(inside).toBe(true);
    // Its contents fit too: no sideways scrolling inside the picker.
    expect(await pop.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
  } finally {
    await app.close();
  }
});
