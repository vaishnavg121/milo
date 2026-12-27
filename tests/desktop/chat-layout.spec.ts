import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { idleClock } from '../../src/shared/turnLifecycle';
import { closeMilo, launch } from './helpers';
import { openCodeCalls, stubOpenCode } from '../support/openCodeStub';
import { chatAction, openPage } from '../support/ui';

const out = 'evidence/local/0110/chat-layout';
const formula = 'The price satisfies\n\n$$\\frac{\\partial V}{\\partial t} + \\frac{1}{2}\\sigma^2 S^2 \\frac{\\partial^2 V}{\\partial S^2} + rS\\frac{\\partial V}{\\partial S} - rV = 0$$\n\n';
const command = (id: string, exitCode: number) => ({
  id, kind: 'command', name: `powershell.exe -Command step-${id}`, command: `powershell.exe -Command "a long command that does not fit on one line, number ${id}"`,
  exitCode, status: exitCode ? 'failed' : 'completed', target: '', detail: 'line of output\n'.repeat(12),
});

/** A conversation with a long, formula-heavy history, a PDF attached to the draft, and a stand-in Codex state. */
async function open() {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-chat-layout-'));
  const data = path.join(root, 'data');
  await mkdir(data, { recursive: true });
  await mkdir(out, { recursive: true });
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const chat = repo.createChat('Black-Scholes slides');
  const asked = repo.addRuntimeMessage(chat.id, 'user', 'Explain the slides.', { runtime: 'codex' });
  repo.db.prepare('UPDATE messages SET contextRefs=? WHERE id=?').run(JSON.stringify([{ id: 'a', name: 'Black Scholes slides.pdf', kind: 'pdf', size: 1124352 }]), asked.id);
  repo.addRuntimeMessage(chat.id, 'assistant', formula.repeat(30), { runtime: 'codex', toolEvents: ['1', '2', '3', '4', '5', '6'].map((id) => command(id, Number(id) < 4 ? 1 : 0)) });
  repo.saveSetting(`chat.runtime/${chat.id}`, 'codex');
  repo.saveSetting(`chat.activeRuntime/${chat.id}`, 'codex');
  repo.saveSetting(`chat.mode/${chat.id}`, 'work');
  repo.saveSetting('ui.route', { page: 'chat', id: chat.id });
  repo.close();
  const app = await launch(data);
  const page = await app.firstWindow();
  await app.evaluate(
    ({ ipcMain, BrowserWindow }, [chatId, clock]) => {
      BrowserWindow.getAllWindows()[0].setContentSize(1280, 800);
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      const g = globalThis as any;
      g.files = [];
      g.codex = {
        runtime: 'codex', chatId, detection: { installed: true, version: 'fixture', path: '', source: 'path' },
        account: { checked: true, checkedAt: '', signedIn: true, method: 'chatgpt', plan: 'plus', error: '', email: null },
        route: 'subscription', keyPresent: false, models: [{ id: 'm', name: 'A model with quite a long name', efforts: ['medium'], defaultEffort: 'medium', verified: true, images: true, isDefault: true }],
        model: 'm', effort: 'medium', mode: 'work', gate: { executionEnabled: true, reason: '', workEnabled: true, workReason: '' }, modelsStatus: 'ready', modelsError: '',
        favorites: [], recents: [], modelUnavailable: false, accountChecking: false, lastSignedIn: null, answeredModels: [], nativeId: 'n', phase: 'ready', turn: 'idle', clock,
        notice: { kind: 'none' }, text: '', activity: [], approvals: [], questions: [], usage: { inputTokens: 4000, outputTokens: 10, totalTokens: null, contextWindow: 100000 }, rateLimits: [], error: '', issue: null,
      };
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        if (op === 'cliRuntime.state') return { ok: true, value: g.codex };
        if (op === 'attachment.list') return { ok: true, value: g.files };
        return original(e, op, input);
      });
    },
    [chat.id, idleClock()] as const,
  );
  await page.reload();
  await expect(page.locator('.cli-runtime-panel')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.katex').first()).toBeVisible({ timeout: 20000 });
  return { app, page, close: async () => (await closeMilo(app), await rm(root, { recursive: true, force: true })) };
}
const attach = (app: ElectronApplication, page: Page, count: number) =>
  app
    .evaluate((_, n) => {
      (globalThis as any).files = Array.from({ length: n }, (_, i) => ({ id: `f${i}`, name: i ? `Another long file name ${i}.pdf` : 'Black Scholes slides.pdf', kind: 'pdf', size: 1124352 }));
    }, count)
    .then(() => page.evaluate(() => window.dispatchEvent(new Event('milo:attachments'))));
