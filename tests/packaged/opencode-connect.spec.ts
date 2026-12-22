import { expect, test, _electron as electron } from '@playwright/test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { openCodeCalls, stubOpenCode } from '../support/openCodeStub';

const exe = () => process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe');

test('packaged: with OpenCode initialized, a provider connects from the picker and Settings never opens (stand-in OpenCode)', async () => {
  test.setTimeout(180000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-packaged-oc-'));
  const app = await electron.launch({ executablePath: exe(), env: environment(path.join(root, 'data')) });
  const page = await app.firstWindow();
  try {
    await stubOpenCode(app, root, { installed: true, phase: 'ready' });
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    await page.getByRole('textbox').first().fill('Draft kept through provider setup.');
    await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await picker.getByRole('button', { name: 'OpenCode', exact: true }).click().catch(() => {});
    if (!(await picker.isVisible().catch(() => false))) await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    const waiting = picker.getByRole('group', { name: 'Needs sign-in' });
    await waiting.getByRole('button', { name: 'Connect NVIDIA', exact: true }).click();
    await picker.getByLabel('NVIDIA API key').fill('nvapi-fixture-not-real-000');
    await picker.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(picker).toContainText('NVIDIA is connected', { timeout: 10000 });
    expect(await page.locator('.settings-page').count()).toBe(0);
    expect(await openCodeCalls(app)).toEqual(['key:nvidia']);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('textbox').first()).toHaveValue('Draft kept through provider setup.');
  } finally {
    await app.close();
  }
});
