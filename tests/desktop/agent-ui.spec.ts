import { choose, expectChoices } from '../support/choices';
import { test, expect } from '@playwright/test';
import { mkdtemp, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { launch } from './helpers';
test('mocked provider UI streams, displays tools, requires approval and confirms stop', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-agent-ui-'));
  const app = await launch(path.join(root, 'data'));
  try {
    await app.evaluate(({ ipcMain, dialog }, root) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      const state: any = {
        phase: 'disconnected',
        installed: true,
        version: 'mock-2.0.32',
        error: '',
        catalogue: {
          providers: [{ id: 'mock', name: 'Mock provider', methods: [], profiles: [] }],
          models: [
            {
              id: 'free',
              providerId: 'mock',
              name: 'Mock free',
              inputCost: 0,
              outputCost: 0,
              enabled: true,
              inProject: true,
              readiness: 'CONFIGURED',
              auth: 'configured',
              variants: [],
              capabilities: { tools: true, input: ['text'], output: ['text'] },
            },
          ],
          agents: [{ id: 'build', name: 'Build', description: '' }],
        },
        sessions: [],
        selected: null,
        messages: [],
        permissions: [],
        activity: [],
        changes: [],
        revision: 0,
        filesRevision: 0,
        reconciled: false,
      };
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (event, op, input) => {
        if (!op.startsWith('agent.')) return original(event, op, input);
        if (op === 'agent.models')
          return {
            ok: true,
            value: {
              items: state.catalogue.models.map((m: any) => ({
                ...m,
                enabled: true,
                inProject: true,
                readiness: 'CONFIGURED',
                auth: 'configured',
                connected: true,
                variants: [],
                capabilities: { tools: true, input: ['text'], output: ['text'] },
                verification: null,
                error: '',
                favorite: false,
                recentAt: null,
                source: 'project',
              })),
              total: 1,
              source: 'mock',
              retrievedAt: 'test',
            },
          };
        if (op === 'agent.connect') {
          state.phase = 'ready';
          state.reconciled = true;
        }
        if (op === 'agent.create') {
          state.selected = {
            ...input,
            id: '11111111-1111-4111-a111-111111111111',
            chatId: '22222222-2222-4222-a222-222222222222',
            remoteId: 'mock-remote',
            directory: root,
            state: 'idle',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            error: '',
            usage: null,
            lastEventId: null,
          };
          state.sessions = [state.selected];
        }
        if (op === 'agent.prompt') {
          state.selected.state = 'permission';
          state.messages = [
            {
              id: 'message-1',
              chatId: state.selected.chatId,
              role: 'assistant',
              content: 'Mock streamed response',
              state: 'streaming',
              agentId: 'build',
              modelId: 'free',
              createdAt: new Date().toISOString(),
              toolEvents: [
                { id: 'tool-1', name: 'edit', status: 'running', target: 'test.ts', detail: '' },
              ],
              contextRefs: [],
              accountId: null,
            },
          ];
          state.permissions = [
            {
              id: 'request-1',
              sessionId: state.selected.id,
              action: 'edit',
              resources: ['test.ts'],
              remember: false,
              message: 'Mock approval request',
              blocked: false,
            },
          ];
        }
        if (op === 'agent.permission') {
          (globalThis as any).mockDecision = input.decision;
          state.permissions = [];
          state.selected.state = 'running';
        }
        if (op === 'agent.stop') {
          state.selected.state = 'interrupted';
          state.messages[0].state = 'complete';
        }
        if (op === 'agent.disconnect') {
          state.phase = 'disconnected';
          state.reconciled = false;
        }
        state.revision++;
        return {
          ok: true,
          value:
            op === 'agent.state' || op === 'agent.connect'
              ? structuredClone(state)
              : op === 'agent.create'
                ? structuredClone(state.selected)
                : true,
        };
      });
    }, root);
    const page = await app.firstWindow();
    await page.keyboard.press('Control+Shift+W');
    await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
    const panel = page.locator('.compact-agent');
    await panel.getByRole('button', { name: 'Connect OpenCode', exact: true }).click();
    await panel.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'OpenCode selection', exact: true });
    await picker.locator('.selection-options button').first().click();
    await picker.getByRole('option', { name: 'mock/free', exact: true }).click();
    await picker.locator('[role=option][data-value="build"]').click();
    await picker.locator('[role=option][data-value=""]').click();
    await choose(panel, 'OpenCode agent', 'build');
    await panel.getByRole('button', { name: 'Create OpenCode session', exact: true }).click();
    await panel.getByLabel('OpenCode prompt', { exact: true }).fill('Mock task');
    await panel.getByLabel('OpenCode prompt', { exact: true }).press('Enter');
    const dialog = page.getByRole('dialog', { name: 'OpenCode permission request' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('test.ts');
    await expect(dialog.getByRole('checkbox')).toHaveCount(0);
    await mkdir('evidence/v0.6.2-correction/mock-ui', { recursive: true });
    await page.screenshot({
      path: 'evidence/v0.6.2-correction/mock-ui/permission.png',
      animations: 'disabled',
    });
    await dialog.getByRole('button', { name: 'Deny', exact: true }).click();
    expect(await app.evaluate(() => (globalThis as any).mockDecision)).toBe('reject');
    await expect(panel).toContainText('Mock streamed response');
    await expect(panel.locator('.agent-tool')).toContainText('edit');
    await panel.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(panel.locator('.agent-session-facts')).toContainText('interrupted');
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await expect(page.locator('.chat-header h1')).toHaveText('New chat');
    await expect(page.locator('.conversation-agent .message')).toHaveCount(0);
    await expect(page.getByLabel('Draft message')).toHaveValue('');
  } finally {
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
});