const codex = (app: ElectronApplication, patch: Record<string, unknown>) =>
  app.evaluate((_, p) => void Object.assign((globalThis as any).codex, p), patch);

test('attached files keep every control inside the message box, at any width', async () => {
  const { app, page, close } = await open();
  try {
    // A sent message: the file first, then the words about it.
    const sent = page.locator('.message').first();
    await sent.scrollIntoViewIfNeeded();
    const card = (await sent.locator('.message-attachments').boundingBox())!;
    expect(card.y + card.height).toBeLessThanOrEqual((await sent.locator('.markdown').boundingBox())!.y);
    await page.screenshot({ path: `${out}/sent-attachment.png` });
    for (const [width, files] of [[1280, 0], [1280, 1], [1280, 6], [720, 2]] as const) {
      await app.evaluate(({ BrowserWindow }, w) => BrowserWindow.getAllWindows()[0].setContentSize(w, 800), width);
      await attach(app, page, files);
      await expect(page.locator('.attachment-chip')).toHaveCount(files);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${out}/attachments-${width}-${files}.png` });
      const box = (await page.locator('.cli-runtime-panel .agent-configuration').boundingBox())!;
      for (const part of ['.model-chip', '.attachment-menu-container', '.cli-usage', '.composer-action', ...(files ? ['.attachment-chips'] : [])]) {
        const b = (await page.locator(`.cli-runtime-panel .agent-configuration ${part}`).first().boundingBox())!;
        expect(b.width, `${part} is visible at ${width}`).toBeGreaterThan(10);
        expect(b.x, `${part} left at ${width}`).toBeGreaterThanOrEqual(box.x);
        expect(b.x + b.width, `${part} right at ${width}`).toBeLessThanOrEqual(box.x + box.width);
        expect(b.y + b.height, `${part} bottom at ${width}`).toBeLessThanOrEqual(box.y + box.height);
      }
      if (files) {
        const cards = (await page.locator('.cli-runtime-panel .attachment-chips').boundingBox())!;
        const text = (await page.locator('.cli-runtime-panel .setup-draft textarea').boundingBox())!;
        expect(cards.y + cards.height, 'the files are above the text').toBeLessThanOrEqual(text.y);
      }
      // Focus shows on the whole box, not as a ring around the text that touches the buttons.
      const text = page.locator('.cli-runtime-panel .setup-draft textarea');
      await text.focus();
      await expect(text).toHaveCSS('outline-width', '0px');
      await expect(page.locator('.cli-runtime-panel .agent-configuration')).toHaveCSS('outline-width', '2px');
      const chip = (await page.locator('.cli-runtime-panel .model-chip').boundingBox())!;
      const send = (await page.locator('.cli-runtime-panel .composer-action').boundingBox())!;
      // Narrower than Milo's window can be made, Send may stand in a second row.
      if (width >= 900) expect(Math.abs(chip.y + chip.height / 2 - send.y - send.height / 2), 'the controls stay on one row').toBeLessThan(6);
    }
  } finally {
    await close();
  }
});

test('only the messages scroll, and Jump to latest reaches the end while text keeps arriving', async () => {
  const { app, page, close } = await open();
  try {
    const panel = page.locator('.cli-runtime-panel');
    const history = page.locator('.history-scroll');
    const gap = () => history.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);
    expect(await panel.evaluate((el) => (el.scrollTo(0, 5000), el.scrollTop))).toBe(0);
    expect(await panel.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${out}/history.png` });

    const jump = page.getByRole('button', { name: /Jump to latest/ });
    for (const up of [900, 100000]) {
      await history.hover();
      await page.mouse.wheel(0, -up);
      await expect(jump).toBeVisible();
      await codex(app, { turn: 'running', phase: 'running', text: 'Working on it.' });
      await jump.click();
      for (let i = 1; i <= 8; i++) {
        await codex(app, { text: 'Another line of the answer.\n\n'.repeat(i * 4) });
        await page.waitForTimeout(150);
      }
      await expect.poll(gap).toBeLessThan(4);
      await expect(jump).toHaveCount(0);
    }
    // Scrolling up still wins over new text.
    await history.hover();
    await page.mouse.wheel(0, -600);
    await expect(jump).toBeVisible();
    await codex(app, { text: 'Another line of the answer.\n\n'.repeat(60) });
    await page.waitForTimeout(800);
    expect(await gap()).toBeGreaterThan(300);
  } finally {
    await close();
  }
});

