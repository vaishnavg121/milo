import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const out = 'evidence/local/0110/usage';

test('Usage & Limits shows every account and free service, and Notifications says what comes where', async () => {
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-usage-'));
  const data = path.join(root, 'data');
  await mkdir(data);
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const soon = (hours: number) => new Date(Date.now() + hours * 3600_000).toISOString();
  repo.saveSetting('cliRuntime.claudeLimits', { subscription: [
    { label: '5-hour limit', usedPercent: 100, resetsAt: soon(2), readAt: soon(-1.1) },
    { label: 'Weekly limit', usedPercent: 74, resetsAt: soon(50), readAt: soon(-1.1) },
  ] });
  repo.saveSetting('free.services', [
    { id: 'groq', name: 'Groq', models: 3, local: false, rests: null },
    { id: 'opencode', name: 'OpenCode', models: 5, local: false, rests: null },
    { id: 'ollama', name: 'Ollama', models: 2, local: true, rests: null },
  ]);
  repo.saveSetting('free.rests', { 'groq/openai/gpt-oss-120b': { until: soon(3), at: Date.now(), times: 1, kind: 'quota' } });
  repo.close();
  const app = await electron.launch({ args: ['.'], env: { ...fakeCliEnvironment(environment(data), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' } });
  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1280, height: 1000 });
    // Milo asks only accounts that were signed in before.
    for (const runtime of ['codex', 'claude-code']) await page.evaluate((runtime) => (window as any).milo.invoke('cliRuntime.status', { runtime }), runtime);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Usage & Limits', exact: true }).click();
    const plans = page.getByRole('list', { name: 'Plans' });
    const claude = plans.getByRole('listitem').filter({ hasText: 'Claude Code' });
    await expect(claude).toContainText('Used up', { timeout: 20_000 });
    await expect(claude.getByRole('meter', { name: 'Week, used' })).toHaveAttribute('aria-valuenow', '74');
    await expect(claude).toContainText('read 1 hour ago');
    await expect(plans.getByRole('listitem').filter({ hasText: 'Codex' })).toContainText(/% used|no number/);
    const free = page.getByRole('list', { name: 'Free services' });
    await expect(free.getByRole('listitem').filter({ hasText: 'Groq' })).toContainText(/gpt-oss-120b.*Free limit used up\. Milo tries again/);
    await expect(free.getByRole('listitem').filter({ hasText: 'OpenCode' })).toContainText('5 free models, ready');
    await expect(page.getByRole('list', { name: 'On this computer' })).toContainText('Ollama');
    await expect(claude.getByRole('meter', { name: 'Week, used' })).toHaveClass(/is-near/);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/usage.png` });

    await page.getByRole('button', { name: 'Notifications', exact: true }).click();
    const finished = page.getByRole('switch', { name: 'An agent is finished, on the phone' });
    await expect(finished).not.toBeChecked();
    await finished.click();
    await expect(finished).toBeChecked();
    await page.getByRole('switch', { name: 'Quiet hours' }).click();
    await page.getByLabel('Quiet until').fill('08:30');
    await page.getByRole('switch', { name: 'Sound of notifications' }).click();
    await expect.poll(() => page.evaluate(async () => (await (window as any).milo.invoke('snapshot')).value.preferences.tells)).toEqual({ phone: { finished: true }, quiet: { from: '23:00', to: '08:30' }, sound: false });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/notifications.png` });
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
