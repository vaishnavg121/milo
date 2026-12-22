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
  const picker = page.getByRole('dialog', { name: 'Choose model' });
  await picker.getByRole('button', { name: 'OpenCode', exact: true }).click().catch(() => {});
  if (!(await picker.isVisible().catch(() => false))) await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
  return picker;
}

test('OpenCode not checked yet: never shown as "Not installed"; Connect connects in place, no Settings', async () => {
  test.setTimeout(120000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-oc-unchecked-'));
  const app = await launch(path.join(root, 'data'));
  const page = await app.firstWindow();
  try {
    await stub(app, root, { installed: null, phase: 'disconnected' });
    const picker = await openPicker(page);
    await expect(picker).toContainText('Checking OpenCode…');
    await expect(picker).not.toContainText('Not installed');
    await picker.getByRole('button', { name: 'Connect OpenCode', exact: true }).click();
    await expect(picker.getByRole('group', { name: 'Needs sign-in' })).toBeVisible({ timeout: 10000 });
    expect(await calls(app)).toEqual(['connect']);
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
    const waiting = picker.getByRole('group', { name: 'Needs sign-in' });
    await expect(waiting).toContainText('NVIDIA');
    await expect(waiting).toContainText('Google');
    await expect(waiting).not.toContainText('OpenCode Zen');
    await page.screenshot({ path: `${out}/oc-01-needs-sign-in.png` });
    // Search finds an unconnected provider by its model name.
    await picker.getByLabel('Search models').fill('nvidia fast');
    await expect(picker.getByRole('group', { name: 'Needs sign-in' })).toContainText('NVIDIA');
    await picker.getByLabel('Search models').fill('');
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
    await picker.getByRole('group', { name: 'Needs sign-in' }).getByRole('button', { name: 'Connect Google', exact: true }).click();
    await picker.getByRole('button', { name: 'Sign in with Google', exact: true }).click();
    await expect(picker).toContainText('Google is connected', { timeout: 15000 });
    await expect(picker.getByRole('group', { name: 'Needs sign-in' })).toHaveCount(0);
    // Never Settings, never the terminal, one key call per click (the double click while busy was ignored).
    expect(await inSettings(page)).toBe(0);
    expect(await calls(app)).toEqual(['key:nvidia', 'key:nvidia', 'oauth:start:google', 'oauth:status:google']);
    // Advanced settings is still there when explicitly asked for, and the way back keeps the draft.
    await picker.getByRole('button', { name: 'Advanced settings', exact: true }).click();
    await expect(page.locator('.settings-page')).toHaveCount(1);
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
    await expect(picker).toContainText('Connect OpenCode to see your models.');
    await picker.getByRole('button', { name: 'Connect OpenCode', exact: true }).click();
    await expect(page.locator('.settings-page')).toHaveCount(1);
    await expect(page.locator('#provider-management, #runtime-management').first()).toBeVisible();
  } finally {
    await app.close();
  }
});