test('steps fold into one scrolling list, and a question is centred and says it is waiting', async () => {
  const { app, page, close } = await open();
  try {
    const steps = page.locator('.agent-steps');
    await expect(steps.locator('.agent-steps-count')).toHaveText('6 steps · 3 failed');
    await expect(steps.locator('.agent-steps-list')).toBeHidden();
    await steps.locator('> summary').scrollIntoViewIfNeeded();
    await steps.locator('> summary').click();
    await steps.locator('details.event-command summary').first().click();
    const list = await steps.locator('.agent-steps-list').evaluate((el) => ({ height: el.clientHeight, content: el.scrollHeight }));
    expect(list.height).toBeLessThanOrEqual(360);
    expect(list.content).toBeGreaterThan(list.height);
    await page.screenshot({ path: `${out}/steps-open.png` });

    const activity = [1, 2, 3].map((n) => ({ id: `s${n}`, kind: 'command', title: `step ${n}`, command: `npm run step-${n}`, exitCode: 0, status: 'completed', text: '' }));
    await codex(app, {
      turn: 'running', phase: 'running', text: '', activity,
      questions: [{ id: 'q', runtime: 'codex', nativeRequestId: 'x', receivedAt: '', items: [{ id: 'a', header: 'Database', question: 'Which database should the app use?', multiple: false, allowOther: true, secret: false, options: [{ label: 'SQLite', description: 'One file, no server.' }, { label: 'Postgres', description: 'A server.' }] }] }],
    });
    const card = page.getByRole('region', { name: 'Codex question' });
    await expect(card).toBeVisible();
    await expect(page.locator('.cli-live .agent-steps > summary')).toContainText('npm run step-3');
    await expect(page.locator('.cli-live')).not.toContainText('first output');
    await expect(page.locator('.composer-status')).toContainText('Codex is waiting for your answer');
    await page.getByRole('button', { name: /Jump to latest/ }).click();
    await expect(card).toBeInViewport({ ratio: 0.99 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/question.png` });
    const c = (await card.boundingBox())!;
    const box = (await page.locator('.cli-runtime-panel .agent-configuration').boundingBox())!;
    expect(Math.abs(c.x + c.width / 2 - box.x - box.width / 2)).toBeLessThan(12);
  } finally {
    await close();
  }
});

test('after a switch to OpenCode the history stays, without a welcome, and one button opens the conversation’s folder', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-switch-layout-'));
  const data = path.join(root, 'data');
  const [alpha, beta] = [path.join(root, 'alpha'), path.join(root, 'beta')];
  for (const folder of [data, alpha, beta, out]) await mkdir(folder, { recursive: true });
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const chat = repo.createChat('Add a parser');
  repo.addRuntimeMessage(chat.id, 'user', 'Add a parser.', { runtime: 'codex' });
  repo.addRuntimeMessage(chat.id, 'assistant', 'Added the parser.', { runtime: 'codex' });
  repo.addHandoffEvent(chat.id, 'Switched from Codex to OpenCode', { id: 'h1', status: 'pending' });
  repo.saveSetting(`handoff.history/${chat.id}`, [{ id: 'h1', to: 'opencode', status: 'pending' }]);
  repo.saveSetting(`chat.runtime/${chat.id}`, 'opencode');
  repo.saveSetting(`chat.activeRuntime/${chat.id}`, 'opencode');
  repo.saveSetting(`chat.mode/${chat.id}`, 'work');
  repo.saveSetting('ui.route', { page: 'chat', id: chat.id });
  repo.close();
  const app = await launch(data);
  const page = await app.firstWindow();
  try {
    // The conversation belongs to alpha; the tools have beta open.
    await stubOpenCode(app, alpha, { installed: true, phase: 'ready' });
    await page.evaluate(async (chatId) => {
      const r = await (window as any).milo.invoke('project.chooseFolder', { chatId });
      if (!r.ok) throw Error(r.error);
    }, chat.id);
    await app.evaluate(({ dialog }, folder) => void (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })), beta);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    await page.reload();
    const panel = page.locator('.conversation-agent[aria-label="OpenCode coding agent"]');
    await expect(panel).toContainText('Added the parser.', { timeout: 20000 });
    await expect(panel.locator('.handoff-event').first()).toContainText('Switched from Codex to OpenCode');
    await expect(panel).not.toContainText('What are we building?');
    // An agent's conversation never gets stuck as local notes.
    await chatAction(page, 'Write a note');
    await expect(page.getByPlaceholder(/local note/)).toBeVisible();
    await page.getByRole('button', { name: 'Use AI', exact: true }).click();
    await expect(panel).toBeVisible();
    const open = panel.locator('.composer-status').getByRole('button', { name: 'Open alpha', exact: true });
    await expect(open).toBeVisible();
    await expect(panel.getByRole('alert')).toHaveCount(0);
    await panel.getByLabel('Draft message').fill('Now test it.');
    await page.screenshot({ path: `${out}/opencode-other-folder.png` });
    await open.click();
    await expect(open).toHaveCount(0);
    const active = await page.evaluate(async () => (await (window as any).milo.invoke('workspace.state', undefined)).value);
    expect(active.recent.find((w: any) => w.id === active.activeId).path.toLowerCase()).toBe(alpha.toLowerCase());
    expect(await openCodeCalls(app)).toContain('connect');
    await expect(panel.getByLabel('Draft message')).toHaveValue('Now test it.');
    await page.screenshot({ path: `${out}/opencode-switched.png` });
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true });
  }
});

test('a side chat can be renamed', async () => {
  const { app, page, close } = await open();
  try {
    await page.getByRole('button', { name: 'Side chat', exact: true }).click();
    const side = page.getByLabel('Side Chat', { exact: true }).last();
    const actions = side.getByRole('button', { name: 'Side chat actions' });
    if (!(await actions.isVisible().catch(() => false))) await side.getByRole('button', { name: 'Ask Codex' }).click({ timeout: 5000 }).catch(() => {});
    await actions.click({ timeout: 15000 });
    await page.getByRole('menuitem', { name: 'Rename', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Rename side chat' });
    await dialog.getByLabel('Side chat name').fill('Check the maths');
    await dialog.getByRole('button', { name: 'Save name' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(side.getByLabel('Side conversations').locator('option:checked')).toHaveText('Check the maths');
  } finally {
    await close();
  }
});

test('the approval level is one choice in Settings, saved, and named under the message box', async () => {
  const f = await open();
  const { app, page } = f;
  try {
    const status = page.locator('.cli-runtime-panel .composer-status');
    await expect(status).toContainText('edits and commands ask for your approval');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('navigation', { name: /settings/i }).getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Approvals in Work mode');
    const levels = page.getByRole('radiogroup', { name: 'Approvals in Work mode' });
    await expect(levels.getByRole('radio', { name: /Ask every time/ })).toBeChecked();
    await expect(page.getByText('This is not a sandbox.')).toHaveCount(0);
    await levels.getByRole('radio', { name: /Only ask for serious things/ }).check();
    await expect(page.getByText('This is not a sandbox.')).toBeVisible();
    await levels.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/approval-levels.png` });
    await page.reload();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('navigation', { name: /settings/i }).getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Approvals in Work mode');
    await expect(levels.getByRole('radio', { name: /Only ask for serious things/ })).toBeChecked();
    await page.getByRole('button', { name: /Black-Scholes slides/ }).first().click();
    await codex(app, { turn: 'running', clock: { ...idleClock(), phase: 'running', startedAt: Date.now() }, approvals: [{ id: 'a', kind: 'command', title: 'Run: rm notes.txt', detail: 'In the project', paths: [], why: 'This deletes or discards files.', choices: ['accept', 'decline'] }] });
    await expect(page.getByRole('region', { name: 'Codex approval request' })).toContainText('This deletes or discards files.', { timeout: 10000 });
    await page.getByRole('button', { name: /Jump to latest/ }).click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/approval-card.png` });
    await codex(app, { turn: 'idle', clock: idleClock(), approvals: [] });
    await expect(status).toContainText('only serious actions ask for your approval', { timeout: 10000 });
  } finally {
    await f.close();
  }
});
