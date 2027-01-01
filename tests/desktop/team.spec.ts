// Auto Mode through Milo's real main process, IPC, approvals, checks and database. Only the CLIs are
// stand-ins (tests/fixtures/fake-cli); nothing reaches a provider.
import { expect, test, _electron as electron, type ElectronApplication } from '@playwright/test';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment } from './helpers';
import { openCliModelPicker, pickAgent } from '../support/choices';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const shots = process.env.MILO_SHOTS;

/** A Milo of its own with stand-in agents that answer after `ms`, and a project with a page. */
async function setup(prefix: string) {
  const root = await mkdtemp(path.join(tmpdir(), prefix));
  const project = path.join(root, 'tip calculator');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Tips\n');
  const fakes = installFakeClis(root);
  const delay = (ms: number) => {
    writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: fakes.codexState().log || [], signedIn: true, autoDelay: ms }));
    writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: fakes.claudeState().log || [], loggedIn: true, autoDelay: ms }));
  };
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
  }, project);
  return { root, project, delay, app, page, fakes };
}

test('several agents at once in a conversation: called with @ in the message box, side by side, and their work added with one click', async () => {
  test.setTimeout(110_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-team-'));
  const project = path.join(root, 'term planner');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Term\n');
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true, autoDelay: 5000 }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: [], loggedIn: true, autoDelay: 5000 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  try {
    const page = await app.firstWindow();
    const shot = async (name: string) => {
      if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) });
    };
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.evaluate(async () => {
      const r = await (window as any).milo.invoke('workspace.open', {});
      if (!r.ok) throw Error(r.error);
    });
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    // OpenCode's free models can take a minute to answer: nobody waits for them. A second Codex account is there too.
    await app.evaluate(({ ipcMain }) => {
      const g = globalThis as any;
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        if (op === 'team.agents') (g.askedFor ||= []).push(...input.runtimes);
        if (op !== 'team.agents' || !input.runtimes?.includes('opencode')) return original(e, op, input);
        await new Promise((r) => (g.answerOpenCode = r));
        const free = { runtime: 'opencode', route: 'subscription', name: 'OpenCode', account: '', ready: true, reason: '', models: [{ id: 'nvidia/free', name: 'Free Model', efforts: [], cost: 0 }], usual: 'nvidia/free' };
        return { ok: true, value: [{ ...free, account: 'Main account' }, { ...free, route: 'account-two', account: 'Second account' }] };
      });
    });
    const box = page.locator('.agent-configuration textarea, .agent-composer textarea').first();
    await box.click();
    await page.keyboard.type('@');
    const list = page.getByRole('listbox', { name: 'Agents' });
    // The three agents, and Milo, who says where things are.
    await expect(list.getByRole('option')).toHaveCount(4);
    await expect(list.getByRole('option', { name: /^Codex .+/ })).not.toContainText('Looking for', { timeout: 20_000 });
    await shot('mention-list');
    // The arrow keys go through the list while the cursor stays in the message box.
    await page.keyboard.press('ArrowDown');
    await expect(list.getByRole('option', { name: /^Claude Code/ })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Escape');
    await expect(list).toHaveCount(0);
    await expect(box).toHaveValue('@');
    await page.keyboard.type('co');
    await expect(list).toHaveCount(0);
    await box.fill('');
    await page.keyboard.type('@co');
    await expect(list.getByRole('option')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(box).toHaveValue('@Codex ');
    // The model, its thinking, then the task.
    const chooser = page.getByRole('dialog', { name: 'Model of Codex' });
    const models = chooser.getByRole('listbox', { name: 'Model' });
    await expect(models.getByRole('option', { selected: true })).toBeFocused();
    const wanted = models.getByRole('option').last();
    const model = (await wanted.locator('span').textContent())!;
    await wanted.click();
    await expect(wanted).toHaveAttribute('aria-selected', 'true');
    const levels = chooser.getByRole('listbox', { name: 'Thinking level' }).getByRole('option');
    const level = (await levels.last().textContent())!;
    await levels.last().click();
    await shot('mention-chooser');
    await chooser.getByRole('button', { name: 'Write its task' }).click();
    await expect(chooser).toHaveCount(0);
    await expect(box).toBeFocused();
    const chips = page.getByRole('group', { name: 'Agents called' });
    await expect(chips.getByRole('button', { name: /^Codex:/ })).toContainText(`${model} · ${level}`);
    await expect(page.locator('.mention-bar')).toContainText('Now write what Codex should do.');
    // Nothing to do yet: Enter sends nothing, also not to the main agent.
    await page.keyboard.press('Enter');
    await expect(box).toHaveValue('@Codex ');
    // Whoever writes the name by hand gets the same choice, and may simply go on writing.
    await page.keyboard.type('TEAMPART week. @claude TEAMPART marks.');
    await expect(box).toHaveValue('@Codex TEAMPART week. @claude TEAMPART marks.');
    await expect(page.locator('.mention-chooser')).toHaveCount(0);
    await expect(chips.locator('.mention-chip')).toHaveCount(2);
    await expect(page.locator('.mention-bar')).toContainText('Each works in its own copy of the project.');
    // One more, with an account of its own; then it is left out again. Only now OpenCode is asked.
    expect(await app.evaluate(() => (globalThis as any).askedFor.includes('opencode'))).toBe(false);
    await page.keyboard.type(' @op');
    await page.keyboard.press('Tab');
    const free = page.getByRole('dialog', { name: 'Model of Free models' });
    await expect(free.getByRole('status')).toContainText('Looking for the free models');
    await app.evaluate(() => (globalThis as any).answerOpenCode());
    await free.getByRole('button', { name: 'Second account' }).click();
    await expect(chips.getByRole('button', { name: /^Free models:/ })).toContainText('Second account · Free Model');
    await shot('mention-accounts');
    await page.keyboard.press('Escape');
    await chips.getByRole('button', { name: 'Leave Free models out' }).click();
    await expect(box).toHaveValue('@Codex TEAMPART week. @claude TEAMPART marks. ');
    await shot('mention-ready');
    // The choice outlives a look at another page.
    await page.reload();
    await expect(chips.getByRole('button', { name: /^Codex:/ })).toContainText(`${model} · ${level}`, { timeout: 20_000 });
    await box.focus();
    await page.keyboard.press('Enter');
    // Side by side, each with its own output.
    const panes = page.getByRole('region', { name: 'Agents side by side' });
    await expect(panes.getByRole('article', { name: /^Working/ })).toHaveCount(2, { timeout: 15_000 });
    await expect(panes.getByRole('article', { name: new RegExp(`${model} \\(${level}\\)`, 'i') })).toBeVisible();
    await expect(box).toHaveValue('');
    const [a, b] = await panes.getByRole('article').evaluateAll((all) => all.map((x) => x.getBoundingClientRect().toJSON()));
    expect(a.top).toBe(b.top);
    expect(a.right).toBeLessThan(b.left);
    await page.waitForTimeout(1500);
    await shot('team-split-working');
    const done = panes.getByRole('article', { name: /^Finished/ });
    await expect(done).toHaveCount(2, { timeout: 30_000 });
    await expect(panes.getByText('I wrote week.js and its test.')).toBeVisible();
    await expect(panes.getByText('I wrote marks.js and its test.')).toBeVisible();
    await shot('team-split-done');
    for (const [width, height] of [[1500, 950], [900, 640], [560, 700]]) {
      await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setBounds({ width: w, height: h }), [width, height]);
      await page.waitForTimeout(300);
      if (width < 1500) await shot(`team-split-${width}`);
      const out = await page.evaluate(() => {
        const area = document.querySelector('.team-split')!;
        const at = area.getBoundingClientRect();
        const form = document.querySelector('.agent-configuration')!.getBoundingClientRect();
        return { wide: area.scrollWidth - area.clientWidth, under: Math.round(at.bottom - form.top), room: at.height, below: Math.round(form.bottom - innerHeight), panes: [...area.querySelectorAll('.team-pane')].map((p) => p.scrollWidth - p.clientWidth) };
      });
      expect(out.wide, `${width}`).toBeLessThanOrEqual(0);
      expect(out.under, `${width}`).toBeLessThanOrEqual(1);
      expect(out.below, `${width}`).toBeLessThanOrEqual(0);
      expect(out.room, `${width}`).toBeGreaterThan(120);
      expect(Math.max(...out.panes), `${width}`).toBeLessThanOrEqual(0);
    }
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
    // One of them gets a next task right in its pane.
    await done.filter({ hasText: 'week.js' }).getByRole('textbox').fill('TEAMPART week.');
    await page.keyboard.press('Enter');
    await expect(panes.getByRole('article', { name: /^Working/ })).toHaveCount(1);
    await expect(done).toHaveCount(2, { timeout: 30_000 });
    // The same answers stand in the conversation, where the work can be added too.
    await page.getByRole('group', { name: 'What you see' }).getByRole('button', { name: 'Conversation' }).click();
    await expect(panes).toHaveCount(0);
    expect(existsSync(path.join(project, 'week.js'))).toBe(false);
    const history = page.locator('.history-frame');
    await expect(history.getByText('I wrote week.js and its test.').first()).toBeVisible();
    await expect(history.getByText('I wrote marks.js and its test.')).toBeVisible();
    // Everything stands in this conversation, so no news of it comes up beside it. News is read every 1.5 seconds.
    await page.waitForTimeout(2000);
    await expect(page.locator('.auto-popup')).toHaveCount(0);
    const told = await page.evaluate(async () => (await (window as any).milo.invoke('auto.news', { after: '2020-01-01T00:00:00.000Z' })).value.map((n: any) => n.items[0].text));
    expect(told).toEqual(Array(3).fill('2 changed files to look at'));
    await shot('team-done');
    const board = page.getByRole('region', { name: 'Agents at work' });
    const cards = board.getByRole('article', { name: /^Finished/ });
    await cards.first().getByRole('button', { name: 'Changes' }).click();
    await expect(page.locator('.team-diff')).toContainText('+exports.');
    await shot('team-diff');
    await page.keyboard.press('Escape');
    await cards.first().getByRole('button', { name: 'Add to project' }).click();
    await expect(cards).toHaveCount(1);
    await page.getByRole('button', { name: 'Side by side' }).click();
    await panes.getByRole('button', { name: 'Add to project' }).click();
    await expect(panes.getByText('2 files changed, in the project')).toHaveCount(2);
    expect(readFileSync(path.join(project, 'week.js'), 'utf8') + readFileSync(path.join(project, 'marks.js'), 'utf8')).toContain('exports.week');
    // Their conversations stay out of the sidebar.
    await expect(page.getByText('Codex · TEAMPART')).toHaveCount(0);
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

/** Three agents called together: one is done, two are at work. */
const threeAtWork = (app: ElectronApplication) =>
  app.evaluate(({ ipcMain }) => {
    const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
    const at = (s: number) => new Date(Date.now() - s * 1000).toISOString();
    const one = (id: string, runtime: string, who: string, task: string, more: object) => ({ id, runtime, who, cost: 2, task, mode: 'work', round: 'r', status: 'working', startedAt: at(74), endedAt: null, text: '', problem: '', refused: [], files: [], removed: [], addedAt: null, conflicts: [], ...more });
    const g = globalThis as any;
    g.team = {
      helpers: [
        one('a', 'codex', 'Codex GPT-6.1 Terra (high)', 'Make the header stay in place while the page scrolls', { status: 'done', endedAt: at(12), files: ['src/header.css', 'src/Header.tsx'], text: 'The header now stays at the top.\n\n- `header.css`: sticky position with a soft shadow\n- `Header.tsx`: the menu closes when you scroll\n\nI checked it at three widths, and all tests pass.' }),
        one('b', 'claude-code', 'Claude Code Sonnet 5.6', 'Write tests for the marks page', {}),
        one('c', 'opencode', 'OpenCode Nemotron 3 Ultra', 'Read the project and list what is missing for a phone', {}),
      ],
      live: [
        { id: 'b', doing: 'npm test', text: '', before: ['Edit tests/marks.test.ts', 'Read src/marks.ts'], contextPercent: 21 },
        { id: 'c', doing: 'Writing its answer', text: `${'The table on the marks page is wider than a phone, so its last column is cut off. '.repeat(3)}\n\n\`\`\`css\n.marks-table-with-a-long-name { grid-template-columns: repeat(12, minmax(120px, 1fr)); }\n\`\`\`\n\n${'One more paragraph about the navigation. '.repeat(40)}`, before: [], contextPercent: 34 },
      ],
    };
    ipcMain.removeHandler('milo:invoke');
    ipcMain.handle('milo:invoke', async (e, op, input) => (op === 'team.view' ? { ok: true, value: g.team } : original(e, op, input)));
  });

test('three and four agents side by side: long answers stay in their panes, and a message without a name brings the conversation back', async () => {
  test.setTimeout(90_000);
  const { root, app, page } = await setup('milo-panes-');
  const shot = async (name: string) => {
    if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) });
  };
  try {
    await page.evaluate(async () => void (await (window as any).milo.invoke('workspace.open', {})));
    await pickAgent(await openCliModelPicker(page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).first()), 'Codex');
    await threeAtWork(app);
    const panes = page.getByRole('region', { name: 'Agents side by side' });
    const all = panes.getByRole('article');
    await expect(all).toHaveCount(3, { timeout: 15_000 });
    const inside = () => panes.evaluate((area) => ({
      wide: area.scrollWidth - area.clientWidth,
      panes: [...area.querySelectorAll('.team-pane')].map((p) => p.scrollWidth - p.clientWidth + Math.max(0, p.scrollHeight - p.clientHeight)),
      rows: new Set([...area.querySelectorAll('.team-pane')].map((p) => Math.round(p.getBoundingClientRect().top))).size,
    }));
    await expect.poll(inside).toEqual({ wide: 0, panes: [0, 0, 0], rows: 1 });
    // What is being written is followed to its end.
    await expect.poll(() => panes.getByRole('log').last().evaluate((e) => e.scrollHeight > e.clientHeight && e.scrollHeight - e.clientHeight - e.scrollTop < 4)).toBe(true);
    // Answers are shown with their lists and code, not as raw text.
    await expect(page.locator('.team-pane-body li code').first()).toBeVisible();
    await shot('team-three');
    await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
    await shot('team-three-light');
    await app.evaluate(() => {
      const { team } = globalThis as any;
      team.helpers.push({ ...team.helpers[1], id: 'd', who: 'Codex GPT-6.2-Sol (low)', runtime: 'codex', status: 'failed', endedAt: new Date().toISOString(), problem: 'The plan’s limit is reached.' });
    });
    await expect(all).toHaveCount(4, { timeout: 15_000 });
    await expect.poll(inside).toEqual({ wide: 0, panes: [0, 0, 0, 0], rows: 2 });
    await expect.poll(() => panes.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
    expect(await panes.getByRole('log').first().evaluate((e) => e.scrollTop), 'a finished answer is read from its beginning').toBe(0);
    await shot('team-four');
    // A message without a name is for the main agent.
    const box = page.locator('.agent-configuration textarea').first();
    await box.fill('Thank you');
    await page.keyboard.press('Enter');
    await expect(panes).toHaveCount(0);
    await expect(page.locator('.history-frame')).toBeVisible();
    await page.getByRole('button', { name: 'Side by side' }).click();
    await expect(all).toHaveCount(4);
    // The button in the header writes the "@".
    await page.getByRole('button', { name: 'Call an agent' }).click();
    await expect(page.getByRole('listbox', { name: 'Agents' })).toBeVisible();
    await expect(box).toHaveValue('@');
    await expect(box).toBeFocused();
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

test('the agents on their desk: one fills it, they swap places, share the room, stand aside, and stay so', async () => {
  test.setTimeout(90_000);
  const { root, app, page } = await setup('milo-desk-');
  const shot = async (name: string) => {
    await page.waitForTimeout(shots ? 600 : 0);
    if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) });
  };
  try {
    await page.evaluate(async () => void (await (window as any).milo.invoke('workspace.open', {})));
    await threeAtWork(app);
    const panes = page.getByRole('region', { name: 'Agents side by side' });
    const all = panes.getByRole('article');
    const pane = (who: string) => panes.getByRole('article', { name: new RegExp(who) });
    const names = () => all.evaluateAll((e) => e.map((x) => x.querySelector('strong')!.textContent!.split(' ')[0]));
    const box = async (who: string) => (await pane(who).boundingBox())!;
    const settled = () => page.waitForFunction(() => !document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity));
    await expect(all).toHaveCount(3, { timeout: 15_000 });
    await expect.poll(names).toEqual(['Codex', 'Claude', 'Nemotron']);

    // Dragged by its top onto another one, the two swap. Escape on the way leaves all as it was.
    const drag = async (who: string, onto: string, drop = true) => {
      await settled();
      const [a, b] = [await box(who), await box(onto)];
      await page.mouse.move(a.x + 120, a.y + 30);
      await page.mouse.down();
      await page.mouse.move(b.x + 100, b.y + 90, { steps: 8 });
      await expect(pane(onto)).toHaveClass(/is-target/);
      if (drop) await shot('desk-drag');
      else await page.keyboard.press('Escape');
      await page.mouse.up();
    };
    await drag('Codex', 'OpenCode', false);
    await expect(panes.locator('.is-dragged, .is-target')).toHaveCount(0);
    expect(await names()).toEqual(['Codex', 'Claude', 'Nemotron']);
    await drag('Codex', 'OpenCode');
    await expect.poll(names).toEqual(['Nemotron', 'Claude', 'Codex']);
    // The same from the menu, for the keyboard.
    await pane('Claude').getByRole('button', { name: /^More for/ }).click();
    await shot('desk-menu');
    await page.getByRole('menuitem', { name: /^Swap with OpenCode/ }).click();
    await expect.poll(names).toEqual(['Claude', 'Nemotron', 'Codex']);

    // The divider moves with the pointer and with the arrow keys, and stops before a pane gets too small.
    await settled();
    const first = await box('Claude');
    const divider = panes.getByRole('separator', { name: 'Share the width' }).first();
    const line = (await divider.boundingBox())!;
    await page.mouse.move(line.x + 7, line.y + 200);
    await page.mouse.down();
    await page.mouse.move(line.x + 47, line.y + 200, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => Math.abs((await box('Claude')).width - first.width - 40)).toBeLessThan(3);
    await page.mouse.move(line.x + 47, line.y + 200);
    await page.mouse.down();
    await page.mouse.move(5, line.y + 200, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => Math.round((await box('Claude')).width)).toBe(270);
    await divider.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => Math.round((await box('Claude')).width)).toBeGreaterThan(275);

    // One large, the others beside it.
    const shapes = page.getByRole('group', { name: 'Arrange the agents' });
    await shapes.getByRole('button', { name: /^One large/ }).click();
    await settled();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1500, 800));
    await settled();
    const [large, second, third] = [await box('Claude'), await box('OpenCode'), await box('Codex')];
    expect(large.width).toBeGreaterThan(second.width);
    expect(second.x).toBe(third.x);
    expect(third.y).toBeGreaterThan(second.y + second.height);
    // Also the low ones hold all that belongs to them.
    await expect.poll(() => all.evaluateAll((e) => e.map((p) => Math.max(0, p.querySelector('form')!.getBoundingClientRect().bottom - p.getBoundingClientRect().bottom + 13)))).toEqual([0, 0, 0]);
    expect(await pane('Codex').getByRole('log').evaluate((e) => e.clientHeight)).toBeGreaterThan(50);
    await shot('desk-main');
    await shapes.getByRole('button', { name: 'In a grid' }).click();
    await settled();
    expect((await box('Codex')).width).toBeGreaterThan((await box('Claude')).width);

    // One fills the desk; the others are tabs. What was being written to it is still there.
    await pane('Codex').getByLabel(/^Tell/).fill('Also on a phone');
    await pane('Codex').getByRole('button', { name: /^Zoom in/ }).click();
    await expect(all).toHaveCount(1);
    await expect(pane('Codex').getByLabel(/^Tell/)).toHaveValue('Also on a phone');
    const tabs = page.getByRole('group', { name: 'Agents', exact: true });
    await expect(tabs.getByRole('button', { name: /^Codex/ })).toHaveAttribute('aria-pressed', 'true');
    await shot('desk-zoom');
    await tabs.getByRole('button', { name: /^Nemotron/ }).click();
    await expect(pane('OpenCode')).toBeVisible();
    await expect.poll(() => pane('OpenCode').getByRole('log').evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop < 4), 'the newest is in view').toBe(true);
    // It is so after a look elsewhere.
    await page.reload();
    await expect(pane('OpenCode')).toBeVisible({ timeout: 20_000 });
    await expect(all).toHaveCount(1);
    await pane('OpenCode').getByRole('log').focus();
    await page.keyboard.press('Escape');
    await expect(all).toHaveCount(3);
    await settled();
    await pane('OpenCode').locator('header strong').dblclick();
    await expect(all).toHaveCount(1);
    await tabs.getByRole('button', { name: 'Show all' }).click();

    // Put aside and brought back.
    await pane('Codex').getByRole('button', { name: /^More for/ }).click();
    await page.getByRole('menuitem', { name: 'Put aside' }).click();
    await expect.poll(names).toEqual(['Claude', 'Nemotron']);
    const away = page.getByRole('group', { name: 'Put aside' });
    await expect(away.getByRole('button', { name: /^Codex.*Finished$/ })).toBeVisible();
    await shot('desk-aside');
    await away.getByRole('button', { name: /^Codex/ }).click();
    await expect(away).toHaveCount(0);
    await expect.poll(names).toEqual(['Claude', 'Nemotron', 'Codex']);
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

