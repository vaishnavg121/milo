import { choose, expectChoices, openConfiguration } from './choices';
import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
export async function uxJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence: string,
) {
  const root = await mkdtemp(path.join(tmpdir(), 'milo060-ux-')),
    data = path.join(root, 'data'),
    folder = path.join(root, 'workspace');
  await mkdir(folder);
  await mkdir(evidence, { recursive: true });
  await writeFile(path.join(folder, 'sample.py'), 'print("original")\n');
  let app = await launch(data);
  let terminalPid = 0;
  try {
    let page = await app.firstWindow();
    await expect(page.getByRole('heading', { name: 'New chat', exact: true })).toBeVisible();
    const initial = await page.evaluate(async () => {
      const r = await window.milo.invoke('snapshot', undefined);
      if (!r.ok) throw Error(r.error);
      return r.value;
    });
    expect(initial.chats).toHaveLength(0); // React strict effects must not duplicate startup chats.
    await app.evaluate(({ ipcMain, dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      const model = (id: string, variants: string[]) => ({
        id,
        apiModelId: id,
        providerId: 'fixture',
        name: id === 'balanced' ? 'Balanced model' : 'Simple model',
        inProject: true,
        enabled: true,
        readiness: 'CONFIGURED',
        auth: 'configured',
        connected: true,
        inputCost: 0,
        outputCost: 0,
        variants,
        capabilities: { tools: true, input: ['text'], output: ['text'] },
        verification: null,
        error: '',
        favorite: false,
        recentAt: null,
        source: 'project',
      });
      const models = [model('balanced', ['none', 'thinking']), model('simple', [])];
      const state: any = {
        phase: 'disconnected',
        installed: true,
        version: 'mock-2.0.32',
        error: '',
        catalogue: {
          providers: [
            {
              id: 'fixture',
              name: 'Fixture provider',
              inProject: true,
              enabled: true,
              connected: true,
              auth: 'configured',
              methods: [{ type: 'key', label: 'API key' }],
              profiles: [],
            },
          ],
          models,
          agents: [
            { id: 'build', name: 'Build', mode: 'primary' },
            { id: 'plan', name: 'Plan', mode: 'primary' },
          ],
          revision: 1,
          source: 'synthetic UI fixture',
          retrievedAt: 'test',
        },
        sessions: [],
        selected: null,
        messages: [],
        permissions: [],
        activity: [],
        changes: [],
        revision: 1,
        filesRevision: 0,
        reconciled: false,
      };
      (globalThis as any).uxPromptCount = 0;
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (event, op, input) => {
        if (op === 'agent.prompt' || op === 'agent.test' || op === 'agent.create') {
          (globalThis as any).uxPromptCount++;
          return { ok: false, error: 'No inference permitted in this UI journey.' };
        }
        if (op === 'agent.connect') {
          state.phase = 'ready';
          state.reconciled = true;
          state.revision++;
          return { ok: true, value: state };
        }
        if (op === 'agent.state') return { ok: true, value: state };
        if (op === 'agent.models')
          return {
            ok: true,
            value: {
              items: models.filter(
                (m) =>
                  (!input.providerId || m.providerId === input.providerId) &&
                  `${m.name} ${m.id}`.toLowerCase().includes(input.query.toLowerCase()),
              ),
              total: models.length,
            },
          };
        const r = await original(event, op, input);
        if (op === 'terminal.start' && r.ok) (globalThis as any).uxTerminal = r.value;
        return r;
      });
    }, folder);
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    await page.getByRole('button', { name: 'Connect OpenCode', exact: true }).click();
    await expect(page.getByLabel('Search OpenCode models')).toBeVisible();
    let picker = page.getByRole('dialog', { name: 'OpenCode selection', exact: true });
    await picker.getByRole('option', { name: 'fixture/balanced', exact: true }).click({modifiers:['Shift']});
    await expect(picker.locator('code')).toHaveCount(0);
    await expect(picker.getByRole('button', { name: 'Test Connection', exact: true })).toHaveCount(
      0,
    );
    await page.screenshot({ path: `${evidence}/quick-model-picker.png` });
    await picker.getByRole('option', { name: 'Build', exact: true }).click();
    await picker.locator('[role=option][data-value=""]').click();
    const conversation = page.locator('.conversation-agent');
    await conversation.getByRole('button',{name:'Choose OpenCode model',exact:true}).click();
    await picker.getByRole('option',{name:'fixture/simple',exact:true}).click();
    await expect(picker).toHaveCount(0);
    await expect(conversation.getByRole('button',{name:'Choose OpenCode model',exact:true})).toHaveAttribute('data-model','simple');
    await conversation.getByRole('button',{name:'Choose OpenCode model',exact:true}).click();
    await picker.getByRole('option',{name:'fixture/balanced',exact:true}).click();
    await expect(picker).toHaveCount(0);
    await choose(conversation, 'OpenCode agent', 'plan');
    await choose(conversation, 'OpenCode thinking effort', 'thinking');
    await openConfiguration(conversation, 'effort');
    await expect(
      page.getByRole('listbox', { name: 'OpenCode thinking effort', exact: true }),
    ).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `${evidence}/effort-picker.png` });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    picker = page.getByRole('dialog', { name: 'OpenCode selection', exact: true });
    await picker.getByRole('option', { name: 'fixture/simple', exact: true }).click();
    await picker.locator('[role=option][data-value="plan"]').click();
    await picker.locator('[role=option][data-value=""]').click();
    await expect(
      conversation.getByRole('button', { name: 'Choose OpenCode model', exact: true }),
    ).toHaveAttribute('data-variant', '');
    await expectChoices(conversation, 'OpenCode thinking effort', ['Default']);
    await page.getByRole('button', { name: 'Local notes', exact: true }).click();
    await page.getByLabel('Write a local note').fill('UX context note');
    await page.getByRole('button', { name: 'Save local note', exact: true }).click();
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await expect(page.locator('.message')).toContainText('UX context note');
    await page.getByRole('treeitem', { name: 'sample.py', exact: true }).click();
    const tools = page.getByRole('navigation', { name: 'Work tools', exact: true });
    await expect(tools.getByRole('button', { name: 'Editor', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const editor = page.getByRole('textbox', { name: 'Source code editor', exact: true });
    await editor.focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('print("retained buffer")');
    await tools.getByRole('button', { name: 'Terminal', exact: true }).click();
    await page.getByRole('button', { name: 'Start PowerShell', exact: true }).click();
    const terminal = await app.evaluate(() => (globalThis as any).uxTerminal);
    terminalPid = terminal.pid;
    await page.screenshot({ path: `${evidence}/work-terminal.png` });
    await page.getByRole('button', { name: 'Close tools', exact: true }).click();
    process.kill(terminalPid, 0);
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await tools.getByRole('button', { name: 'Editor', exact: true }).click();
    await expect(page.locator('.conversation-dock .monaco-editor:visible')).toContainText(
      'retained buffer',
    );
    await page.screenshot({ path: `${evidence}/work-editor.png` });
    await page.getByRole('button', { name: 'Close tools', exact: true }).click();
    await page.getByRole('button', { name: 'Chat', exact: true }).click();
    await page.keyboard.press('Control+n');
    await expect(page.locator('.chat-header h1')).toHaveText('New chat');
    const count = await page.evaluate(async () => {
      const r = await window.milo.invoke('snapshot', undefined);
      return r.ok ? r.value.chats.length : 0;
    });
    expect(count).toBe(1);
    await page.getByRole('button', { name: 'Local notes', exact: true }).click();
    await page.getByLabel('Write a local note').fill('A newer conversation');
    await page.getByRole('button', { name: 'Save local note', exact: true }).click();
    await page.locator('.recent-item').filter({ hasText: 'UX context note' }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Milo Theme Studio', exact: true }),
    ).toBeVisible();
    expect(await app.evaluate(() => (globalThis as any).uxPromptCount)).toBe(0);
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await expect(page.locator('.chat-header h1')).toHaveText('UX context note');
    const restored = await page.evaluate(async () => {
      const r = await window.milo.invoke('snapshot', undefined);
      return r.ok ? r.value : null;
    });
    expect(restored?.chats).toHaveLength(2);
    await page.screenshot({ path: `${evidence}/restored-conversation.png` });
    await writeFile(
      `${evidence}/ux-verification.json`,
      JSON.stringify(
        {
          modelSource: 'synthetic UI fixture, not live inference',
          inferenceRequests: 0,
          freshStartupChats: 1,
          chatsAfterShortcut: 2,
          lastConversationRestored: true,
          unsavedEditorRetained: true,
          terminalSurvivedDockClose: true,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
    if (terminalPid) {
      let alive = true;
      for (let i = 0; i < 40; i++) {
        try {
          process.kill(terminalPid, 0);
        } catch {
          alive = false;
          break;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      expect(alive).toBe(false);
    }
    await rm(root, { recursive: true, force: true });
  }
}
