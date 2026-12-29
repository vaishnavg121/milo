// The project's memory through Milo's real main process, IPC and database. Only the CLIs are stand-ins.
import { expect, test, _electron as electron } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openPage } from '../support/ui';
import { pickAgent } from '../support/choices';

const shots = process.env.MILO_SHOTS;

test('what one agent learns reaches the next one, also in a copy of the project, and a rule waits for a yes', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-memory-'));
  const data = path.join(root, 'data');
  const project = path.join(root, 'term planner');
  await mkdir(project, { recursive: true });
  await mkdir(data, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Term\n');
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const chat = (title: string, runtime: string, mode: string, inProject = true) => {
    const { id } = repo.createChat(title);
    repo.addRuntimeMessage(id, 'user', `About ${title}`, { runtime: runtime as 'codex' });
    repo.saveSetting(`chat.runtime/${id}`, runtime);
    repo.saveSetting(`chat.activeRuntime/${id}`, runtime);
    repo.saveSetting(`chat.mode/${id}`, mode);
    if (inProject) repo.saveSetting(`chat.project/${id}`, { kind: 'folder', path: project });
    return id;
  };
  const first = chat('Pick a database', 'codex', 'chat');
  const second = chat('Add marks', 'claude-code', 'work');
  const plain = chat('No project here', 'codex', 'chat', false);
  // Left unfinished yesterday.
  const shop = chat('Unfinished shop', 'codex', 'work');
  repo.addRuntimeMessage(shop, 'assistant', 'Which look?', { runtime: 'codex' });
  repo.db.prepare('UPDATE messages SET content=? WHERE chatId=?  AND role=?').run('Build a shop with an invoice page.', shop, 'user');
  repo.addRuntimeMessage(shop, 'user', 'No, prices are without tax. I don’t want a sidebar.', { runtime: 'codex' });
  repo.addRuntimeMessage(shop, 'assistant', 'The list works.', { runtime: 'codex', toolEvents: [{ id: 'p', name: 'Plan', status: 'completed', target: '', detail: '', kind: 'plan', steps: [{ text: 'List the orders', status: 'completed' }, { text: 'Print the invoice', status: 'pending' }] }] as never });
  repo.db.prepare('UPDATE messages SET createdAt=? WHERE chatId=?').run(new Date(Date.now() - 86_400_000).toISOString(), shop);
  repo.close();
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(data), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
    const call = (op: string, input: unknown) => page.evaluate(async ([o, i]) => {
      const r = await (window as any).milo.invoke(o, i);
      if (!r.ok) throw Error(r.error);
      return r.value;
    }, [op, input] as const);
    const received = (dir: string) => readFileSync(path.join(dir, 'last-input.txt'), 'utf8');
    const open = (title: string) => page.locator('.sidebar').getByText(title).first().click();

    await open('Pick a database');
    await call('cliRuntime.send', { runtime: 'codex', chatId: first, text: 'LEARN: which database?' });
    const cards = page.getByRole('region', { name: 'Memory' });
    // It works in the background: one quiet line, and everything else after a click.
    await expect(cards).toContainText('1 suggestion for Milo to remember · 4 things noted', { timeout: 15_000 });
    await expect(cards).not.toContainText('Database: SQLite');
    expect((await cards.boundingBox())!.height).toBeLessThan(40);
    await cards.getByRole('button', { name: /4 things noted/ }).click();
    await expect(cards).toContainText('Saved to this project’s memory');
    await expect(cards).toContainText('Database: SQLite');
    await expect(cards).toContainText('For every project: Port 3000 is taken on this computer');
    expect(received(fakes.codexDir)).toContain('milo-memory');
    // The report is no part of the answer.
    await expect(page.locator('.message').filter({ hasText: 'Noted.' }).first()).toBeVisible();
    await expect(page.locator('.message').filter({ hasText: 'milo-memory' })).toHaveCount(0);
    await expect(cards).toContainText('Should every agent in term planner follow this?');
    if (shots) await page.screenshot({ path: path.join(shots, 'memory-card.png') });
    await cards.getByRole('button', { name: 'Remember it' }).click();
    await expect(cards).not.toContainText('Keep every date as ISO text');

    // Another conversation, another agent.
    await call('cliRuntime.send', { runtime: 'claude-code', chatId: second, text: 'Go on with the marks' });
    await expect.poll(() => { try { return received(fakes.claudeDir); } catch { return ''; } }, { timeout: 15_000 }).toContain('Go on with the marks');
    for (const s of ['- Keep every date as ISO text', '- Database: SQLite', '“Pick a database”: The tables exist', '- sql.js was too slow']) expect(received(fakes.claudeDir)).toContain(s);
    await expect.poll(async () => (await call('cliRuntime.state', { runtime: 'claude-code', chatId: second })).phase, { timeout: 15_000 }).toBe('ready');

    // An agent in a copy of the project gets the notes and the memory of the project itself.
    await call('team.start', { chatId: second, tasks: [{ runtime: 'codex', text: 'TEAMPART week.' }] });
    await expect.poll(() => received(fakes.codexDir), { timeout: 30_000 }).toContain('TEAMPART week');
    for (const s of ['- Keep every date as ISO text', '- Database: SQLite']) expect(received(fakes.codexDir)).toContain(s);
    expect(received(fakes.codexDir)).not.toContain('```milo-memory');

    // What the user writes about themselves goes to every agent, also in a conversation without a project.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const nav = page.getByRole('navigation', { name: 'Settings sections' });
    await nav.getByRole('button', { name: 'Memory', exact: true }).click();
    const content = page.locator('.settings-content');
    if (shots) await page.screenshot({ path: path.join(shots, 'memory-page.png') });
    await content.locator('#memory-user .page-row').click();
    await content.getByLabel('About you', { exact: true }).fill('I study physics.\nKeep answers short.');
    await content.getByRole('button', { name: 'Save', exact: true }).click();
    await content.getByLabel('New line about you').fill('My weeks start on Monday');
    await content.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(content.getByText('My weeks start on Monday')).toBeVisible();
    if (shots) await page.screenshot({ path: path.join(shots, 'memory-about-you.png') });
    await call('cliRuntime.send', { runtime: 'codex', chatId: plain, text: 'USERLINE: hello, which database does my term planner use?' });
    await expect.poll(() => received(fakes.codexDir), { timeout: 15_000 }).toContain('USERLINE');
    for (const s of ['I study physics.', '- My weeks start on Monday', '- Port 3000 is taken on this computer', '- term planner: Database: SQLite']) expect(received(fakes.codexDir)).toContain(s);
    // An agent only suggests something about the user.
    await expect.poll(async () => (await call('memory.page', undefined)).user.proposals.length, { timeout: 15_000 }).toBe(1);
    await content.getByRole('button', { name: 'Back to the list' }).click();
    await nav.getByRole('button', { name: 'General', exact: true }).click();
    await nav.getByRole('button', { name: 'Memory', exact: true }).click();
    await expect(content.locator('#memory-user')).toContainText('1 suggestion to look at');
    await content.locator('#memory-user .page-row').click();
    await content.getByRole('button', { name: 'Remember it' }).click();
    await expect(content.getByText('Suggested by Codex')).toBeVisible();
    await content.getByRole('button', { name: 'Back to the list' }).click();

    // Each project has a page: its rules, and every line to change, pin or forget.
    await content.getByRole('button', { name: /^term planner/ }).click();
    const remembered = content.getByRole('region', { name: 'What agents remember' });
    await expect(content.getByRole('region', { name: 'Your rules' })).toContainText('Keep every date as ISO text');
    await remembered.getByRole('button', { name: 'Change: Database: SQLite' }).click();
    await remembered.getByLabel('Change this line').fill('SQLite 3');
    await remembered.getByRole('button', { name: 'Save' }).click();
    await expect(remembered).toContainText('Database: SQLite 3');
    await remembered.getByRole('button', { name: 'Pin: Database: SQLite 3' }).click();
    await remembered.getByRole('button', { name: 'Unpin: Database: SQLite 3' }).waitFor();
    if (shots) await page.screenshot({ path: path.join(shots, 'memory-project.png') });
    await remembered.getByRole('button', { name: 'Forget: sql.js was too slow' }).click();
    await expect(remembered).not.toContainText('sql.js was too slow');

    // The notebook: every conversation in short notes, to search, correct, pin or keep out.
    const book = content.getByRole('region', { name: 'Notebook' });
    await book.locator('summary').filter({ hasText: 'Pick a database' }).click();
    await expect(book).toContainText('Now: The tables exist');
    await book.getByRole('button', { name: /^Change: #\d+ Asked: LEARN/ }).click();
    await book.getByLabel('Change this line').fill('We took SQLite, because it needs no server.');
    await book.getByRole('button', { name: 'Save' }).click();
    await book.getByRole('button', { name: /^Pin: #\d+ We took SQLite/ }).click();
    await book.getByRole('button', { name: /^Unpin: #\d+ We took SQLite/ }).waitFor();
    if (shots) {
      await book.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(shots, 'notebook.png') });
    }
    await book.getByLabel('Search the notebook').fill('which database');
    await book.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(book.getByRole('list', { name: 'Found in the notebook' })).toContainText('LEARN: which database?');
    if (shots) await page.screenshot({ path: path.join(shots, 'notebook-search.png') });
    // A new conversation in the project gets the pinned note, and what fits its question.
    const third = (await call('chat.create', { title: 'A third one' })).id;
    await call('project.setForChat', { chatId: third, target: { kind: 'path', path: project } });
    await call('cliRuntime.send', { runtime: 'codex', chatId: third, text: 'THIRD: which database did we take?' });
    await expect.poll(() => received(fakes.codexDir), { timeout: 15_000 }).toContain('THIRD:');
    for (const s of ['We took SQLite, because it needs no server.', '[Milo notebook:', 'notebook.md']) expect(received(fakes.codexDir)).toContain(s);

    // Before a switch, the user sees what the memory adds. Then the project keeps to itself: older conversations lose its notes.
    await open('Pick a database');
    await page.getByRole('button', { name: 'Choose Codex model', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await pickAgent(picker, 'Claude Code', true);
    await picker.getByRole('button', { name: 'Review context', exact: true }).click();
    await picker.getByText('Milo’s memory also goes along').click();
    await expect(picker.getByLabel('From Milo’s memory')).toContainText('Database: SQLite 3');
    await expect(picker.getByText(/^Everything remembered about|^A short note on each answer/).first()).toBeVisible();
    if (shots) {
      await picker.getByText('Milo’s memory also goes along').scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(shots, 'handoff-memory.png') });
    }
    await picker.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.keyboard.press('Escape');
    const copy = path.join(data, 'conversation-records', plain, 'memory.md');
    // The changes above took its file away. The next message brings a new one, and the corrected line.
    expect(existsSync(copy)).toBe(false);
    await call('cliRuntime.send', { runtime: 'codex', chatId: plain, text: 'GOON: next, which database does my term planner use now?' });
    await expect.poll(() => received(fakes.codexDir), { timeout: 15_000 }).toContain('GOON: next');
    expect(readFileSync(copy, 'utf8')).toContain('SQLite 3');
    await expect.poll(async () => (await call('cliRuntime.state', { runtime: 'codex', chatId: plain })).phase, { timeout: 15_000 }).toBe('ready');
    const id = (await call('memory.page', undefined)).projects.find((p: any) => p.name === 'term planner').id;
    await call('memory.project', { project: id, change: { action: 'share', shared: false } });
    expect(existsSync(copy)).toBe(false);
    await call('memory.project', { project: id, change: { action: 'share', shared: true } });

    // The main notebook: change a line, add one, and bring back what was tidied out.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await nav.getByRole('button', { name: 'Memory', exact: true }).click();
    await content.locator('#memory-main .page-row').click();
    const everywhere = content.getByRole('region', { name: 'Useful in every project' });
    await expect(everywhere).toContainText('Port 3000 is taken on this computer');
    await expect(content.getByRole('region', { name: 'Your projects' })).toContainText('term planner');
    await everywhere.getByLabel('New line for every project').fill('This computer has no Docker');
    await everywhere.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(everywhere).toContainText('Added by you');
    await everywhere.getByRole('button', { name: 'Pin: This computer has no Docker' }).click();
    await expect(everywhere.getByRole('button', { name: 'Unpin: This computer has no Docker' })).toBeVisible();
    await call('cliRuntime.send', { runtime: 'codex', chatId: plain, text: 'OUTDATED: the port is free' });
    await expect.poll(async () => (await call('memory.page', undefined)).main.past.length, { timeout: 15_000 }).toBe(1);
    await content.getByRole('button', { name: 'Back to the list' }).click();
    await nav.getByRole('button', { name: 'General', exact: true }).click();
    await nav.getByRole('button', { name: 'Memory', exact: true }).click();
    if (shots) await page.screenshot({ path: path.join(shots, 'memory-three-levels.png') });
    await content.locator('#memory-main .page-row').click();
    await expect(everywhere).not.toContainText('Port 3000');
    await content.getByText('Tidied out (1)').click();
    if (shots) await page.screenshot({ path: path.join(shots, 'memory-main.png') });
    await content.getByRole('button', { name: 'Bring back: Port 3000 is taken on this computer' }).click();
    await expect(everywhere).toContainText('Port 3000');

    // Deleting a conversation says what the memory has from it, and takes it along when the user ticks the box.
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = (async (_w: unknown, o: any) => (((globalThis as any).asked = o), { response: 1, checkboxChecked: true })) as any;
    });
    await call('chat.remove', { id: first });
    const asked = await app.evaluate(() => (globalThis as any).asked);
    expect(asked.detail).toMatch(/\(\d+ lines?\) stays in Milo’s memory/);
    expect(asked.checkboxLabel).toBe('Also delete what the memory learned from it');
    const kept = (await call('memory.page', undefined)).projects.find((p: any) => p.id === id).entries;
    expect(kept.filter((e: any) => e.chatId === first).map((e: any) => e.text)).toEqual(['SQLite 3']);

    // The record of a conversation, unfinished work after a while, and a recipe.
    await page.getByRole('button', { name: 'Home', exact: true }).or(page.locator('.sidebar').getByText('No project here')).first().click();
    await open('Unfinished shop');
    const back = page.getByRole('region', { name: 'Unfinished work' });
    await expect(back).toContainText('Print the invoice', { timeout: 15_000 });
    if (shots) await page.screenshot({ path: path.join(shots, 'unfinished.png') });
    await back.getByRole('button', { name: 'Go on with it' }).click();
    await expect(back).toHaveCount(0);
    await expect(page.locator('textarea').first()).toHaveValue(/Go on with what is still open here:\n- Print the invoice/);
    const menu = async (item: string) => {
      await page.getByRole('button', { name: 'Chat actions' }).click();
      await page.getByRole('menuitem', { name: item }).click();
    };
    await menu('Decisions and open work');
    const record = page.getByRole('dialog', { name: 'Decisions and open work' });
    await expect(record.getByRole('region', { name: 'You corrected' })).toContainText('No, prices are without tax.');
    await expect(record.getByRole('region', { name: 'Turned down, or did not work' })).toContainText('I don’t want a sidebar.');
    await record.getByLabel('New line').fill('Ask the client about colours');
    await record.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(record.getByRole('region', { name: 'Still open' })).toContainText('Ask the client about colours');
    if (shots) await page.screenshot({ path: path.join(shots, 'record.png') });
    await record.getByRole('button', { name: 'Done: Print the invoice' }).click();
    await expect(record.getByRole('region', { name: 'Still open' })).not.toContainText('Print the invoice');
    await record.getByRole('button', { name: 'Close dialog' }).click();
    await menu('Keep as a recipe');
    await expect.poll(async () => (await call('recipe.list', undefined)).length).toBe(1);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await nav.getByRole('button', { name: 'Memory', exact: true }).click();
    if (shots) await page.screenshot({ path: path.join(shots, 'memory-with-recipes.png') });
    await content.locator('#memory-recipes .page-row').click();
    await content.locator('#memory-recipes summary').filter({ hasText: 'Unfinished shop' }).click();
    await expect(content.getByLabel('How it is made')).toHaveValue(/Goal:\n- Build a shop[\s\S]*No, prices are without tax\./);
    if (shots) await page.screenshot({ path: path.join(shots, 'recipe.png') });
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});
