import { expect, test } from '@playwright/test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { launch } from './helpers';

const out = 'artifacts/native-agent-experience/desktop';

test('OpenCode providers connect from the picker: inline API key and browser sign-in with a code (STUB OpenCode catalogue)', async () => {
  test.setTimeout(150000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-oc-connect-'));
  const app = await launch(path.join(root, 'data'));
  const page = await app.firstWindow();
  try {
    await app.evaluate(({ ipcMain, dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      const model = (id: string, providerId: string, auth: string) => ({
        id, apiModelId: id, providerId, name: `${providerId} ${id}`, inProject: true, enabled: true, auth, readiness: auth === 'configured' ? 'CONFIGURED' : 'AUTH_REQUIRED',
        connected: auth === 'configured', variants: [], contextLimit: null, inputCost: null, outputCost: null, verification: null, error: '', favorite: false, recentAt: null, source: 'fixture',
        capabilities: { tools: true, input: ['text'], output: ['text'] },
      });
      const providers: any[] = [
        { id: 'nvidia', name: 'NVIDIA', integrationId: 'nvidia', inProject: true, enabled: true, connected: false, auth: 'required', methods: [{ id: null, type: 'key', label: 'API key' }], profiles: [] },
        { id: 'google', name: 'Google', integrationId: 'google', inProject: true, enabled: true, connected: false, auth: 'required', methods: [{ id: 'gsignin', type: 'oauth', label: 'Sign in with Google' }], profiles: [] },
      ];
      const state: any = {
        phase: 'ready', installed: true, version: 'fixture-2.0.32', error: '',
        catalogue: { providers, models: [model('free', 'nvidia', 'required')], agents: [{ id: 'build', name: 'Build', mode: 'primary' }], revision: 1, source: 'fixture', retrievedAt: 'test' },
        selected: null, sessions: [], messages: [], permissions: [], activity: [], changes: [], revision: 1, filesRevision: 0, reconciled: true,
      };
      const calls: any[] = ((globalThis as any).ocCalls = []);
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        if (op === 'agent.state' || op === 'agent.connect' || op === 'agent.refresh') return { ok: true, value: state };
        if (op === 'agent.models') return { ok: true, value: { items: state.catalogue.models, total: state.catalogue.models.length } };
        if (op === 'agent.connectKey') {
          calls.push({ op, providerId: input.providerId, keyLength: input.key.length });
          const p = providers.find((x) => x.id === input.providerId);
          p.auth = 'configured';
          state.catalogue.models = [model('free', 'nvidia', 'configured')];
          state.revision++;
          return { ok: true, value: state };
        }
        if (op === 'agent.oauth') {
          calls.push({ op, action: input.action, providerId: input.providerId, code: input.code });
          if (input.action === 'start') return { ok: true, value: { attemptId: 'att-1', status: 'pending', url: 'https://accounts.example.invalid/o', instructions: 'Paste the code shown after signing in.', mode: 'code' } };
          if (input.action === 'complete') {
            providers.find((x) => x.id === 'google').auth = 'configured';
            return { ok: true, value: { attemptId: 'att-1', status: 'complete' } };
          }
          return { ok: true, value: { attemptId: 'att-1', status: 'cancelled' } };
        }
        if (op === 'agent.auth') throw Error('The terminal fallback must not be used for key or OAuth providers.');
        return original(e, op, input);
      });
    }, root);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    const chip = page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first();
    await chip.click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await picker.getByRole('button', { name: 'OpenCode', exact: true }).click().catch(() => {});
    if (!(await picker.isVisible().catch(() => false))) await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    await picker.getByRole('button', { name: 'Connect a provider', exact: true }).click();
    const providers = picker.getByRole('list', { name: 'Providers' });
    await expect(providers).toContainText('NVIDIA');
    // API key, inline.
    await providers.getByRole('button', { name: 'Connect NVIDIA', exact: true }).click();
    const key = picker.getByLabel('NVIDIA API key');
    await expect(key).toHaveAttribute('type', 'password');
    await key.fill('nvapi-not-a-real-key-000000');
    await page.screenshot({ path: `${out}/opencode-key.png` });
    await picker.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(picker).toContainText('NVIDIA is connected', { timeout: 10000 });
    // Browser sign-in with a code.
    await picker.getByRole('button', { name: 'Connect a provider', exact: true }).click();
    await picker.getByRole('list', { name: 'Providers' }).getByRole('button', { name: 'Connect Google', exact: true }).click();
    await picker.getByRole('button', { name: 'Sign in with Google', exact: true }).click();
    await expect(picker).toContainText('Paste the code shown after signing in.');
    await picker.getByLabel('Sign-in code').fill('CODE-123');
    await page.screenshot({ path: `${out}/opencode-oauth-code.png` });
    await picker.getByRole('button', { name: 'Finish', exact: true }).click();
    await expect(picker).toContainText('Google is connected', { timeout: 10000 });
    const calls = await app.evaluate(() => (globalThis as any).ocCalls);
    expect(calls).toEqual([
      { op: 'agent.connectKey', providerId: 'nvidia', keyLength: 27 },
      { op: 'agent.oauth', action: 'start', providerId: 'google' },
      { op: 'agent.oauth', action: 'complete', providerId: 'google', code: 'CODE-123' },
    ]);
    // The key never appears anywhere in the page.
    await expect(page.locator('body')).not.toContainText('nvapi-not-a-real-key');
  } finally {
    await app.close();
  }
});
