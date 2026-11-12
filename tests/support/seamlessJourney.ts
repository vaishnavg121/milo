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
      const r = await window.milo.invoke('chat.create', {draft:true});
      if (!r.ok) throw Error(r.error);
      return r.value.id;
    });
    await app.evaluate(
      ({ ipcMain, dialog }, { root, chatId }) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
        const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
        const provider = (id: string, auth: string) => ({
          id,
          name: id === 'fixture' ? 'NVIDIA' : 'Setup provider',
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
          name: id === 'm000' ? 'Nemotron 3.5 Lightning' : `Model ${id}`,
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
        models.push({
          ...model('catalog-only'),
          inProject: false,
          enabled: false,
          readiness: 'UNAVAILABLE',
          source: 'models.dev',
        });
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
                  (input.filter === 'ready' && m.inProject && m.enabled && m.auth === 'configured') ||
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
    const conversation = page.locator('.conversation-agent');
    const chip = conversation.getByRole('button', { name: 'Choose OpenCode model', exact: true });
    const pop = page.getByRole('dialog', { name: 'OpenCode selection', exact: true });
    const provider = () => pop.getByRole('button', { name: /NVIDIA/ });
    const option = (id: string) => pop.getByRole('option', { name: `fixture/${id}`, exact: true });
    async function model(id: string) {
      await chip.click();
      await pop.getByRole('button',{name:'Browse providers',exact:true}).click();
      await provider().click();
      await pop.getByLabel('Model list',{exact:true}).selectOption('all');
      await pop.getByLabel('Search OpenCode models').fill(id);
      await option(id).click({modifiers:['Shift']});
    }
    await expect(conversation.locator('.session-toolbar button')).toHaveCount(1);
    await expect(conversation.getByLabel('OpenCode agent', { exact: true })).toHaveCount(0);
    await expect(conversation.getByLabel('OpenCode thinking effort', { exact: true })).toHaveCount(
      0,
    );
    await chip.click();
    await expect(pop.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0);
    await page.screenshot({ path: `${evidence}/runtime.png` });
    await pop.getByRole('button', { name: 'Connect OpenCode', exact: true }).click();
    await expect(pop).toContainText('Fixture connection failure');
    await pop.getByRole('button', { name: 'Retry connection', exact: true }).click();
    await expect(pop.getByLabel('Search OpenCode models')).toBeVisible();
    await pop.getByRole('button',{name:'Browse providers',exact:true}).click();
    await expect(pop.locator('nav')).toHaveCount(0);
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await pop.getByLabel('Search providers').fill('nvidia');
    await expect(pop.getByRole('button', { name: /Setup provider/ })).toHaveCount(0);
    await expect(provider()).toBeVisible();
    await pop.getByLabel('Search providers').fill('');
    await page.screenshot({ path: `${evidence}/providers.png` });
    const geometry=[];
    for(const font of ['Arial','Segoe UI'])for(const zoom of [.8,1,1.25,1.5,2]){
      await page.evaluate(async({font,zoom})=>{document.documentElement.style.fontFamily=font;const r=await window.milo.invoke('preferences.update',{zoomFactor:zoom});if(!r.ok)throw Error(r.error);},{font,zoom});
      await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      await expect(pop).toBeInViewport({ratio:1});
      const metrics=await pop.evaluate(e=>{const input=e.querySelector<HTMLInputElement>('[aria-label="Search providers"]')!,body=e.querySelector<HTMLElement>('.selection-stage')!;const rows=[...e.querySelectorAll<HTMLElement>('.provider-options button')];return {input:input.clientWidth,body:body.clientWidth,rows:rows.map(row=>{const title=row.querySelector('.provider-title')!.getBoundingClientRect(),subtitle=row.querySelector('small')!.getBoundingClientRect();return {height:row.getBoundingClientRect().height,titleBottom:title.bottom,subtitleTop:subtitle.top};})};});
      expect(metrics.input).toBeGreaterThan(metrics.body-16);for(const row of metrics.rows){expect(row.height).toBeGreaterThanOrEqual(54);expect(row.subtitleTop).toBeGreaterThanOrEqual(row.titleBottom);}
      geometry.push({font,zoom,...metrics});
    }
    await page.evaluate(async()=>{document.documentElement.style.fontFamily='';await window.milo.invoke('preferences.update',{zoomFactor:1});});
    await expect(chip).not.toContainText('⌄');await expect(chip.locator('svg')).toHaveCount(0);
    await writeFile(`${evidence}/provider-geometry.json`,JSON.stringify(geometry,null,2));

    await provider().click();
    await pop.getByLabel('Model list',{exact:true}).selectOption('all');
    const list = pop.getByRole('listbox', { name: 'Models', exact: true });
    await expect(list.getByRole('option').first()).toBeVisible();
    await expect(list.getByRole('option', { name: /setup\// })).toHaveCount(0);
    await list.evaluate((e) => {
      e.scrollTop = e.scrollHeight;
    });
    await expect(pop.getByRole('status').filter({ hasText: 'of 182' })).toContainText('120');
    expect(await list.getByRole('option').count()).toBeLessThanOrEqual(120);
    // A configured provider's broader catalogue remains discoverable in the same flow.
    await pop.getByLabel('Search OpenCode models').fill('catalog-only');
    await option('catalog-only').click();
    await expect(
      pop.getByRole('button', { name: 'Connect provider', exact: true }),
    ).toBeVisible();
    await pop.getByRole('button', { name: 'Back', exact: true }).click();
    await pop.getByLabel('Search OpenCode models').fill('m000');
    await expect(option('m000')).toBeVisible();
    await page.screenshot({ path: `${evidence}/models.png` });
    await option('m000').click({modifiers:['Shift']});
    await expect(pop.getByRole('listbox', { name: 'OpenCode agent', exact: true })).toBeVisible();
    await expect(pop.getByLabel('Search OpenCode models')).toHaveCount(0);
    await page.screenshot({ path: `${evidence}/agents.png` });
    await pop.getByRole('option', { name: 'Build', exact: true }).click();
    await expect(
      pop.getByRole('listbox', { name: 'OpenCode thinking effort', exact: true }),
    ).toBeVisible();
    await expect(pop.getByRole('listbox', { name: 'OpenCode agent', exact: true })).toHaveCount(0);
    await page.screenshot({ path: `${evidence}/effort.png` });
    await pop.locator('[role=option][data-value="custom-deep"]').click();
    await expect(pop).toHaveCount(0);
    await expect(chip).toContainText('Nemotron 3.5 Lightning · Build · custom-deep');
    await conversation
      .locator('.agent-configuration')
      .screenshot({ path: `${evidence}/combined-chip.png` });
    await expect(page.getByLabel('Draft message')).toHaveValue('Draft remains untouched');
    await chip.click();
    await expect(pop.getByRole('button', { name: 'Use current model', exact: true })).toBeVisible();
    const loadedOptions = pop.locator('.selection-model-list [role=option]');
    await expect(loadedOptions.first()).toBeVisible();
    const lastLoaded = await loadedOptions.last().getAttribute('aria-label');
    await loadedOptions.first().focus(); await page.keyboard.press('End');
    await expect(pop.getByRole('option', { name: lastLoaded!, exact: true })).toBeFocused();
    await page.keyboard.press('Home'); await expect(loadedOptions.first()).toBeFocused();
    await page.keyboard.press('Escape');
    // Back keeps pending selections; Escape cancels the whole incomplete edit.
    await model('m001');
    await pop.getByRole('option', { name: 'Plan', exact: true }).click();
    await pop.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(pop.getByRole('option', { name: 'Plan', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await pop.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(option('m001')).toHaveAttribute('aria-selected', 'true');
    await pop.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(provider()).toBeVisible();
    await expect(pop.getByLabel('Search providers')).toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(chip).toHaveAttribute('data-model', 'm000');
    await expect(chip).toHaveAttribute('data-agent', 'build');
    await model('m001');
    await pop.getByRole('option', { name: 'Plan', exact: true }).click();
    await pop.getByRole('button', { name: 'Close OpenCode selection', exact: true }).click();
    await expect(chip).toHaveAttribute('data-model', 'm000');
    await model('m001');
    await page.getByLabel('Draft message').click();
    await expect(pop).toHaveCount(0);
    await expect(chip).toHaveAttribute('data-model', 'm000');
    await expect(page.getByLabel('Draft message')).toHaveValue('Draft remains untouched');
    await app.evaluate(() => (globalThis as any).seamless.bind());
    await conversation.getByLabel('OpenCode prompt', { exact: true }).fill('');
    await page.getByRole('button', { name: 'Context usage', exact: true }).click();
    const context = page.getByRole('dialog', { name: 'Context usage', exact: true });
    await expect(context).toContainText('24.2k / 128k');
    await expect(context).not.toContainText('999999');
    await page.screenshot({ path: `${evidence}/context.png` });
    const bounds = await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].getBounds());
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(900,640));
    const provenance=context.getByText('Historical totals, billing, subscription quota and rate limits are separate.');
    await provenance.scrollIntoViewIfNeeded();await expect(provenance).toBeInViewport({ratio:1});
    await app.evaluate(({BrowserWindow},bounds)=>BrowserWindow.getAllWindows()[0].setBounds(bounds),bounds);

    await page.keyboard.press('Escape');
    await app.evaluate(() => {
      const s = (globalThis as any).seamless.state;
      s.selected.contextUsage.stale = true;
      s.selected.contextUsage.compaction = 'completed';
      s.revision++;
    });
    await page.getByRole('button', { name: 'Context usage', exact: true }).click();
    await expect(context).toContainText('stale');
    await page.keyboard.press('Escape');
    await model('plain');
    await pop.getByRole('option', { name: 'Plan', exact: true }).click();
    await expect(pop.getByRole('option')).toHaveCount(1);
    await pop.getByRole('option', { name: 'Default', exact: true }).click();
    await expect(chip).toHaveAttribute('data-variant', '');
    await page.getByRole('button', { name: 'Context usage', exact: true }).click();
    await expect(context).toContainText('Context unavailable');
    await page.keyboard.press('Escape');
    await chip.click();
    await pop.getByRole('button',{name:'Browse providers',exact:true}).click();
    await pop.getByRole('button', { name: /Setup provider/ }).click();
    await pop.getByLabel('Model list',{exact:true}).selectOption('all');
    await pop.getByRole('option', { name: 'setup/needs-setup', exact: true }).click();
    await page.screenshot({ path: `${evidence}/configure.png` });
    await pop.getByRole('button', { name: 'Connect provider', exact: true }).click();
    await expect(pop).toContainText('Complete native fixture login');
    await pop.getByRole('button', { name: "I've completed setup", exact: true }).click();
    await expect(pop).toHaveCount(0);
    await expect(chip).toHaveAttribute('data-agent','plan');
    await expect(chip).toContainText('needs-setup');
    for (const zoom of [0.8, 1, 1.25, 1.5]) {
      await page.evaluate(async (zoom) => {
        await window.milo.invoke('preferences.update', { zoomFactor: zoom });
      }, zoom);
      await chip.click();
      await expect(pop).toBeInViewport({ ratio: 1 });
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
          singleCombinedChip: true,
          noWizardTabs: true,
          providerSearch: true,
          configuredProviderCatalogueDiscoverable: true,
          oneStepAtATime: true,
          automaticFinalCommit: true,
          backPreservesPending: true,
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
