import { openPage } from './ui';
import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
export async function connectionsJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  out: string,
) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo072-ui-')),
    data = path.join(root, 'data'),
    project = path.join(root, 'project');
  await mkdir(project);
  await mkdir(out, { recursive: true });
  await writeFile(path.join(project, 'calculator.py'), '# unchanged fixture\n');
  execFileSync('git', ['init', '-b', 'main', project], { windowsHide: true, stdio: 'ignore' });
  let app = await launch(data);
  const close = async () => {
    await app
      .evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
      })
      .catch(() => {});
    await app.close();
  };
  try {
    let page = await app.firstWindow();
    await expect(page.getByLabel('Draft message')).toBeVisible();
    await page
      .getByLabel('Draft message')
      .fill('Finish my calculator after reviewing current files.');
    await app.evaluate(({ dialog, ipcMain }, project) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [project] });
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
      const old = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      (globalThis as any).setupSessions = [];
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        if (op === 'antigravity.prompt' || op === 'agent.prompt')
          throw Error('Inference forbidden by UI journey');
        if (op === 'antigravity.inspect') return { ok: true, value: { error: '', options: [], authentication: 'acknowledged' } };
        const r = await old(e, op, input);
        if (op === 'tools.take' && r.ok && r.value?.terminal)
          (globalThis as any).setupSessions.push(r.value.terminal);
        return r;
      });
    }, project);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Account Management', exact: true }).click();
    await openPage(page, 'Connections');
    await page.getByRole('button', { name: 'Add Connection', exact: true }).click();
    await page.getByLabel('Connection name', { exact: true }).fill('Independent API');
    await page.getByRole('button', { name: 'Create connection', exact: true }).click();
    let dialog = page.getByRole('dialog', { name: 'Manage Independent API', exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Rename connection').fill('Calculator API');
    await dialog.getByRole('button', { name: 'Save name', exact: true }).click();
    dialog = page.getByRole('dialog', { name: 'Manage Calculator API', exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Use for new chats', exact: true }).click();
    await dialog.getByRole('button', { name: 'Close dialog', exact: true }).click();
    const profiles = await page.evaluate(async () => {
      const r = await window.milo.invoke('connections.list', undefined);
      if (!r.ok) throw Error(r.error);
      return r.value;
    });
    const selected = profiles.find((p) => p.name === 'Calculator API')!;
    expect(selected.keyPresent).toBe(false);
    expect(selected.isDefault).toBe(true);
    // Configuring a nondefault profile must keep its identity throughout onboarding.
    await page.evaluate(async () => {
      const r = await window.milo.invoke('connections.list', undefined);
      if (!r.ok) throw Error(r.error);
      const legacy = r.value.find((p) => p.id !== r.value.find((p) => p.isDefault)?.id)!;
      await window.milo.invoke('connections.update', { id: legacy.id, makeDefault: true });
    });
    await page.getByRole('button', { name: 'Manage Calculator API', exact: true }).click();
    await page.getByRole('button', { name: 'Configure this key', exact: true }).click();
    await expect(page.getByLabel('Setup connection')).toHaveValue(selected.id);
    await page.screenshot({ path: out + '/onboarding.png', caret: 'hide' });
    const dummy = 'MILO-073-SYNTHETIC-KEY-NOT-REAL';
    const key = page.getByLabel('Gemini API key', {exact:true});
    await expect(key).toHaveAttribute('type','password');
    await key.fill(dummy);
    await page.getByRole('button', { name: 'Save key and verify', exact: true }).click();
    await expect(page.getByRole('heading', {name:'Choose your model in the composer'})).toBeVisible();
    await expect(page.getByLabel('Gemini API key',{exact:true})).toHaveCount(0);
    await page.getByRole('button',{name:'Done',exact:true}).click();
    expect(await app.evaluate(() => (globalThis as any).setupSessions.length)).toBe(0);
    expect(
      (await readFile(path.join(data, 'credentials', selected.id + '.bin'))).includes(
        Buffer.from(dummy),
      ),
    ).toBe(false);
    const isolated = await page.evaluate(async () => {
      const r = await window.milo.invoke('connections.add', { name: 'Unconfigured isolated key' });
      if (!r.ok) throw Error(r.error);
      return r.value;
    });
    expect(isolated.keyPresent).toBe(false);
    await page.evaluate(
      async (id) => window.milo.invoke('connections.remove', { id }),
      isolated.id,
    );
    await page.keyboard.press('Control+Shift+H');
    await expect(page.getByLabel('Draft message')).toHaveValue(
      'Finish my calculator after reviewing current files.',
    );
    await app.evaluate(({ ipcMain }) => {
      const old = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        const r = await old(e, op, input);
        if (op === 'antigravity.state' && r.ok)
          r.value.issue = {
            kind: 'quota',
            title: 'Provider quota reached',
            message: 'Synthetic provider fixture: project quota exceeded.',
            status: 429,
            retryAfterSeconds: null,
            resetAt: null,
          };
        return r;
      });
    });
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    await page.getByRole('button', { name: 'Other providers' }).click();
    await page.getByRole('button', { name: 'Antigravity', exact: true }).click();
    await page.getByRole('button', { name: 'Set up Antigravity', exact: true }).click();
    let recovery = page.getByRole('dialog', { name: 'Provider quota reached', exact: true });
    await expect(recovery).toBeVisible();
    await expect(recovery).toContainText('Provider retry time unknown');
    await recovery
      .getByRole('button', { name: 'Inspect project and prepare handoff', exact: true })
      .click();
    await expect(recovery.getByLabel('Reviewed task handoff')).toContainText('calculator.py');
    await expect(
      recovery.getByRole('button', { name: 'Create continuation draft', exact: true }),
    ).toBeDisabled();
    await page.screenshot({ path: out + '/reviewed-continuation.png', caret: 'hide' });
    await writeFile(path.join(project, 'calculator.py'), '# changed after review\n');
    await recovery.getByRole('checkbox').check();
    await recovery.getByRole('button', { name: 'Create continuation draft', exact: true }).click();
    await expect(recovery.getByRole('alert')).toContainText('changed');
    await recovery.getByRole('button', { name: 'Recheck files', exact: true }).click();
    await expect(recovery.getByRole('checkbox')).not.toBeChecked();
    await recovery.getByRole('checkbox').check();
    await recovery.getByRole('button', { name: 'Create continuation draft', exact: true }).click();
    await expect(page.getByLabel('Draft message')).toHaveValue(/Context handoff/);
    expect(await readFile(path.join(project, 'calculator.py'), 'utf8')).toBe(
      '# changed after review\n',
    );
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Account Management', exact: true }).click();
    await openPage(page, 'Connections');
    await expect(
      page.getByRole('article', { name: 'Connection Calculator API', exact: true }),
    ).toContainText('Verification required');
    await page.locator('#connection-management').scrollIntoViewIfNeeded();
    await page.screenshot({ path: out + '/connections.png', caret: 'hide' });
    // A failed stored legacy key must not silently fall back to an inherited key.
    const damaged = Buffer.from('MILO-SYNTHETIC-DAMAGED-CIPHERTEXT');
    await writeFile(path.join(data, 'credentials', 'gemini-key.bin'), damaged);
    await close();
    app = await launch(data);
    page = await app.firstWindow();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Account Management', exact: true }).click();
    await openPage(page, 'Connections');
    await expect(
      page.getByRole('button', { name: 'Manage Calculator API', exact: true }),
    ).toBeVisible();
    const stored = await page.evaluate(async () =>
      window.milo.invoke('connections.list', undefined),
    );
    expect(stored.ok && stored.value.find((p) => p.id === selected.id)?.keyPresent).toBe(true);
    expect(
      stored.ok &&
        stored.value.find((p) => p.name === 'Existing Gemini API connection')?.keyPresent,
    ).toBe(false);
    const failed = await page.evaluate(async () =>
      window.milo.invoke('antigravity.credentials', undefined),
    );
    expect(failed.ok && failed.value.storageError).toBe(true);
    expect((await readFile(path.join(data, 'credentials', 'gemini-key.bin'))).equals(damaged)).toBe(
      true,
    );
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
    });
    await page.getByRole('button', { name: 'Manage Calculator API', exact: true }).click();
    await page.getByRole('button', { name: 'Remove connection', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Manage Calculator API', exact: true }),
    ).toHaveCount(0);
    await expect
      .poll(async () =>
        readFile(path.join(data, 'credentials', selected.id + '.bin')).then(
          () => false,
          () => true,
        ),
      )
      .toBe(true);
    await page.getByRole('button', {name:'Manage Existing Gemini API connection',exact:true}).click();
    await page.getByRole('button', {name:'Remove connection',exact:true}).click();
    await expect(page.getByRole('button',{name:'Manage Existing Gemini API connection',exact:true})).toHaveCount(0);
    await app.evaluate(({ipcMain}) => {
      const old = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke',(event,op,input) => {
        if (op === 'antigravity.detect') return {ok:true,value:{installed:true,compatible:true,version:'fixture',path:null,checks:[],error:''}};
        if (op === 'link.open') {
          (globalThis as any).legalLink = input.url;
          return {ok:true,value:true};
        }
        return old(event,op,input);
      });
    });
    await page.getByRole('button',{name:'Set up Antigravity',exact:true}).click();
    const setup = page.getByRole('dialog',{name:'Set up Antigravity',exact:true});
    await setup.getByRole('button',{name:'Check installation',exact:true}).click();
    await expect(setup.getByRole('button',{name:'Add Connection',exact:true})).toBeVisible();
    await expect(setup.getByLabel('Setup connection')).toHaveCount(0);
    await expect(setup.getByRole('button',{name:'Continue with Google',exact:true})).toHaveCount(0);
    await setup.getByRole('button',{name:'Close dialog',exact:true}).click();
    await page.getByRole('button',{name:'About & Legal',exact:true}).click();
    await openPage(page, 'Legal and provider information');
    await page.getByRole('button',{name:'Antigravity terms',exact:true}).click();
    expect(await app.evaluate(() => (globalThis as any).legalLink)).toBe('https://antigravity.google/terms');
    await page.screenshot({path:out+'/about.png',caret:'hide'});
    await writeFile(
      out + '/facts.json',
      JSON.stringify(
        {
          directPasswordEntry: true,
          nativeMetadataFixture: true,
          syntheticKeyOnly: true,
          encryptedProfileCredential: true,
          userBoundDpapi: true,
          corruptedStoredKeyPreservedWithoutFallback: true,
          profileRenameDefaultRemovalRestart: true,
          reviewedHandoff: true,
          syntheticQuotaRecoveryOnly: true,
          changedFileRejected: true,
          originalDraftPreserved: true,
          noFileEditsByHandoff: true,
          automaticProviderRequests: 0,
          emptyConnectionAddAction: true,
          unsupportedGoogleLoginAbsent: true,
          officialTermsLinkRouted: true,
        },
        null,
        2,
      ),
    );
  } finally {
    await close();
    await rm(root, { recursive: true, force: true });
  }
}
