// The project's memory through Milo's real main process, IPC and database. Only the CLIs are stand-ins.
import { expect, test, _electron as electron } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openPage } from '../support/ui';

const shots = process.env.MILO_SHOTS;

test('what one agent learns reaches the next one, also in a copy of the project, and a rule waits for a yes', async () => {
  test.setTimeout(110_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-memory-'));
  const data = path.join(root, 'data');
  const project = path.join(root, 'term planner');
  await mkdir(project, { recursive: true });
  await mkdir(data, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Term\n');
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const chat = (title: string, runtime: string, mode: string) => {
    const { id } = repo.createChat(title);
    repo.addRuntimeMessage(id, 'user', `About ${title}`, { runtime: runtime as 'codex' });
    repo.saveSetting(`chat.runtime/${id}`, runtime);
    repo.saveSetting(`chat.activeRuntime/${id}`, runtime);
    repo.saveSetting(`chat.mode/${id}`, mode);
    repo.saveSetting(`chat.project/${id}`, { kind: 'folder', path: project });
    return id;
  };
  const first = chat('Pick a database', 'codex', 'chat');
  const second = chat('Add marks', 'claude-code', 'work');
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
    const cards = page.getByRole('region', { name: 'Project memory' });
    await expect(cards).toContainText('Saved to this project’s memory', { timeout: 15_000 });
    await cards.getByText('3 things').click();
    await expect(cards).toContainText('Database: SQLite');
    expect(received(fakes.codexDir)).toContain('milo-memory');
    // The report is no part of the answer.
    await expect(page.locator('.message').filter({ hasText: 'Noted.' }).first()).toBeVisible();
    await expect(page.locator('.message').filter({ hasText: 'milo-memory' })).toHaveCount(0);
    await expect(cards).toContainText('Should every agent in term planner follow this?');
    if (shots) await page.screenshot({ path: path.join(shots, 'memory-card.png') });
    await cards.getByRole('button', { name: 'Remember it' }).click();
    await expect(cards).not.toContainText('Keep every date as ISO text');

    // Another conversation, another agent.
    await call('cliRuntime.send', { runtime: 'claude-code', chatId: second, text: 'Hello there' });
    await expect.poll(() => { try { return received(fakes.claudeDir); } catch { return ''; } }, { timeout: 15_000 }).toContain('Hello there');
    for (const s of ['- Keep every date as ISO text', '- Database: SQLite', '“Pick a database”: The tables exist', '- sql.js was too slow']) expect(received(fakes.claudeDir)).toContain(s);
    await expect.poll(async () => (await call('cliRuntime.state', { runtime: 'claude-code', chatId: second })).phase, { timeout: 15_000 }).toBe('ready');

    // An agent in a copy of the project gets the notes and the memory of the project itself.
    await call('team.start', { chatId: second, tasks: [{ runtime: 'codex', text: 'TEAMPART week.' }] });
    await expect.poll(() => received(fakes.codexDir), { timeout: 30_000 }).toContain('TEAMPART week');
    for (const s of ['- Keep every date as ISO text', '- Database: SQLite']) expect(received(fakes.codexDir)).toContain(s);
    expect(received(fakes.codexDir)).not.toContain('```milo-memory');

    // The settings list it, and can forget it.
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await call('workspace.open', {});
    const workspace = await call('workspace.state', undefined);
    const all = await call('memory.state', { workspaceId: workspace.activeId });
    expect(all.entries.map((e: { text: string }) => e.text)).toEqual(expect.arrayContaining(['SQLite', 'sql.js was too slow']));
    await page.reload();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'Workspace', exact: true }).click();
    await openPage(page, 'Project intelligence');
    const remembered = page.getByRole('region', { name: 'What agents remember' });
    await remembered.scrollIntoViewIfNeeded();
    if (shots) await page.screenshot({ path: path.join(shots, 'memory-settings.png') });
    await remembered.getByRole('button', { name: 'Forget: Database: SQLite' }).click();
    await expect(remembered).not.toContainText('Database: SQLite');
    await expect(remembered).toContainText('sql.js was too slow');
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});
