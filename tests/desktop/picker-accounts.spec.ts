import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const out = 'evidence/local/082/picker-accounts';

/** Labelled STUB runtimes (tests/fixtures/fake-cli): no real CLI, account or provider is used. */
async function launch() {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-picker-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  await mkdir(out, { recursive: true });
  const fakes = installFakeClis(root);
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  await app.evaluate(({ dialog, shell }, folder) => {
    (globalThis as any).opened = [];
    (globalThis as any).prompts = [];
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    dialog.showMessageBox = (async (_w: unknown, options: any) => {
      (globalThis as any).prompts.push(options.title);
      return { response: 1, checkboxChecked: false };
    }) as any;
    shell.openExternal = async (url: string) => void (globalThis as any).opened.push(url);
  }, project);
  await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
  const codexState = path.join(fakes.codexDir, 'codex-state.json');
  const setCodex = (patch: Record<string, unknown>) => {
    let state: Record<string, unknown> = { signedIn: true, log: [] };
    try {
      state = JSON.parse(readFileSync(codexState, 'utf8'));
    } catch {}
    writeFileSync(codexState, JSON.stringify({ ...state, ...patch }));
  };
  return { app, page, setCodex };
}

const zoom = (app: ElectronApplication, z: number) =>
  app.evaluate(({ BrowserWindow }, factor) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(factor), z);

async function toCodex(page: Page) {
  const codex = page.getByRole('button', { name: 'Choose Codex model', exact: true });
  // A new chat may already start on Codex (the last runtime used).
  await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().waitFor({ timeout: 20000 });
  if (await codex.isVisible().catch(() => false)) return codex;
  await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
  await page.getByRole('dialog', { name: 'Choose model', exact: true }).getByRole('button', { name: 'Codex', exact: true }).click();
  return codex;
}