test('agents called one after another can stand side by side too, the choice stays, and work without a project gets a folder of its own', async () => {
  test.setTimeout(150_000);
  const { root, app, page, delay } = await setup('milo-cards-');
  try {
    delay(300);
    const box = page.locator('.agent-configuration textarea, .agent-composer textarea').first();
    const send = async (text: string) => {
      await box.fill(text);
      await page.locator('.mention-bar').getByRole('button', { name: /^Start / }).click();
    };
    const view = page.getByRole('group', { name: 'What you see' });
    const panes = page.getByRole('region', { name: 'Agents side by side' });
    await send('@Codex What is a closure?');
    await expect(page.locator('.history-frame').getByText(/Done with the request|stub/i).first()).toBeVisible({ timeout: 30_000 });
    // One agent has nobody to stand beside.
    await expect(view).toHaveCount(0);
    await send('@Claude What is a closure?');
    await expect(view).toBeVisible({ timeout: 30_000 });
    // The conversation stays as it is until the user wants the cards.
    await expect(view.getByRole('button', { name: 'Conversation' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Both agents are done')).toBeVisible({ timeout: 30_000 });
    await view.getByRole('button', { name: 'Side by side' }).click();
    await expect(panes.getByRole('article')).toHaveCount(2);
    if (shots) await page.screenshot({ path: path.join(shots, 'cards-one-by-one.png') });
    // Another page and back: it stays that way, and so it does when one of them gets the next question.
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.getByRole('button', { name: 'Milo home', exact: true }).click();
    await expect(panes.getByRole('article')).toHaveCount(2);
    await send('@Codex And in one sentence?');
    await expect(panes.getByRole('article', { name: /Codex/ }).locator('.team-pane-task')).toHaveText('And in one sentence?', { timeout: 20_000 });
    await expect(panes.getByRole('article')).toHaveCount(2);
    await view.getByRole('button', { name: 'Conversation' }).click();
    await expect(panes).toHaveCount(0);

    // Work without a project: a folder with the name of the task, and nobody is stopped.
    const own = path.join(root, 'data', 'Documents', 'Milo Projects');
    expect(existsSync(own)).toBe(false);
    await page.getByRole('button', { name: 'New chat', exact: false }).first().click();
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await send('@Codex TEAMPART week.');
    await expect.poll(() => (existsSync(own) ? readdirSync(own) : []), { timeout: 20_000 }).toEqual(['TEAMPART week']);
    await expect(page.locator('.chat-view').getByRole('button', { name: /^Project: TEAMPART week/ })).toBeVisible();
    await page.getByRole('button', { name: 'Add to project' }).click({ timeout: 30_000 });
    await expect.poll(() => existsSync(path.join(own, 'TEAMPART week', 'week.js'))).toBe(true);
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
