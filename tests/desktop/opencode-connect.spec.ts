import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { launch } from './helpers';
import { stubOpenCode } from '../support/openCodeStub';

const out = 'artifacts/v0.10.3-verification';

const stub = stubOpenCode;
const calls = (app: ElectronApplication) => app.evaluate(() => (globalThis as any).oc.calls as string[]);
const inSettings = (page: Page) => page.locator('.settings-page').count();

async function openPicker(page: Page) {
  await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
  const chip = page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first();
  await chip.click();
  return page.getByRole('dialog', { name: 'Choose model' });
}

test('OpenCode not checked yet: never shown as missing; opening the picker starts it, without Settings', async () => {
  test.setTimeout(120000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-oc-unchecked-'));
  const app = await launch(path.join(root, 'data'));
  const page = await app.firstWindow();
  try {
    await stub(app, root, { installed: null, phase: 'disconnected' });
    const picker = await openPicker(page);
    await expect(picker).not.toContainText('Set up OpenCode');
    await expect(picker.getByText(/^None is connected yet/)).toBeVisible({ timeout: 15000 });
    expect((await calls(app))[0]).toBe('connect');
    expect(await inSettings(page)).toBe(0);
  } finally {
    await app.close();
  }
});

test('OpenCode initialized: providers connect inline from the picker (key, failure, cancel, browser sign-in, second provider); Settings only on request; draft kept', async () => {
  test.setTimeout(180000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-oc-inline-'));
  const app = await launch(path.join(root, 'data'));
  const page = await app.firstWindow();
  try {
    await stub(app, root, { installed: true, phase: 'ready' });
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    const draft = page.getByRole('textbox').first();
    await draft.fill('A draft that must survive provider setup.');
    const picker = await openPicker(page);
    // Connected provider's models are selectable; disconnected providers are listed with Connect.
    await picker.getByRole('button', { name: 'Other providers' }).click();
    await expect(picker.getByRole('group', { name: 'Others' }).getByRole('button', { name: 'OpenCode Zen' })).toContainText('1 model');
    await expect(picker.getByRole('button', { name: 'NVIDIA' })).toHaveCount(0);
    await picker.getByRole('button', { name: 'Connect another provider' }).click();
    const waiting = picker.getByRole('list', { name: 'Providers' });
    await expect(waiting).toContainText('NVIDIA');
    await expect(waiting).toContainText('Google');
    await page.screenshot({ path: `${out}/oc-01-needs-sign-in.png` });
    // Connect NVIDIA: inline key panel, cancel returns to the list.
    await waiting.getByRole('button', { name: 'Connect NVIDIA', exact: true }).click();
    await expect(picker.getByLabel('NVIDIA API key')).toBeVisible();
    await picker.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(picker.getByRole('list', { name: 'Providers' })).toBeVisible();
    // Failure first: the error is shown in place; then success.
    await app.evaluate(() => ((globalThis as any).oc.failKeyOnce = true));
    await picker.getByRole('list', { name: 'Providers' }).getByRole('button', { name: 'Connect NVIDIA', exact: true }).click();
    const key = picker.getByLabel('NVIDIA API key');
    await key.fill('nvapi-fixture-not-real-000');
    const connect = picker.getByRole('button', { name: 'Connect', exact: true });
    await connect.click();
    await connect.click({ force: true }).catch(() => {});
    await expect(picker.getByRole('alert')).toContainText('did not accept the key');
    await page.screenshot({ path: `${out}/oc-02-key-failed.png` });
    await connect.click();
    await expect(picker).toContainText('NVIDIA is connected', { timeout: 10000 });
    await page.screenshot({ path: `${out}/oc-03-connected.png` });
    // A second provider after the first: browser sign-in completing on its own.
    if (!(await picker.getByRole('button', { name: 'Connect another provider' }).isVisible())) await picker.getByRole('button', { name: 'Other providers' }).click();
    await expect(picker.getByRole('button', { name: 'NVIDIA', exact: true })).toBeVisible();
    await picker.getByRole('button', { name: 'Connect another provider' }).click();
    await picker.getByRole('button', { name: 'Connect Google', exact: true }).click();
    await picker.getByRole('button', { name: 'Sign in with Google', exact: true }).click();
    await expect(picker).toContainText('Google is connected', { timeout: 15000 });
    // Never Settings, never the terminal, one key call per click (the double click while busy was ignored).
    expect(await inSettings(page)).toBe(0);
    expect(await calls(app)).toEqual(['key:nvidia', 'key:nvidia', 'oauth:start:google', 'oauth:status:google']);
    // The settings open only when asked for, and the way back keeps the draft.
    await picker.getByRole('button', { name: /^(Get more|Connect) free models$/ }).click();
    await expect(page.locator('.settings-page')).toHaveCount(1);
    // It opens with the window for all keys, which is closed first.
    const all = page.getByRole('dialog', { name: 'Connect all free services' });
    await expect(all).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(all).toHaveCount(0);
    await page.getByRole('button', { name: 'Back to conversation', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('textbox').first()).toHaveValue('A draft that must survive provider setup.');
  } finally {
    await app.close();
  }
});

test('OpenCode genuinely not installed: the picker sends first-time setup to its Settings section', async () => {
  test.setTimeout(120000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-oc-missing-'));
  const app = await launch(path.join(root, 'data'));
  const page = await app.firstWindow();
  try {
    await stub(app, root, { installed: false, phase: 'disconnected' });
    const picker = await openPicker(page);
    await picker.getByRole('button', { name: 'Set up OpenCode', exact: true }).click();
    await expect(page.locator('.settings-page')).toHaveCount(1);
    await expect(page.locator('#provider-management, #runtime-management').first()).toBeVisible();
  } finally {
    await app.close();
  }
});
