import { expect, test } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { idleClock } from '../../src/shared/turnLifecycle';
import { closeMilo, launch } from './helpers';

const out = 'evidence/local/0110/notices';

test('interruptions, failures, agent switches, project changes and a lost connection each have their own clear note', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-notices-'));
  const data = path.join(root, 'data');
  for (const folder of [data, out]) await mkdir(folder, { recursive: true });
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const chat = repo.createChat('Notices');
  const say = (role: 'user' | 'assistant', text: string, runtime: 'codex' | 'claude-code', extra = {}) => repo.addRuntimeMessage(chat.id, role, text, { runtime, ...extra });
  say('user', 'Write the parser.', 'codex');
  say('assistant', 'I started with the tokenizer.\n\n_Stopped by you._', 'codex');
  repo.addHandoffEvent(chat.id, 'Switched from Codex to Claude Code', { id: 'h1', status: 'delivered', estimateTokens: 1200, included: { messages: 2 } });
  say('user', 'Go on.', 'claude-code');
  say('assistant', 'The parser reads numbers now.\n\n_Usage limit reached: Claude Code can go on at 5 PM._', 'claude-code', { state: 'error' });
  say('user', 'Go on again.', 'claude-code');
  say('assistant', '_Rate limited: 429 {"error":{"code":"rate_limit_exceeded","message":"Too many requests"}}_', 'claude-code', { state: 'error' });
  repo.addHandoffEvent(chat.id, 'Project: beta. The agent works in D:\\work\\beta from the next message, in a new session there; earlier messages stay here.', { id: 'p1', status: 'project-changed', from: 'D:\\work\\alpha', to: 'D:\\work\\beta' });
  say('user', 'And now?', 'claude-code');
  say('assistant', '_Interrupted: Milo was closed while this turn was running. Check the project state before continuing._', 'claude-code', { state: 'error', toolEvents: [{ id: 'plugins', kind: 'notice', name: 'Plugins: none in this message.', status: '', target: '', detail: 'Claude Code got no plugin tools. It may still answer from what it knows or from the web.' }] });
  for (const key of ['chat.runtime', 'chat.activeRuntime']) repo.saveSetting(`${key}/${chat.id}`, 'claude-code');
  repo.saveSetting('ui.route', { page: 'chat', id: chat.id });
  repo.close();
  const app = await launch(data);
  const page = await app.firstWindow();
  try {
    await app.evaluate(
      ({ ipcMain, BrowserWindow }, [chatId, clock]) => {
        BrowserWindow.getAllWindows()[0].setContentSize(1280, 1000);
        const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
        const g = globalThis as any;
        g.claude = {
          runtime: 'claude-code', chatId, detection: { installed: true, version: 'fixture', path: '', source: 'path' },
          account: { checked: true, checkedAt: '', signedIn: true, method: 'claude.ai', plan: 'pro', error: '', email: null },
          route: 'subscription', keyPresent: false, models: [], model: null, effort: null, mode: 'chat', gate: { executionEnabled: true, reason: '', workEnabled: true, workReason: '' }, modelsStatus: 'ready', modelsError: '',
          favorites: [], recents: [], modelUnavailable: false, accountChecking: false, lastSignedIn: null, answeredModels: [], nativeId: 'n', phase: 'ready', turn: 'idle', clock,
          notice: { kind: 'none' }, text: '', activity: [], approvals: [], questions: [], usage: null, rateLimits: [], error: '', issue: null,
        };
        ipcMain.removeHandler('milo:invoke');
        ipcMain.handle('milo:invoke', async (e, op, input) => (op === 'cliRuntime.state' ? { ok: true, value: g.claude } : original(e, op, input)));
      },
      [chat.id, idleClock()] as const,
    );
    await page.reload();
    const history = page.locator('.cli-runtime-panel .history-scroll');
    const notice = (tone: string) => history.locator(`.chat-notice.is-${tone}`);
    await expect(notice('stopped')).toHaveText('Stopped by you.', { timeout: 20000 });
    await expect(notice('error').first()).toContainText('Usage limit reached');
    await expect(notice('error').first()).toContainText('Claude Code can go on at 5 PM.');
    await expect(notice('interrupted')).toContainText('Milo was closed while this turn was running.');
    await expect(notice('project')).toContainText(/Project(:| changed to) beta/);
    await expect(notice('project').getByTitle('D:\\work\\beta')).toBeVisible();
    await expect(history.locator('.handoff-event').first()).toContainText('Switched from Codex to Claude Code');
    // Nothing is left of the old italic lines, and the answers stay ordinary text.
    await expect(history.locator('.markdown em')).toHaveCount(0);
    await expect(history.locator('.markdown').filter({ hasText: 'I started with the tokenizer.' })).toHaveCount(1);
    await expect(page.getByText('Provider error')).toHaveCount(0);
    await page.screenshot({ path: `${out}/notes.png` });

    // The connection goes away while the agent works: it is said at once, and gone when it is back.
    await app.evaluate(() => void Object.assign((globalThis as any).claude, { phase: 'running', turn: 'running' }));
    await expect(page.locator('.cli-live')).toBeVisible({ timeout: 10000 });
    await expect(notice('offline')).toHaveCount(0);
    await app.context().setOffline(true);
    await expect(notice('offline')).toContainText('Your message is not lost');
    await expect(page.locator('.cli-runtime-panel .composer-status')).toContainText('Offline. Claude Code is waiting for the internet.');
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeEnabled();
    await expect(notice('offline')).toBeInViewport();
    await page.screenshot({ path: `${out}/offline.png` });
    await app.context().setOffline(false);
    await expect(notice('offline')).toHaveCount(0);
    // The service's own codes stand behind a click.
    await expect(notice('error').last()).toContainText('Claude Code reached its limit here.');
    await expect(notice('error').last().getByText('rate_limit_exceeded')).toBeHidden();
    await notice('error').last().getByText('What the service said').click();
    await expect(notice('error').last().getByText('rate_limit_exceeded')).toBeVisible();
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
});
