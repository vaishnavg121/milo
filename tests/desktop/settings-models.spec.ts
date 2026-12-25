import { test, expect } from '@playwright/test';
import { launch } from './helpers';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openPage } from '../support/ui';
test('Settings runtime management separates metadata, authentication and inference', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo063-model-settings-')),
    app = await launch(path.join(root, 'data'));
  try {
    await app.evaluate(({ ipcMain, dialog }, root) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      const providers = [
        {
          id: 'nvidia',
          name: 'NVIDIA',
          inProject: true,
          enabled: true,
          connected: true,
          auth: 'configured',
          integrationId: 'nvidia',
          methods: [],
          profiles: [],
        },
        {
          id: 'google',
          name: 'Google',
          inProject: false,
          enabled: true,
          connected: false,
          auth: 'required',
          integrationId: 'google',
          methods: [],
          profiles: [],
        },
      ];
      const models = [
        {
          id: 'nemotron',
          apiModelId: 'nemotron',
          providerId: 'nvidia',
          name: 'Nemotron fixture',
          inProject: true,
          enabled: true,
          auth: 'configured',
          readiness: 'CONFIGURED',
          connected: true,
          variants: ['high', 'custom'],
          contextLimit: 128000,
          inputCost: 0,
          outputCost: 0,
          verification: null,
          error: '',
          favorite: false,
          recentAt: null,
          source: 'project',
          capabilities: { tools: true, input: ['text'], output: ['text'] },
        },
        {
          id: 'requires-setup',
          apiModelId: 'requires-setup',
          providerId: 'google',
          name: 'Google fixture',
          inProject: false,
          enabled: false,
          auth: 'required',
          readiness: 'AUTH_REQUIRED',
          connected: false,
          variants: [],
          contextLimit: null,
          inputCost: null,
          outputCost: null,
          verification: null,
          error: '',
          favorite: false,
          recentAt: null,
          source: 'models.dev',
          capabilities: { tools: true, input: ['text'], output: ['text'] },
        },
      ];
      const state: any = {
        phase: 'disconnected',
        installed: true,
        version: 'fixture-2.0.32',
        error: '',
        catalogue: {
          providers: [],
          models: [],
          agents: [],
          revision: 1,
          source: 'fixture',
          retrievedAt: 'test',
        },
        selected: null,
        sessions: [],
        messages: [],
        permissions: [],
        activity: [],
        changes: [],
        revision: 1,
        filesRevision: 0,
        reconciled: false,
      };
      (globalThis as any).settingsFixture = { inference: 0, auth: 0, connect: 0 };
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        const f = (globalThis as any).settingsFixture;
        if (op === 'agent.prompt' || op === 'agent.test' || op === 'agent.verifyBatch') {
          f.inference++;
          throw Error('Inference forbidden');
        }
        if (op === 'agent.state') return { ok: true, value: state };
        if (op === 'agent.connect') {
          f.connect++;
          state.phase = 'ready';
          state.catalogue = {
            ...state.catalogue,
            providers,
            models,
            agents: [
              { id: 'build', name: 'Build', mode: 'primary' },
              { id: 'plan', name: 'Plan', mode: 'primary' },
            ],
          };
          state.revision++;
          return { ok: true, value: state };
        }
        if (op === 'agent.audit')
          return {
            ok: true,
            value: { models, providers, at: new Date().toISOString(), source: 'fixture' },
          };
        if (op === 'agent.refresh') return { ok: true, value: state };
        if (op === 'agent.auth') {
          f.auth++;
          return { ok: true, value: { launched: true, message: 'Native setup fixture launched.' } };
        }
        return original(e, op, input);
      });
    }, root);
    const page = await app.firstWindow();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'OpenCode', 'Model catalog');
    await expect(page.getByText('No model metadata loaded', { exact: true })).toBeVisible();
    await expect(page.locator('.diagnostic-pagination')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Refresh Metadata', exact: true }),
    ).toBeDisabled();
    await openPage(page, 'OpenCode', 'Connection');
    await page.getByRole('button', { name: 'Choose audit workspace', exact: true }).click();
    await openPage(page, 'OpenCode', 'Model catalog');
    await page.getByRole('button', { name: 'Refresh Metadata', exact: true }).click();
    await expect(page.locator('.diagnostic-table tbody tr')).toHaveCount(2);
    await expect(page.locator('.diagnostic-table')).toContainText('Configured, not verified');
    await expect(page.locator('.diagnostic-table')).toContainText('Setup required');
    await expect(page.locator('.diagnostic-table')).not.toContainText('Verified working');
    await page.getByRole('button', { name: 'Details for nvidia/nemotron', exact: true }).click();
    const details = page.getByRole('dialog', { name: 'Model details', exact: true });
    await expect(details).toContainText('128,000');
    await expect(details).toContainText('high, custom');
    await page.keyboard.press('Escape');
    await openPage(page, 'OpenCode', 'Inference providers');
    await page.getByRole('button', { name: 'Configure Google', exact: true }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Native setup fixture' }),
    ).toBeVisible();
    await openPage(page, 'OpenCode', 'Connection');
    await expect(
      page.getByRole('button', { name: 'Reconnect OpenCode', exact: true }),
    ).toBeVisible();
    await mkdir('evidence/local/072/settings-desktop', { recursive: true });
    await page.screenshot({ path: 'evidence/local/072/settings-desktop/models-management.png' });
    const facts = await app.evaluate(() => (globalThis as any).settingsFixture);
    expect(facts.inference).toBe(0);
    expect(facts.auth).toBe(1);
  } finally {
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
});
