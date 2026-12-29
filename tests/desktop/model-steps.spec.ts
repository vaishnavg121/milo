// Choosing a model step by step: provider, account, model, thinking. The agents and OpenCode are stand-ins.
import { expect, test, _electron as electron } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment } from './helpers';
import { openPicker, takeModel, toProviders } from '../support/choices';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openCodeCalls, stubOpenCode } from '../support/openCodeStub';

const shots = process.env.MILO_SHOTS;

test('the model picker goes provider, account, model, thinking; only the last click changes something, and free models come by themselves', async () => {
  test.setTimeout(150_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-steps-'));
  await mkdir(path.join(root, 'project'));
  const data = path.join(root, 'data');
  const own = path.join(data, 'Documents', 'Milo Projects');
  const fakes = installFakeClis(root);
  const env = { ...fakeCliEnvironment(environment(data), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  try {
    const page = await app.firstWindow();
    const shot = async (name: string) => {
      if (shots) await page.waitForTimeout(350).then(() => page.screenshot({ path: path.join(shots, `${name}.png`) }));
    };
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1280, height: 900 }));
    // OpenCode is installed and has not been started: that is how it is after every start of the computer.
    await stubOpenCode(app, path.join(root, 'project'), { installed: true, phase: 'disconnected' });
    await app.evaluate(() => {
      const { oc } = globalThis as any;
      oc.free = [['nvidia', 'nemotron-3-ultra', null], ['nvidia', 'kimi-k3.1', null], ['google', 'gemini-3.5-flash', new Date(Date.now() + 3_600_000).toISOString()]];
    });
    const chip = page.locator('.conversation-agent .model-chip').first();
    // The free models have a button of their own beside it. One click in an empty conversation is enough: it gets a
    // folder, OpenCode starts, and they are listed. Going back shows everybody else.
    const picker = page.getByRole('dialog', { name: 'Choose model', exact: true });
    const freeButton = page.getByRole('button', { name: 'Free models', exact: true });
    await shot('steps-0-buttons');
    await freeButton.click();
    const free = picker.getByRole('group', { name: 'Free models', exact: true });
    await expect(free.locator('.step-row strong')).toHaveText(['NVIDIA', 'Google']);
    await expect(picker.getByRole('group', { name: 'Agents', exact: true })).toHaveCount(0);
    await shot('steps-0-free');
    await freeButton.click();
    await expect(picker).toBeHidden();
    await freeButton.click();
    await toProviders(picker);
    // First only who offers models: the agents, and right below them the free services. No model, no level yet.
    await expect(picker.getByRole('group', { name: 'Agents', exact: true }).locator('.step-row strong')).toHaveText(['Codex', 'Claude Code', 'Cursor']);
    await expect(picker.getByRole('option')).toHaveCount(0);
    await expect(free.locator('.step-row strong')).toHaveText(['NVIDIA', 'Google']);
    await expect(free.getByRole('button', { name: 'NVIDIA' })).toContainText('2 models');
    await expect(free.getByRole('button', { name: 'Google' })).toContainText('Its free limit is used up until');
    expect(await openCodeCalls(app)).toContain('connect');
    expect(existsSync(own) && readdirSync(own)).toHaveLength(1);
    expect(readdirSync(own)[0]).toMatch(/^Chat \d{4}-\d\d-\d\d$/);
    await expect(picker.getByRole('button', { name: 'Antigravity', exact: true })).toHaveCount(0);
    await shot('steps-1-provider');
    await picker.getByRole('button', { name: 'Other providers' }).click();
    await expect(picker.getByRole('button', { name: 'Antigravity', exact: true })).toBeVisible();

    // Codex: its models, then the levels of the one that was clicked. Going back and closing change nothing.
    const before = await chip.textContent();
    await picker.getByRole('button', { name: 'Codex', exact: true }).click();
    await picker.getByRole('option', { name: 'Stub Model' }).click();
    const levels = picker.getByRole('listbox', { name: 'Thinking level' });
    await expect(levels).toBeVisible();
    await shot('steps-2-model');
    await picker.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(free).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(picker).toBeHidden();
    expect(await chip.textContent()).toBe(before);

    // The last click takes everything at once, and the button says it in short.
    await openPicker(chip);
    await toProviders(picker);
    await picker.getByRole('button', { name: 'Codex', exact: true }).click();
    await takeModel(picker, 'Stub Model', 'High');
    await expect(picker).toBeHidden();
    const codex = page.getByRole('button', { name: 'Choose Codex model', exact: true });
    await expect(codex.locator('.model-choice-label')).toHaveText('Stub Model');
    await expect(codex.locator('small')).toHaveText('High');
    await expect(codex.locator('.agent-logo')).toBeVisible();
    await shot('steps-3-button');

    // A free model has no levels: one click on it is the last one. With the keys alone.
    await codex.focus();
    await page.keyboard.press('Enter');
    await expect(picker.getByRole('button', { name: 'Codex', exact: true })).toBeFocused();
    await expect(picker.getByRole('button', { name: 'Codex', exact: true })).toContainText('Stub Model · High');
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
    await expect(picker.getByRole('button', { name: 'NVIDIA' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(picker.getByRole('option')).toHaveCount(2);
    await shot('steps-4-free');
    await page.keyboard.press('Backspace');
    await expect(picker.getByText('Choose a provider')).toBeVisible();
    await picker.getByRole('button', { name: 'NVIDIA' }).click();
    await picker.getByRole('option', { name: 'nemotron-3-ultra' }).click();
    const opencode = page.getByRole('button', { name: 'Choose OpenCode model', exact: true });
    await expect(opencode).toHaveAttribute('data-model', 'nemotron-3-ultra', { timeout: 20_000 });
    await expect(picker).toBeHidden();
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
