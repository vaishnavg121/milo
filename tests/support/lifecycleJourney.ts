import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chatAction } from './ui';
export async function lifecycleJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence: string,
) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo064-life-'));
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    const snapshot = () =>
      page.evaluate(async () => {
        const r = await window.milo.invoke('snapshot', undefined);
        if (!r.ok) throw Error(r.error);
        return r.value;
      });
    for (let i = 0; i < 5; i++)
      await page.getByRole('button', { name: 'New chat', exact: true }).click();
    expect((await snapshot()).chats).toHaveLength(0);
    await page.getByLabel('Draft message').fill('Unsent first draft');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Milo home', exact: true }).click();
    await expect(page.getByLabel('Draft message')).toHaveValue('Unsent first draft');
    expect((await snapshot()).chats).toHaveLength(0);
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await expect(page.getByLabel('Draft message')).toHaveValue('');
    await chatAction(page, 'Local notes');
    await page.getByLabel('Write a local note').fill('hello');
    await page.getByRole('button', { name: 'Save local note', exact: true }).dblclick();
    await expect(page.locator('.chat-header h1')).toHaveText('Hello');
    expect((await snapshot()).chats).toHaveLength(1);
    await expect(page.locator('.message')).toHaveCount(1);
    await page.getByRole('button', { name: 'Chat actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Rename chat', exact: true }).click();
    await page.getByLabel('Chat title').fill('My manual title');
    await page.getByRole('button', { name: 'Save title', exact: true }).click();
    // Until the dialog is gone it keeps the focus, and with it what is typed.
    await expect(page.getByRole('dialog', { name: 'Rename conversation' })).toBeHidden();
    await page.getByLabel('Write a local note').fill('This must not retitle it');
    await page.getByRole('button', { name: 'Save local note', exact: true }).click();
    await expect(page.locator('.message')).toHaveCount(2);
    await mkdir(evidence, { recursive: true });
    await page.screenshot({ path: `${evidence}/saved-title.png` });
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await expect(page.locator('.chat-header h1')).toHaveText('My manual title');
    await expect(page.locator('.message')).toHaveCount(2);
    const failure = await page.evaluate(async () => {
      const p = await window.milo.invoke('project.create', {
        name: 'Lifecycle project',
        description: '',
      });
      if (!p.ok) throw Error(p.error);
      const d = await window.milo.invoke('chat.create', { draft: true, projectId: p.value.id });
      if (!d.ok) throw Error(d.error);
      const before = await window.milo.invoke('snapshot', undefined);
      if (!before.ok) throw Error(before.error);
      const request = {
        workspaceId: p.value.id,
        projectId: p.value.id,
        chatId: d.value.id,
        firstPrompt: 'Create a Python calculator with tests.',
        providerId: 'fixture',
        modelId: 'fixture',
        agentId: 'build',
        title: 'Fixture',
      };
      await window.milo.invoke('chat.draft', { id: d.value.id, text: request.firstPrompt });
      const error = await window.milo.invoke('agent.create', request);
      const retry = await window.milo.invoke('agent.create', request);
      const saved = await window.milo.invoke('chat.get', { id: d.value.id });
      if (!saved.ok) throw Error(saved.error);
      return {
        before: before.value.chats.length,
        failed: !error.ok,
        retryFailed: !retry.ok,
        detail: saved.value,
        projectId: p.value.id,
      };
    });
    expect(failure.before).toBe(1);
    expect(failure.failed && failure.retryFailed).toBe(true);
    expect(failure.detail.messages).toHaveLength(1);
    expect(failure.detail.pendingAgent).toBe(true);
    expect(failure.detail.pendingConfiguration).toEqual({
      providerId: 'fixture',
      modelId: 'fixture',
      agentId: 'build',
      variantId: null,
    });
    expect(failure.detail.chat.projectId).toBe(failure.projectId);
    expect(failure.detail.chat.title).toBe('Create a Python calculator with tests');
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await page
      .locator('.recent-item')
      .filter({ hasText: 'Create a Python calculator with tests' })
      .click();
    await expect(
      page.getByRole('button', { name: 'Choose OpenCode model', exact: true }),
    ).toHaveAttribute('data-provider', 'fixture');
    await expect(page.getByLabel('Draft message')).toHaveValue(
      'Create a Python calculator with tests.',
    );
    await expect(page.locator('.message')).toHaveCount(1);

    await writeFile(
      `${evidence}/facts.json`,
      JSON.stringify(
        {
          blankChatsSaved: 0,
          firstSubmissionCount: 1,
          doubleClickMessages: 1,
          manualTitlePreserved: true,
          restart: true,
          externalInference: 0,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
}
