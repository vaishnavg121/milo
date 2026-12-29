import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { pickAgent } from '../support/choices';

const out = 'evidence/local/0110a9/runtime-accounts';

/** Labelled STUB CLIs (tests/fixtures/fake-cli): each account's sign-in lives in its own folder, as with the real CLI. */
test('several Codex and Claude Code accounts: add, choose per conversation, continue on another account, remove (STUB CLIs)', async () => {
  test.setTimeout(240000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-codex-accounts-'));
  await mkdir(out, { recursive: true });
  const base = path.join(root, 'data');
  const fakes = installFakeClis(root);
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ dialog, shell }) => {
      (globalThis as any).opened = [];
      dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as any;
      shell.openExternal = async (url: string) => void (globalThis as any).opened.push(url);
    });

    // One account: the chip does not mention accounts at all.
    await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().waitFor({ timeout: 20000 });
    const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true });
    if (!(await chip.isVisible().catch(() => false))) {
      await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
      await pickAgent(page.getByRole('dialog', { name: 'Choose model', exact: true }), 'Codex');
      await page.keyboard.press('Escape');
    }
    await expect(chip).toHaveAttribute('title', /^Codex · /, { timeout: 20000 });

    // Send on the main account.
    const composer = page.getByRole('textbox', { name: /Codex/ }).first();
    const send = page.getByRole('button', { name: 'Send', exact: true });
    await composer.fill('remember the code word heron');
    await send.click();
    await expect(page.getByText('Done with the request.').first()).toBeVisible({ timeout: 20000 });

    // Add a second ChatGPT account in Settings; Codex's own sign-in opens in the browser.
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models', target: '#codex-management', returnToConversation: true, runtime: 'codex' } })));
    const list = page.getByRole('region', { name: 'Accounts for Codex' });
    await list.scrollIntoViewIfNeeded();
    await list.getByRole('button', { name: 'Add another account' }).click();
    await list.getByLabel('Account name').fill('College');
    await list.getByRole('button', { name: 'Add and sign in' }).click();
    const college = list.getByRole('listitem', { name: 'College' });
    await expect(college.getByText(/Signed in · ChatGPT Plus · second@example\.invalid/)).toBeVisible({ timeout: 20000 });
    await expect(list.getByRole('listitem', { name: 'Main account' }).getByText(/stub@example\.invalid/)).toBeVisible();
    expect(await app.evaluate(() => (globalThis as any).opened.length)).toBe(1);
    await college.getByRole('button', { name: 'Check', exact: true }).click();
    await expect(college.getByText('5-hour limit: 12% used')).toBeVisible({ timeout: 20000 });
    await page.screenshot({ path: `${out}/settings.png` });
    expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

    // A sign-in left open in the browser can be cancelled; the account can then be removed or tried again.
    const hold = path.join(path.dirname(path.join(base, (await readdir(base, { recursive: true })).map(String).find((f) => /codex-accounts[\\/]account-[0-9a-f]{8}$/.test(f))!)), 'hold-login');
    writeFileSync(hold, '');
    await list.getByRole('button', { name: 'Add another account' }).click();
    await list.getByLabel('Account name').fill('Spare');
    // The link goes to the clipboard and no browser opens.
    await app.evaluate(({ clipboard }) => clipboard.clear());
    await list.getByRole('button', { name: 'Add and copy link', exact: true }).click();
    const spare = list.getByRole('listitem', { name: 'Spare' });
    await expect(spare.getByText('Signing in…')).toBeVisible({ timeout: 20000 });
    await expect(spare.getByRole('button', { name: 'Remove', exact: true })).toBeDisabled();
    await expect(list.getByText(/^Sign-in link copied\./)).toBeVisible({ timeout: 20000 });
    const copied = () => app.evaluate(({ clipboard }) => clipboard.readText());
    expect(await copied()).toMatch(/^https:\/\/auth\.openai\.com\//);
    expect(await app.evaluate(() => (globalThis as any).opened.length)).toBe(1);
    await page.screenshot({ path: `${out}/cancel-sign-in.png` });
    // It can be copied again while the sign-in waits.
    await app.evaluate(({ clipboard }) => clipboard.clear());
    await spare.getByRole('button', { name: 'Copy sign-in link', exact: true }).click();
    await expect.poll(copied).toMatch(/^https:\/\/auth\.openai\.com\//);
    await spare.getByRole('button', { name: 'Cancel sign-in', exact: true }).click();
    await expect(spare.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled({ timeout: 20000 });
    await expect(list.getByRole('alert')).toHaveCount(0);
    await spare.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(spare).toHaveCount(0, { timeout: 20000 });
    await rm(hold);

    // Back in the conversation the chip names the account, and the picker changes it.
    await page.getByRole('button', { name: 'Remember the code word heron', exact: true }).click();
    await expect(chip).toHaveAttribute('title', /^Codex \(Main account\) · /, { timeout: 20000 });
    await chip.click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    // The account is a step of its own: its models are shown, and nothing changes before one is taken.
    await picker.getByRole('button', { name: 'Codex', exact: true }).click();
    await picker.getByRole('group', { name: 'Account' }).getByRole('button', { name: 'College' }).click();
    await expect(chip).toHaveAttribute('title', /^Codex \(Main account\)/);
    await picker.getByRole('button', { name: /^Use / }).click();
    await expect(chip).toHaveAttribute('title', /^Codex \(College\) · /, { timeout: 20000 });
    await page.screenshot({ path: `${out}/picker.png` });
    await page.keyboard.press('Escape');
    await composer.fill('which code word was it');
    await send.click();
    await expect(page.getByText('Codex continues with “College”').first()).toBeVisible({ timeout: 20000 });
    await expect(page.getByText('Done with the request.')).toHaveCount(2, { timeout: 20000 });
    await page.screenshot({ path: `${out}/continued.png` });

    // The second account received the earlier conversation, in its own folder; the first saw only its own message.
    const files = (await readdir(base, { recursive: true })).map(String);
    const input = files.find((f) => /codex-accounts[\\/]account-[0-9a-f]{8}[\\/]last-input\.txt$/.test(f))!;
    const folder = path.dirname(path.join(base, input));
    expect(readFileSync(path.join(base, input), 'utf8')).toContain('heron');
    expect(readFileSync(path.join(fakes.codexDir, 'last-input.txt'), 'utf8')).toMatch(/remember the code word heron$/);

    // Remove it: its folder goes, the conversation stays and asks for a choice.
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models', target: '#codex-management', returnToConversation: true, runtime: 'codex' } })));
    await college.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(college).toHaveCount(0, { timeout: 20000 });
    expect(existsSync(folder)).toBe(false);
    await page.getByRole('button', { name: 'Remember the code word heron', exact: true }).click();
    await expect(chip).toHaveAttribute('title', /^Codex \(Removed account\)/, { timeout: 20000 });
    await chip.click();
    await picker.getByRole('button', { name: 'Codex', exact: true }).click();
    await expect(picker.getByText(/removed from Milo/)).toBeVisible();
    await picker.getByRole('group', { name: 'Account' }).getByRole('button', { name: 'Main account' }).click();
    await picker.getByRole('button', { name: /^Use / }).click();
    await expect(chip).toHaveAttribute('title', /^Codex · /, { timeout: 20000 });
    await page.keyboard.press('Escape');

    // Claude Code: its own sign-in opens in a terminal for that account's folder; Milo notices when it is done.
    const claudeSettings = () => page.evaluate(() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models', target: '#claude-code-management', returnToConversation: true, runtime: 'claude-code' } })));
    await claudeSettings();
    const claude = page.getByRole('region', { name: 'Accounts for Claude Code' });
    await claude.getByRole('button', { name: 'Add another account' }).click();
    await claude.getByLabel('Account name').fill('Work');
    await claude.getByRole('button', { name: 'Add and sign in' }).click();
    const work = claude.getByRole('listitem', { name: 'Work', exact: true });
    // Terminals exist only on Windows; elsewhere this account is checked by hand.
    const terminals = process.platform === 'win32';
    const signInTab = page.getByRole('region', { name: 'Dockable workspace' }).getByRole('tab', { name: 'Claude Code sign-in · Work', exact: true });
    if (terminals) {
      await expect(signInTab).toHaveAttribute('aria-selected', 'true', { timeout: 20000 });
      await page.getByRole('button', { name: 'Copy sign-in link', exact: true }).click();
      await expect(page.getByText(/^Sign-in link copied\./)).toBeVisible({ timeout: 20000 });
      expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toMatch(/^https:\/\/claude\.ai\/oauth\/authorize\?stub=x+&end=1$/);
      await page.screenshot({ path: `${out}/claude-sign-in.png` });
    } else {
      await work.getByRole('button', { name: 'Check', exact: true }).click();
      await expect(work.getByText('Signed out')).toBeVisible({ timeout: 20000 });
    }
    const claudeFolder = path.join(base, (await readdir(base, { recursive: true })).map(String).find((f) => /claude-code-accounts[\\/]account-[0-9a-f]{8}$/.test(f))!);
    if (terminals) {
      // The CLI's sign-in ends by itself; Milo asks its status again and Settings shows it without a click.
      await page.locator('.xterm:visible').first().click();
      await page.keyboard.press('Enter');
      await expect.poll(() => existsSync(path.join(claudeFolder, 'claude-state.json')) && JSON.parse(readFileSync(path.join(claudeFolder, 'claude-state.json'), 'utf8')).loggedIn, { timeout: 20000 }).toBe(true);
      await expect(page.getByText('Signed in to Claude Code as “Work”.')).toBeVisible({ timeout: 20000 });
      await claudeSettings();
    } else {
      writeFileSync(path.join(claudeFolder, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
      await work.getByRole('button', { name: 'Check', exact: true }).click();
    }
    await expect(work.getByText(/^Signed in/)).toBeVisible({ timeout: 20000 });
    await expect(claude.getByRole('listitem', { name: 'Main account' }).getByText('Signed out')).toBeVisible();
    await work.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/claude.png` });
  } finally {
    await app.close();
  }
});
