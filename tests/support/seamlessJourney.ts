import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
export async function seamlessJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence: string,
) {
  const root = await mkdtemp(path.join(tmpdir(), 'milo062-selection-'));
  await mkdir(evidence, { recursive: true });
  const app = await launch(path.join(root, 'data'));
  try {
    const page = await app.firstWindow();
    await expect(page.getByLabel('Draft message')).toBeVisible();
    const chatId = await page.evaluate(async () => {
      const r = await window.milo.invoke('snapshot', undefined);
      if (!r.ok) throw Error(r.error);
      return r.value.chats[0].id;
    });
    await app.evaluate(
      ({ ipcMain, dialog }, { root, chatId }) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
        const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
        const provider = (id: string, auth: string) => ({
          id,
          name: id === 'fixture' ? 'Fixture provider' : 'Setup provider',
          integrationId: id,
          inProject: auth === 'configured',
          enabled: true,
          connected: auth === 'configured',
          auth,
          methods: [],
          profiles: [],
        });
        const model = (
          id: string,
          p = 'fixture',
          variants = ['none', 'medium', 'custom-deep'],
        ) => ({
          id,
          apiModelId: id,
          providerId: p,
          name: `Model ${id}`,
          contextLimit: 128000,
          inputCost: 0,
          outputCost: 0,
          inProject: p === 'fixture',
          enabled: p === 'fixture',
          readiness: p === 'fixture' ? 'CONFIGURED' : 'AUTH_REQUIRED',
          auth: p === 'fixture' ? 'configured' : 'required',
          connected: p === 'fixture',
          variants,
          capabilities: { tools: true, input: ['text'], output: ['text'] },
          verification: null,
          error: '',
          favorite: id === 'm000',
          recentAt: id === 'm001' ? '2026-11-09T00:00:00Z' : null,
          source: 'project',
        });
        const models = Array.from({ length: 180 }, (_, i) =>
          model(`m${String(i).padStart(3, '0')}`),
        );
        models.push(model('plain', 'fixture', []), model('needs-setup', 'setup', []));
        const state: any = {
          phase: 'disconnected',
          installed: true,
          version: 'fixture-2.0.32',
          error: '',
          catalogue: {
            providers: [provider('fixture', 'configured'), provider('setup', 'required')],
            models: models.filter((m) => m.inProject),
            agents: [
              { id: 'build', name: 'Build', mode: 'primary' },
              { id: 'plan', name: 'Plan', mode: 'primary' },
              { id: 'custom-primary', name: 'Custom primary', mode: 'primary' },
            ],
            revision: 1,
            source: 'synthetic fixture',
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
        (globalThis as any).seamless = {
          state,
          models,
          connects: 0,
          auth: 0,
          inference: 0,
          configs: [],
        };
        ipcMain.removeHandler('milo:invoke');
        ipcMain.handle('milo:invoke', async (e, op, input) => {
          const fixture = (globalThis as any).seamless;
          if (['agent.prompt', 'agent.test', 'agent.create'].includes(op)) {
            fixture.inference++;
            return { ok: false, error: 'Inference forbidden' };
          }
          if (op === 'agent.connect') {
            fixture.connects++;
            if (fixture.connects === 1) return { ok: false, error: 'Fixture connection failure' };
            state.phase = 'ready';
            state.reconciled = true;
            state.revision++;
            return { ok: true, value: state };
          }
          if (op === 'agent.auth') {
            fixture.auth++;
            return {
              ok: true,
              value: { launched: true, message: 'Complete native fixture login, then refresh.' },
            };
          }
          if (op === 'agent.refresh') {
            const m = models.find((m) => m.id === 'needs-setup')!;
            Object.assign(m, {
              inProject: true,
              enabled: true,
              auth: 'configured',
              readiness: 'CONFIGURED',
            });
            state.catalogue.models = models.filter((m) => m.inProject);
            state.catalogue.revision++;
            return { ok: true, value: state };
          }
          if (op === 'agent.models') {
            const filtered = models.filter(
              (m) =>
                (!input.providerId || m.providerId === input.providerId) &&
                m.id.includes(input.query) &&
                (input.filter === 'all' ||
                  (input.filter === 'project' && m.inProject) ||
                  (input.filter === 'favorites' && m.favorite) ||
                  (input.filter === 'recent' && m.recentAt)),
            );
            return {
              ok: true,
              value: {
                items: filtered.slice(input.offset, input.offset + 60),
                total: filtered.length,
                source: 'fixture',
                retrievedAt: 'test',
              },
            };
          }
          if (op === 'agent.configure') {
            Object.assign(state.selected, input);
            fixture.configs.push(input);
            state.revision++;
            return { ok: true, value: state };
          }
          if (op === 'agent.state') return { ok: true, value: state };
          return original(e, op, input);
        });
        fixtureSession();
        function fixtureSession() {
          (globalThis as any).seamless.bind = () => {
            state.selected = {
              id: '11111111-1111-4111-a111-111111111111',
              chatId,
              workspaceId: 'fixture',
              projectId: null,
              providerId: 'fixture',
              modelId: 'm000',
              agentId: 'plan',
              variantId: 'medium',
              state: 'idle',
              remoteId: 'fixture-session',
              directory: root,
              title: 'Fixture session',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              lastEventId: null,
              usage: {
                input: 999999,
                output: 999999,
                reasoning: 0,
                cacheRead: 0,
                cacheWrite: 0,
                cost: null,
              },
              error: '',
              contextUsage: {
                providerId: 'fixture',
                modelId: 'm000',
                messageId: 'response',
                at: Date.now(),
                input: 24000,
                output: 200,
                reasoning: 0,
                cacheRead: 0,
                cacheWrite: 0,
                used: 24200,
                source: 'last-response',
                stale: false,
                compaction: 'unknown',
              },
            };
            state.sessions = [state.selected];
            state.revision++;
          };
        }
      },
      { root, chatId },
    );
    await page.getByLabel('Draft message').fill('Draft remains untouched');
    const chip = page.getByRole('button', { name: 'Choose OpenCode model', exact: true });
    await chip.click();
    const pop = page.getByRole('dialog', { name: 'OpenCode selection', exact: true });
    await expect(pop.getByRole('button', { name: 'Connect OpenCode', exact: true })).toBeVisible();
    await page.screenshot({ path: `${evidence}/runtime.png` });
    await pop.getByRole('button', { name: 'Connect OpenCode', exact: true }).click();
    await expect(pop).toContainText('Fixture connection failure');
    await pop.getByRole('button', { name: 'Retry connection', exact: true }).click();
    await expect(pop.getByLabel('Search OpenCode models')).toBeVisible();
    const bounds = await pop.boundingBox(),
      buttonBounds = await chip.boundingBox();
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(buttonBounds!.y + 1);
    await expect(page.locator('.dialog-overlay')).toHaveCount(0);
    await pop.getByRole('button', { name: 'Choose provider', exact: true }).click();
    await page.screenshot({ path: `${evidence}/providers.png` });
    await pop.getByRole('button', { name: /Fixture provider/ }).click();
    const list = pop.getByRole('listbox', { name: 'Models', exact: true });
    await expect(list.getByRole('option').first()).toBeVisible();
    await list.evaluate((e) => {
      e.scrollTop = e.scrollHeight;
    });
    await expect(pop.getByRole('status').filter({ hasText: 'of 181' })).toContainText('120');
    expect(await list.getByRole('option').count()).toBeLessThanOrEqual(14);
    await pop.getByLabel('Search OpenCode models').fill('m000');
    await expect(list.getByRole('option')).toHaveCount(1);
    await page.screenshot({ path: `${evidence}/models.png` });
    await list.getByRole('option', { name: 'fixture/m000', exact: true }).click();
    await page.screenshot({ path: `${evidence}/agents.png` });
    await pop.getByRole('option', { name: 'Plan', exact: true }).click();
    await pop.getByRole('option', { name: 'custom-deep', exact: true }).click();
    await page.screenshot({ path: `${evidence}/effort.png` });
    await page.keyboard.press('Escape');
    await expect(chip).toContainText('Choose model');
    await expect(page.getByLabel('Draft message')).toHaveValue('Draft remains untouched');
    await chip.click();
    await expect(pop.getByLabel('Search OpenCode models')).toBeVisible();
    await pop.getByLabel('Search OpenCode models').fill('m000');
    await pop.getByRole('option', { name: 'fixture/m000', exact: true }).click();
    await pop.getByRole('option', { name: 'Plan', exact: true }).click();
    await pop.locator('[role=option][data-value="medium"]').click();
    await pop.getByRole('button', { name: 'Apply selection', exact: true }).click();
    await expect(chip).toContainText('Model m000');
    await page
      .locator('.conversation-agent')
      .getByLabel('OpenCode thinking effort', { exact: true })
      .click();
    await pop.locator('[role=option][data-value="none"]').click();
    await page.locator('.chat-header h1').click();
    await expect(
      page.locator('.conversation-agent').getByLabel('OpenCode thinking effort', { exact: true }),
    ).toHaveAttribute('data-value', 'medium');
    await app.evaluate(() => (globalThis as any).seamless.bind());
    await page
      .locator('.conversation-agent')
      .getByLabel('OpenCode prompt', { exact: true })
      .fill('');
    await page.getByRole('button', { name: 'Context usage', exact: true }).click();
    let context = page.getByRole('dialog', { name: 'Context usage', exact: true });
    await expect(context).toContainText('24.2k / 128k');
    await expect(context).not.toContainText('999999');
    await page.screenshot({ path: `${evidence}/context.png` });
    await page.keyboard.press('Escape');
    await app.evaluate(() => {
      const s = (globalThis as any).seamless.state;
      Object.assign(s.selected.contextUsage, { input: 2, output: 2, used: 4 });
      s.revision++;
    });
    await expect(page.getByRole('button', { name: 'Context usage', exact: true })).toContainText(
      '<1%',
    );

    await app.evaluate(() => {
      const s = (globalThis as any).seamless.state;
      s.selected.contextUsage.stale = true;
      s.selected.contextUsage.compaction = 'completed';
      s.revision++;
    });
    await page.getByRole('button', { name: 'Context usage', exact: true }).click();
    await expect(context).toContainText('stale');
    await expect(context).toContainText('completed');
    await page.keyboard.press('Escape');
    await page
      .locator('.conversation-agent')
      .getByLabel('OpenCode thinking effort', { exact: true })
      .click();
    await pop.locator('[role=option][data-value="custom-deep"]').click();
    await pop.getByRole('button', { name: 'Apply selection', exact: true }).click();
    await expect(
      page.locator('.conversation-agent').getByLabel('OpenCode thinking effort', { exact: true }),
    ).toHaveAttribute('data-value', 'custom-deep');
    await chip.click();
    await pop.getByLabel('Search OpenCode models').fill('plain');
    await pop.getByRole('option', { name: 'fixture/plain', exact: true }).click();
    await expect(pop).toContainText('unsupported');
    await pop.getByRole('button', { name: 'Effort', exact: true }).click();
    await expect(pop.getByRole('option')).toHaveCount(1);
    await pop.getByRole('button', { name: 'Apply selection', exact: true }).click();
    await page.getByRole('button', { name: 'Context usage', exact: true }).click();
    await expect(context).toContainText('Context unavailable');
    await page.keyboard.press('Escape');
    await chip.click();
    await pop.getByRole('button', { name: 'All models', exact: true }).click();
    await pop.getByLabel('Search OpenCode models').fill('needs-setup');
    await pop.getByRole('option', { name: 'setup/needs-setup', exact: true }).click();
    await page.screenshot({ path: `${evidence}/configure.png` });
    await pop.getByRole('button', { name: 'Configure & Select', exact: true }).click();
    await expect(pop).toContainText('Complete native fixture login');
    await pop.getByRole('button', { name: "I've completed setup", exact: true }).click();
    await pop.getByRole('button', { name: 'Apply selection', exact: true }).click();
    await expect(chip).toContainText('needs-setup');
    for (const zoom of [0.8, 1, 1.25, 1.5]) {
      await page.evaluate(async (zoom) => {
        await window.milo.invoke('preferences.update', { zoomFactor: zoom });
      }, zoom);
      await chip.click();
      await expect(pop).toBeInViewport({ ratio: 1 });
      await pop.getByRole('button', { name: 'Effort', exact: true }).click();
      await expect(
        pop.getByRole('button', { name: 'Apply selection', exact: true }),
      ).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(async () => {
      await window.milo.invoke('preferences.update', { zoomFactor: 1, motion: 'reduced' });
    });
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(900, 640),
    );
    await chip.click();
    await expect(pop).toBeInViewport({ ratio: 1 });
    expect(
      await pop.locator('.selection-stage').evaluate((e) => getComputedStyle(e).animationName),
    ).toBe('none');
    await page.keyboard.press('Escape');
    const facts = await app.evaluate(() => {
      const f = (globalThis as any).seamless;
      return {
        connectAttempts: f.connects,
        nativeAuthLaunches: f.auth,
        inferenceRequests: f.inference,
        configurations: f.configs,
      };
    });
    expect(facts.inferenceRequests).toBe(0);
    expect(facts.nativeAuthLaunches).toBe(1);
    await writeFile(
      `${evidence}/selection-verification.json`,
      JSON.stringify(
        {
          kind: 'synthetic UI metadata; real Electron rendering',
          virtualized: true,
          dismissalPreservesDraft: true,
          contextSource: 'last-response fixture; not session totals',
          popupZooms: [0.8, 1, 1.25, 1.5],
          reducedMotion: true,
          narrowWindow: [900, 640],
          ...facts,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
}