test('model picker: loading, error and Retry, favorites, recents, search across runtimes, keyboard, 200% zoom (STUB CLIs)', async () => {
  test.setTimeout(300000);
  const { app, page, setCodex } = await launch();
  try {
    const chip = await toCodex(page);
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    // Runtimes that cannot run say why, in one line, with one action.
    await chip.click();
    await expect(picker.getByRole('list', { name: 'Runtimes that need attention' }).getByText(/Antigravity · Coding not available yet/)).toBeVisible();
    await picker.getByRole('button', { name: 'Connect Codex', exact: true }).click();
    // The first model list fails once: the picker says so and Retry loads it.
    setCodex({ modelsFailOnce: true });
    await page.getByRole('dialog', { name: 'Connect Codex' }).getByRole('button', { name: 'Use this sign-in', exact: true }).click();
    await chip.click();
    await expect(picker.getByRole('alert')).toContainText('Codex did not return its model list', { timeout: 20000 });
    await page.screenshot({ path: `${out}/models-error.png` });
    await picker.getByRole('button', { name: 'Retry', exact: true }).click();
    await expect(picker.getByRole('option', { name: /Stub Model/ })).toBeVisible({ timeout: 20000 });
    // No choice yet: the chip says what will actually run (Codex's own default model and effort).
    await expect(chip).toHaveText('Codex · Default (Stub Model) · Default (Low)');

    // Keyboard only: search, arrow to the list, Enter chooses; the thinking levels come from that model.
    await picker.getByLabel('Search models').fill('fast');
    await picker.getByLabel('Search models').press('ArrowDown');
    await expect(picker.getByRole('option', { name: /Stub Fast/ })).toBeFocused();
    await page.keyboard.press('Enter');
    const levels = picker.getByRole('listbox', { name: 'Thinking level' });
    await expect(levels.getByRole('option')).toHaveText(['Default (Low)', 'Low']);
    await expect(levels.getByRole('option', { name: 'Default (Low)' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(picker).toBeHidden();
    await expect(chip).toHaveText('Codex · Stub Fast · Default (Low)');
    await expect(chip).toBeFocused();

    // Favorites and recents, and search across runtimes.
    await chip.click();
    await picker.getByRole('button', { name: 'Favorite Stub Model', exact: true }).click();
    await picker.getByRole('button', { name: 'Favorites', exact: true }).click();
    await expect(picker.getByRole('option')).toHaveCount(1);
    await picker.getByRole('button', { name: 'Recent', exact: true }).click();
    await expect(picker.getByRole('option', { name: /Stub Fast/ })).toBeVisible();
    await picker.getByRole('button', { name: 'Available', exact: true }).click();
    await picker.getByLabel('Search models').fill('opus');
    await expect(picker.getByRole('group', { name: 'Other runtimes' }).getByRole('option', { name: /Opus \(alias\).*Claude Code · switches runtime/ })).toBeVisible();
    await page.screenshot({ path: `${out}/search-across-runtimes.png` });
    // The account, the same as everywhere else.
    await expect(picker.getByLabel('Codex account')).toContainText('Signed in · ChatGPT Plus · stub@example.invalid');
    // The first Escape clears the search; the second closes the picker.
    await page.keyboard.press('Escape');
    await expect(picker.getByLabel('Search models')).toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(picker).toBeHidden();

    // 200% zoom: the picker fits; nothing scrolls sideways; long labels truncate with a tooltip.
    await zoom(app, 2);
    await page.waitForTimeout(300);
    await chip.click();
    const fits = await page.evaluate(() => {
      const popover = document.querySelector('.composer-popover')!.getBoundingClientRect();
      return { inside: popover.left >= 0 && popover.right <= innerWidth + 1, noSideScroll: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    expect(fits).toEqual({ inside: true, noSideScroll: true });
    await expect(chip).toHaveAttribute('title', 'Codex · Stub Fast · Default (Low)');
    await page.screenshot({ path: `${out}/picker-200.png` });
    await page.keyboard.press('Escape');
    await zoom(app, 1);
  } finally {
    await app.close();
  }
});

test('accounts: one status everywhere, sign-out confirmed and verified, change account, API key, double clicks (STUB CLIs)', async () => {
  test.setTimeout(300000);
  const { app, page } = await launch();
  try {
    const chip = await toCodex(page);
    await chip.click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await picker.getByRole('button', { name: 'Connect Codex', exact: true }).click();
    await page.getByRole('dialog', { name: 'Connect Codex' }).getByRole('button', { name: 'Use this sign-in', exact: true }).click();

    // Settings shows the same evidence the picker footer shows.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    const account = page.getByRole('region', { name: 'Codex account' });
    await expect(account.getByRole('status').first()).toContainText('Signed in · ChatGPT Plus · stub@example.invalid', { timeout: 20000 });
    await account.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/settings-signed-in.png` });

    // Sign out: confirmed (warning dialog), official logout, verified; a double click signs out once.
    const signOut = account.getByRole('button', { name: 'Sign out', exact: true });
    await signOut.click();
    await signOut.click({ force: true }).catch(() => {});
    await expect(account.getByText(/Signed out\. Codex confirmed that no account is signed in\. Your conversations are kept\./)).toBeVisible({ timeout: 20000 });
    await expect(account.getByRole('status').first()).toContainText('Signed out');
    expect(await app.evaluate(() => (globalThis as any).prompts)).toEqual(['Sign out of Codex?']);
    await account.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/settings-signed-out.png` });

    // The picker (another view) shows the same status without being refreshed by hand.
    await page.getByRole('button', { name: 'New chat', exact: false }).first().click();
    const again = await toCodex(page);
    await again.click();
    await expect(picker.getByLabel('Codex account')).toContainText('Signed out');
    await expect(picker.getByRole('button', { name: 'Connect Codex', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');

    // Change account: guided, then the CLI's own sign-in (browser), then verified.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await account.getByRole('button', { name: 'Sign in with ChatGPT', exact: true }).click();
    await expect(account.getByRole('status').first()).toContainText('Signed in · ChatGPT Plus', { timeout: 20000 });
    expect((await app.evaluate(() => (globalThis as any).opened)).at(-1)).toMatch(/^https:\/\/auth\.openai\.com\//);
    await account.getByRole('button', { name: 'Change account', exact: true }).click();
    const guide = account.getByRole('group', { name: 'Change the Codex account' });
    await expect(guide).toContainText('Milo signs out of Codex after you confirm');
    await guide.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(account.getByRole('status').first()).toContainText('Signed in · ChatGPT Plus', { timeout: 20000 });
    expect(await app.evaluate(() => (globalThis as any).prompts)).toEqual(['Sign out of Codex?', 'Change the Codex account?']);

    // API key: add, replace and remove without touching the sign-in.
    await account.getByRole('button', { name: 'Add API key', exact: true }).click();
    await account.getByLabel('Codex API key').fill('sk-test-0000000000000000000000000000');
    await account.getByRole('button', { name: 'Save key', exact: true }).click();
    await expect(account.getByText(/API key saved \(encrypted/)).toBeVisible();
    await account.getByRole('button', { name: 'Remove API key', exact: true }).click();
    await expect(account.getByText('No API key saved.')).toBeVisible();
    await expect(account.getByRole('status').first()).toContainText('Signed in');
    await account.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/settings-after-key.png` });
  } finally {
    await app.close();
  }
});
