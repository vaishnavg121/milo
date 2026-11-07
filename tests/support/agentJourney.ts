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
  const model = state.catalogue.models.find(
    (m) => m.providerId === 'nvidia' && m.inProject && m.inputCost === 0 && m.outputCost === 0,
  )!;
  expect(model).toBeTruthy();
  await panel.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
  const picker = page.getByRole('dialog', { name: 'OpenCode models', exact: true });
  await picker.getByLabel('Search OpenCode models').fill(model.id);
  await picker
    .getByRole('option', { name: `${model.providerId}/${model.id}`, exact: true })
    .click();
  await picker.getByRole('button', { name: 'Select model', exact: true }).click();
  await panel.getByLabel('OpenCode agent', { exact: true }).selectOption('build');
  await panel.getByRole('button', { name: 'Create OpenCode session', exact: true }).click();
  await expect(panel.getByLabel('OpenCode prompt', { exact: true })).toBeEnabled();
  const session = await page.evaluate(async (workspaceId) => {
    const r = await window.milo.invoke('agent.state', { workspaceId });
    return r.ok ? r.value?.selected : null;
  }, state.workspaceId);
  expect(session?.remoteId).toBeTruthy();
  const actual = async () =>
    page.evaluate(async (workspaceId) => {
      const r = await window.milo.invoke('agent.state', { workspaceId });
      return r.ok ? r.value?.selected : null;
    }, state.workspaceId);
  await panel.getByLabel('OpenCode agent', { exact: true }).selectOption('plan');
  await expect.poll(async () => (await actual())?.agentId).toBe('plan');
  if (model.variants.length) {
    await panel
      .getByLabel('OpenCode thinking effort', { exact: true })
      .selectOption(model.variants[0]);
    await expect.poll(async () => (await actual())?.variantId).toBe(model.variants[0]);
  }
  await panel.getByLabel('OpenCode agent', { exact: true }).selectOption('build');
  await expect.poll(async () => (await actual())?.agentId).toBe('build');
  await panel.getByLabel('OpenCode thinking effort', { exact: true }).selectOption('');
  await expect.poll(async () => (await actual())?.variantId).toBe(null);
  expect((await actual())?.remoteId).toBe(session!.remoteId);
  const refreshed = await page.evaluate(
    async ({ workspaceId, providerId, modelId }) =>
      window.milo.invoke('agent.refresh', { workspaceId, requested: { providerId, modelId } }),
    { workspaceId: state.workspaceId, providerId: model.providerId, modelId: model.id },
  );
  expect(refreshed.ok).toBe(true);
  if (refreshed.ok) expect(refreshed.value.selected?.remoteId).toBe(session!.remoteId);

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
  const final = await page.evaluate(async (workspaceId) => {
    const r = await window.milo.invoke('agent.state', { workspaceId });
    return r.ok ? r.value?.selected : null;
  }, state.workspaceId);
  return final!;
}
export async function agentResumeJourney(
  app: ElectronApplication,
  session: {
    id: string;
    remoteId: string;
    workspaceId: string;
    modelId: string;
    agentId: string;
    variantId: string | null;
  },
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
  expect(result.ok && result.value?.selected?.modelId).toBe(session.modelId);
  expect(result.ok && result.value?.selected?.agentId).toBe(session.agentId);
  expect(result.ok && result.value?.selected?.variantId).toBe(session.variantId);
  await panel.getByRole('button', { name: 'Disconnect OpenCode', exact: true }).click();
}
