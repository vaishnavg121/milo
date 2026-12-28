import { openPage } from '../support/ui';
import { _electron as electron, expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';

const exe = () => process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe');

test('packaged 0.10.1: Jev settings, Playground and the non-executing Auto Mode preview are present; Jev is optional', async () => {
  test.setTimeout(120000);
  const data = path.join(await mkdtemp(path.join(tmpdir(), 'milo-packaged-jev-')), 'data');
  const app = await electron.launch({ executablePath: exe(), env: environment(data) });
  const page = await app.firstWindow();
  try {
    expect(await app.evaluate(({ app }) => app.getVersion())).toBe(JSON.parse(readFileSync('package.json', 'utf8')).version);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Jev');
    const jev = page.locator('#jev-management');
    await jev.scrollIntoViewIfNeeded();
    await expect(jev).toContainText('No key saved. Milo works without one.');
    await expect(jev.getByLabel('Jev API key')).toHaveAttribute('type', 'password');
    await expect(jev.getByRole('button', { name: 'Run evaluation', exact: true })).toBeDisabled();
    const preview = jev.getByLabel('Auto Mode preview');
    await expect(preview).toContainText('Experimental');
    await preview.getByLabel('Auto Mode task').fill('Fix a failing test.');
    await preview.getByText('Needs edits or commands (Work mode)').click();
    await preview.getByRole('button', { name: 'Check eligibility', exact: true }).click();
    const list = preview.getByLabel('Eligible agents');
    await expect(list).toContainText(/Cursor not eligible: .*Chat mode only/);
    await expect(preview.getByRole('button', { name: 'Ask Jev (billed)', exact: true })).toBeDisabled();
    await page.screenshot({ path: 'evidence/local/0100/packaged-jev.png', fullPage: true });
  } finally {
    await app.close();
  }
});
