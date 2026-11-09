import { expectChoices } from '../support/choices';
import { test, expect } from '@playwright/test';
import { mkdtemp, rm, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { launch } from './helpers';
test('mocked model picker filters, preserves cancelled selection, configures OAuth and separates TLS from authentication', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo041-model-ui-'));
  const app = await launch(path.join(root, 'data'));
  try {
    await app.evaluate(({ ipcMain, dialog }, root) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      const provider = (id: string) => ({
        id,
        name: id === 'nvidia' ? 'NVIDIA fixture' : 'OAuth fixture',
        integrationId: id,
        inProject: id === 'nvidia',
        enabled: true,
        connected: id === 'nvidia',
        auth: id === 'nvidia' ? 'configured' : 'required',
        methods: [
          {
            type: id === 'nvidia' ? 'key' : 'oauth',
            label: id === 'nvidia' ? 'API key' : 'Subscription sign-in',
          },
        ],
        profiles:
          id === 'nvidia'
            ? [{ id: 'fixture-profile', label: 'Test account', type: 'key', needsAuth: false }]
            : [],
      });
      const model = (id: string, p: string, variants: string[]) => ({
        id,
        apiModelId: id,
        providerId: p,
        name: `Mock ${id}`,
        inputCost: 0,
        outputCost: 0,
        enabled: p === 'nvidia',
        inProject: p === 'nvidia',
        readiness: p === 'nvidia' ? 'CONFIGURED' : 'AUTH_REQUIRED',
        auth: p === 'nvidia' ? 'configured' : 'required',
        connected: p === 'nvidia',
        variants,
        capabilities: { tools: true, input: ['text'], output: ['text'] },
        verification: null,
        error: '',
        favorite: false,
        recentAt: null,
        source: p === 'nvidia' ? 'project' : 'models.dev',
      });
      const models: any[] = [
        model('model-a', 'nvidia', ['low', 'high']),
        model('model-b', 'nvidia', []),
        model('needs-login', 'oauth', []),
      ];
      const state: any = {
        phase: 'disconnected',
        installed: true,
        version: 'mock-2.0.32',
        error: '',
        catalogue: {
          providers: [provider('nvidia'), provider('oauth')],
          models: models.filter((m) => m.inProject),
          agents: [
            { id: 'build', name: 'Build', mode: 'primary' },
            { id: 'plan', name: 'Plan', mode: 'primary' },
          ],
          revision: 1,
          source: 'mock official fixture',
          retrievedAt: 'test',
        },
        selected: null,
        sessions: [],
        messages: [],
        permissions: [],
        activity: [],
        changes: [],
        revision: 0,
        filesRevision: 0,
        reconciled: false,
      };
      (globalThis as any).modelAuthConfigured = false;
      (globalThis as any).modelTestCount = 0;
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (event, op, input) => {
        if (!op.startsWith('agent.')) return original(event, op, input);
        if (op === 'agent.connect') {
          state.phase = 'ready';
          state.reconciled = true;
          state.selected = {
            id: '11111111-1111-4111-a111-111111111111',
            chatId: '22222222-2222-4222-a222-222222222222',
            workspaceId: input.workspaceId,
            directory: root,
            projectId: null,
            providerId: 'nvidia',
            modelId: 'model-a',
            agentId: 'build',
            variantId: 'high',
            remoteId: 'mock-session',
            title: 'Mock configuration session',
            state: 'idle',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            usage: null,
            error: '',
            lastEventId: null,
          };
          state.sessions = [state.selected];
        }
        if (op === 'agent.models') {
          let items = models.filter(
            (m) =>
              (!input.providerId || m.providerId === input.providerId) &&
              `${m.name} ${m.id} ${m.providerId}`.toLowerCase().includes(input.query.toLowerCase()),
          );
          if (
            input.filter === 'project' ||
            input.filter === 'ready' ||
            input.filter === 'connected'
          )
            items = items.filter((m) => m.inProject);
          if (input.filter === 'setup') items = items.filter((m) => !m.inProject);
          if (input.filter === 'favorites') items = items.filter((m) => m.favorite);
          if (input.filter === 'recent') items = items.filter((m) => m.recentAt);
          return {
            ok: true,
            value: {
              items: structuredClone(items),
              total: items.length,
              source: 'mock',
              retrievedAt: 'test',
            },
          };
        }
        if (op === 'agent.favorite') {
          models.find((m) => m.providerId === input.providerId && m.id === input.modelId).favorite =
            input.favorite;
          state.catalogue.revision++;
        }
        if (op === 'agent.auth')
          return {
            ok: true,
            value: {
              launched: true,
              message: 'Mock native authentication terminal; no credentials entered.',
            },
          };
        if (op === 'agent.refresh' && (globalThis as any).modelAuthConfigured) {
          const m = models[2];
          Object.assign(m, {
            enabled: true,
            inProject: true,
            readiness: 'CONFIGURED',
            auth: 'configured',
            connected: true,
          });
          Object.assign(state.catalogue.providers[1], {
            connected: true,
            auth: 'configured',
            inProject: true,
            profiles: [
              { id: 'oauth-fixture', label: 'Subscription', type: 'oauth', needsAuth: false },
            ],
          });
          state.catalogue.models = models;
          state.catalogue.revision++;
        }
        if (op === 'agent.configure') {
          Object.assign(state.selected, {
            providerId: input.providerId,
            modelId: input.modelId,
            agentId: input.agentId,
            variantId: input.variantId,
          });
          models.find((m) => m.id === input.modelId).recentAt = new Date().toISOString();
        }
        if (op === 'agent.test') {
          (globalThis as any).modelTestCount++;
          return {
            ok: true,
            value: {
              state: 'CONNECTION_ERROR',
              kind: 'tls',
              error:
                'TLS certificate verification failed (SELF_SIGNED_CERT_IN_CHAIN). Authentication is unchanged.',
              at: new Date().toISOString(),
              variantId: null,
              lastVerifiedAt: null,
            },
          };
        }
        state.revision++;
        return {
          ok: true,
          value: ['agent.state', 'agent.connect', 'agent.configure', 'agent.refresh'].includes(op)
            ? structuredClone(state)
            : true,
        };
      });
    }, root);
    const page = await app.firstWindow();
    await page.keyboard.press('Control+Shift+W');
    await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
    const panel = page.locator('.compact-agent');
    await panel.getByRole('button', { name: 'Connect OpenCode', exact: true }).click();
    await expect(panel.getByLabel('OpenCode thinking effort')).toHaveAttribute(
      'data-value',
      'high',
    );
    await panel.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    await page.getByRole('button', { name: 'Model details & setup', exact: true }).click();
    let picker = page.getByRole('dialog', { name: 'OpenCode models', exact: true });
    await picker.getByRole('tab', { name: 'All Models', exact: true }).click();
    await expect(picker.getByRole('listbox').getByRole('option')).toHaveCount(3);
    await picker.getByRole('button', { name: 'Favorite nvidia/model-a', exact: true }).click();
    await picker.getByRole('tab', { name: 'Favorites', exact: true }).click();
    await expect(picker.getByRole('listbox').getByRole('option')).toHaveCount(1);
    await picker.getByRole('tab', { name: 'Setup Required', exact: true }).click();
    await picker.getByRole('option', { name: 'oauth/needs-login', exact: true }).click();
    await expect(
      picker.getByRole('button', { name: 'Test Connection', exact: true }),
    ).toBeDisabled();
    await picker.getByRole('button', { name: 'Configure & Select', exact: true }).click();
    await expect(picker).toContainText('Mock native authentication');
    await picker.getByRole('button', { name: 'Cancel configuration', exact: true }).click();
    await picker.getByRole('button', { name: 'Cancel · keep previous model', exact: true }).click();
    await expect(
      panel.getByRole('button', { name: 'Choose OpenCode model', exact: true }),
    ).toContainText('Mock model-a');
    await expect(panel.getByLabel('OpenCode thinking effort')).toHaveAttribute(
      'data-value',
      'high',
    );
    await panel.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    await page.getByRole('button', { name: 'Model details & setup', exact: true }).click();
    picker = page.getByRole('dialog', { name: 'OpenCode models', exact: true });
    await picker.getByRole('tab', { name: 'Setup Required', exact: true }).click();
    await picker.getByRole('option', { name: 'oauth/needs-login', exact: true }).click();
    await picker.getByRole('button', { name: 'Configure & Select', exact: true }).click();
    await app.evaluate(() => ((globalThis as any).modelAuthConfigured = true));
    await picker
      .getByRole('button', { name: 'Refresh & select requested model', exact: true })
      .click();
    await expect(picker).not.toBeVisible();
    await page.getByRole('dialog', {name:'OpenCode selection',exact:true}).getByRole('button',{name:'Apply selection',exact:true}).click();
    await expect(
      panel.getByRole('button', { name: 'Choose OpenCode model', exact: true }),
    ).toContainText('Mock needs-login');
    await expectChoices(panel, 'OpenCode thinking effort', ['Default']);
    expect(await app.evaluate(() => (globalThis as any).modelTestCount)).toBe(0);
    await panel.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    await page.getByRole('button', { name: 'Model details & setup', exact: true }).click();
    picker = page.getByRole('dialog', { name: 'OpenCode models', exact: true });
    await expect(
      picker.getByRole('button', { name: 'Test Connection', exact: true }),
    ).toBeDisabled();
    await picker.getByRole('checkbox').check();
    await picker.getByRole('button', { name: 'Test Connection', exact: true }).click();
    await expect(picker).toContainText('SELF_SIGNED_CERT_IN_CHAIN');
    await expect(picker.getByLabel('Selected model details')).toContainText('configured');
    await mkdir('evidence/v0.6.2/mock-ui', { recursive: true });
    await page.screenshot({
      path: 'evidence/v0.6.2/mock-ui/model-picker.png',
      animations: 'disabled',
    });
    await picker.getByRole('button', { name: 'Cancel · keep previous model', exact: true }).click();
  } finally {
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
});

test('Settings exposes complete actual model diagnostics without automatic inference', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo050-diagnostics-')),
    app = await launch(path.join(root, 'data'));
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ dialog }, root) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
    }, root);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await page.getByRole('button', { name: 'Choose audit workspace', exact: true }).click();
    await page.getByRole('button', { name: 'Refresh model audit', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('model entries');
    await page.getByLabel('Audit provider').selectOption('nvidia');
    await page.getByLabel('Audit status').selectOption('configured');
    await expect(page.locator('.diagnostic-table tbody tr').first()).toBeVisible();
    await page.locator('.verification-batch summary').click();
    await expect(page.getByRole('button', { name: 'Run approved batch' })).toBeDisabled();
    await page.screenshot({ path: 'evidence/v0.6.2/ux/diagnostics.png' });
  } finally {
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
});
