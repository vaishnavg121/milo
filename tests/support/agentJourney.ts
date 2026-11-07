import { expect, type ElectronApplication } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
export async function agentConnectionJourney(
  app: ElectronApplication,
  root: string,
  evidence: string,
) {
  const page = await app.firstWindow();
  await app.evaluate(({ dialog }, root) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
  }, root);
  await page.getByRole('button', { name: 'Workspace', exact: true }).click();
  await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
  await expect(page.getByRole('tree', { name: 'Workspace files' })).toBeVisible();
  const panel = page.locator('.compact-agent');
  await panel.getByRole('button', { name: 'Connect OpenCode', exact: true }).click();
  await expect(panel.getByRole('status')).toContainText('Connected to managed OpenCode', {
    timeout: 90000,
  });
  const state = await page.evaluate(async () => {
    const ws = await window.milo.invoke('workspace.state', undefined);
    if (!ws.ok || !ws.value.activeId) throw Error('Workspace missing');
    const result = await window.milo.invoke('agent.state', { workspaceId: ws.value.activeId });
    if (!result.ok || !result.value) throw Error('Agent missing');
    return { ...result.value, workspaceId: ws.value.activeId };
  });
  expect(state.version).toBe('2.0.32');
  expect(state.catalogue.models.length).toBeGreaterThan(0);
  expect(JSON.stringify(state)).not.toMatch(/Authorization|OPENCODE_PASSWORD|headers|executable/);
  const model = state.catalogue.models.find((m) => m.inputCost === 0 && m.outputCost === 0)!;
  expect(model).toBeTruthy();
  await panel.getByLabel('OpenCode provider', { exact: true }).selectOption(model.providerId);
  await panel.getByLabel('OpenCode model', { exact: true }).selectOption(model.id);
  await panel.getByLabel('OpenCode agent', { exact: true }).selectOption('build');
  await panel.getByRole('button', { name: 'Create OpenCode session', exact: true }).click();
  await expect(panel.getByLabel('OpenCode prompt', { exact: true })).toBeEnabled();
  const session = await page.evaluate(async (workspaceId) => {
    const r = await window.milo.invoke('agent.state', { workspaceId });
    return r.ok ? r.value?.selected : null;
  }, state.workspaceId);
  expect(session?.remoteId).toBeTruthy();
  await panel.getByText('Open in Chats ↗', { exact: true }).click();
  const connected = page.locator('.chat-view > .opencode-panel');
  await expect(connected.getByLabel('OpenCode prompt', { exact: true })).toBeEnabled();
  await mkdir(evidence, { recursive: true });
  await page.screenshot({ path: `${evidence}/opencode-connected.png`, animations: 'disabled' });
  await connected.getByRole('button', { name: 'Disconnect OpenCode', exact: true }).click();
  await expect(connected.getByRole('status')).toContainText('disconnected');
  await connected.getByRole('button', { name: 'Resume saved session', exact: true }).click();
  try {
    await expect(connected.getByLabel('OpenCode prompt', { exact: true })).toBeEnabled({
      timeout: 90000,
    });
  } catch (error) {
    const failure = await page.evaluate(
      async (workspaceId) => window.milo.invoke('agent.state', { workspaceId }),
      state.workspaceId,
    );
    await writeFile('artifacts/local/agent-resume-failure.json', JSON.stringify(failure, null, 2));
    throw error;
  }
  const resumed = await page.evaluate(
    async ({ workspaceId, id }) => {
      const r = await window.milo.invoke('agent.state', { workspaceId });
      return r.ok && r.value?.selected?.remoteId === id;
    },
    { workspaceId: state.workspaceId, id: session!.remoteId },
  );
  expect(resumed).toBe(true);
  await writeFile(
    `${evidence}/opencode-connection.json`,
    JSON.stringify(
      {
        kind: 'real installed CLI; no model request',
        version: state.version,
        models: state.catalogue.models.length,
        agents: state.catalogue.agents.map((a) => a.id),
        created: true,
        resumedSameRemoteSession: resumed,
        rendererReceivedCredentials: false,
      },
      null,
      2,
    ),
  );
  await connected.getByRole('button', { name: 'Disconnect OpenCode', exact: true }).click();
  return session!;
}
export async function agentResumeJourney(
  app: ElectronApplication,
  session: { id: string; remoteId: string; workspaceId: string },
) {
  const page = await app.firstWindow();
  await page.getByRole('button', { name: 'Workspace', exact: true }).click();
  const panel = page.locator('.compact-agent');
  await expect(panel).toContainText('Saved session · resume required');
  await panel.getByRole('button', { name: 'Resume saved session', exact: true }).click();
  await expect(panel.getByLabel('OpenCode prompt', { exact: true })).toBeEnabled({
    timeout: 90000,
  });
  const result = await page.evaluate(
    async (workspaceId) => window.milo.invoke('agent.state', { workspaceId }),
    session.workspaceId,
  );
  expect(result.ok && result.value?.selected?.remoteId).toBe(session.remoteId);
  await panel.getByRole('button', { name: 'Disconnect OpenCode', exact: true }).click();
}
