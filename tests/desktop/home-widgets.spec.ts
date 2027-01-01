// Widgets on Milo's home: none until the user adds some, arranged by hand, and still there after a restart.
// A small server stands in for GitHub; what agents do and what plans have left is given by the test.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment } from './helpers';

const shots = process.env.MILO_SHOTS;
const TOKEN = 'gho_' + 'b'.repeat(36);
const LEVEL = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];

test('add widgets, look at them, arrange them, and find them again after a restart', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-home-'));
  const data = path.join(root, 'data');
  await mkdir(data);
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const names = ['Weather', 'Semester planner', 'Milo', 'Recipes', 'An old one'];
  const projects = names.map((n) => repo.createProject(n, '', null));
  // Later than the projects, which are all from the same moment.
  await new Promise((r) => setTimeout(r, 20));
  const talk = repo.createChat('Fix the parser', projects[0].id);
  repo.saveMessage(talk.id, 'Hello');
  repo.updatePreferences({ startup: 'new-chat' });
  repo.close();

  // The last column has today in it, so that the widget can say how many there are.
  const now = new Date();
  const first = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() - 52 * 7);
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const weeks = Array.from({ length: 53 }, (_, w) => ({
    contributionDays: Array.from({ length: 7 }, (_, d) => {
      const at = new Date(first + (w * 7 + d) * 86400_000);
      const level = (w * 5 + d * 3 + ((w * d) % 7)) % 9 > 4 ? 0 : (w + d) % 5;
      const date = at.toISOString().slice(0, 10);
      if (date === today) return { date, contributionCount: 7, contributionLevel: LEVEL[3] };
      return { date, contributionCount: level * 2, contributionLevel: LEVEL[level] };
    }),
  }));
  const server = createServer((request, response) => {
    const answer = (status: number, value: unknown) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
    if (request.headers.authorization !== `Bearer ${TOKEN}`) return void answer(401, { message: 'Bad credentials' });
    if (request.url === '/user') return void answer(200, { login: 'ada', id: 7 });
    if (request.url === '/graphql') return void answer(200, { data: { viewer: { login: 'ada', contributionsCollection: { contributionCalendar: { totalContributions: 1234, weeks } } } } });
    answer(404, { message: 'Not Found' });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const config = path.join(root, 'gitconfig');
  await writeFile(config, `[credential]\n\thelper = "!f() { echo username=ada; echo password=${TOKEN}; }; f"\n`);
  const env = { ...environment(data), MILO_TEST_GITHUB: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, GIT_CONFIG_GLOBAL: config, GIT_CONFIG_NOSYSTEM: '1' };
  const start = async () => {
    const app = await electron.launch({ args: ['.'], env });
    const page: Page = await app.firstWindow();
    await app.evaluate(({ ipcMain, BrowserWindow }, chatId) => {
      BrowserWindow.getAllWindows()[0].setContentSize(1360, 900);
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      const soon = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
      const given: Record<string, unknown> = {
        'home.usage': [
          { runtime: 'codex', route: 'subscription', name: null, plan: 'plus', limits: [{ label: '5-hour limit', usedPercent: 38, resetsAt: soon(2) }, { label: '7-day limit', usedPercent: 93, resetsAt: soon(70) }] },
          { runtime: 'claude-code', route: 'subscription', name: null, plan: 'pro', limits: [] },
        ],
        'home.agents': [
          { chatId, key: 'a', title: 'Fix the parser', runtime: 'claude-code', who: 'Claude Code', doing: '', asks: true },
          { chatId, key: 'b', title: 'Semester planner', runtime: 'codex', who: 'GPT-6.2-Sol', doing: 'Runs the tests', asks: false },
        ],
      };
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => (op in given ? { ok: true, value: given[op] } : original(e, op, input)));
    }, talk.id);
    return { app, page };
  };
  let { app, page } = await start();
  const shot = async (name: string) => void (shots && (await page.waitForTimeout(500), await page.screenshot({ path: path.join(shots, `${name}.png`) })));
  const home = () => page.getByRole('region', { name: 'Your widgets' });
  const widget = (name: string) => home().getByRole('article', { name, exact: true });
  const order = () => home().getByRole('article').evaluateAll((all) => all.map((a) => a.getAttribute('aria-label')));
  try {
    // Clean until the user wants something here.
    await expect(home().getByRole('button', { name: 'Add widgets' })).toBeVisible();
    await expect(home().getByRole('article')).toHaveCount(0);
    await shot('none');
    await home().getByRole('button', { name: 'Add widgets' }).click();
    const choices = page.getByRole('dialog', { name: 'Choose widgets' });
    for (const name of [/^GitHub/, /^Projects/, /^Plan usage/, /^Agents at work/]) await choices.getByRole('button', { name }).click();
    await expect(home().getByRole('article')).toHaveCount(4);
    await shot('choose');
    await page.keyboard.press('Escape');
    await expect(choices).toHaveCount(0);

    // GitHub asks for the sign-in here, and then shows every week.
    await widget('GitHub').getByRole('button', { name: 'Sign in to GitHub' }).click();
    await page.getByRole('dialog', { name: 'Sign in to GitHub' }).getByRole('button', { name: 'Sign in to GitHub' }).click();
    await expect(widget('GitHub').getByRole('img', { name: /^7 today, 1,234 contributions in the last year/ })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Sign in to GitHub' })).toHaveCount(0);
    await expect(widget('GitHub').locator('g')).toHaveCount(53 * 7);
    await shot('all');
    await widget('GitHub').locator('g').nth(100).hover();
    await expect(widget('GitHub').locator('footer')).toContainText(/ontributions? on \w+/);

    await expect(widget('Projects').getByRole('listitem')).toHaveCount(4);
    // The conversation was used last, so its project comes first.
    await expect(widget('Projects').getByRole('listitem').first()).toContainText('Weather');
    await expect(widget('Plan usage')).toContainText('38% used, 62% left');
    await expect(widget('Plan usage').getByRole('meter', { name: '7-day limit' })).toHaveAttribute('aria-valuenow', '93');
    await expect(widget('Plan usage')).toContainText('Claude Code tells its limits with its next answer.');
    await expect(widget('Agents at work').getByRole('listitem').first()).toContainText('Waits for you');

    // Arranging: with buttons, and by dragging.
    await home().getByRole('button', { name: 'Arrange' }).click();
    await widget('Plan usage').getByRole('button', { name: 'Move Plan usage back' }).click();
    await expect.poll(order).toEqual(['GitHub', 'Plan usage', 'Projects', 'Agents at work']);
    await widget('GitHub').getByRole('button', { name: 'Make GitHub smaller' }).click();
    await expect(widget('GitHub')).not.toHaveClass(/is-wide/);
    // Half as wide: fewer weeks, the newest ones.
    await expect.poll(() => widget('GitHub').locator('g').count()).toBeLessThan(40 * 7);
    await shot('arrange');
    // Taller for a moment, so that nothing scrolls away under the pointer.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1360, 1300));
    await page.waitForTimeout(500);
    const middle = async (name: string) => {
      const box = (await widget(name).locator('h3').boundingBox())!;
      return [box.x + box.width / 2, box.y + box.height / 2] as const;
    };
    const target = await middle('GitHub');
    await page.mouse.move(...(await middle('Agents at work')));
    await page.mouse.down();
    await page.mouse.move(target[0], target[1] + 60, { steps: 4 });
    await page.waitForTimeout(400);
    await page.mouse.move(...target, { steps: 3 });
    await page.mouse.up();
    await expect.poll(async () => (await order())[0]).toBe('Agents at work');
    await expect(page.locator('.attachment-chip')).toHaveCount(0);
    await widget('Projects').getByRole('button', { name: 'Remove Projects' }).click();
    await home().getByRole('button', { name: 'Done' }).click();
    await expect.poll(order).toEqual(['Agents at work', 'GitHub', 'Plan usage']);

    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1360, 900));
    await shot('arranged');
    // A project or an agent opens from here.
    await widget('Agents at work').getByRole('button', { name: /Fix the parser/ }).click();
    await expect(page.getByRole('heading', { name: 'Fix the parser' }).first()).toBeVisible();

    await closeMilo(app);
    ({ app, page } = await start());
    await expect(home().getByRole('article')).toHaveCount(3);
    expect(await order()).toEqual(['Agents at work', 'GitHub', 'Plan usage']);
    await expect(widget('GitHub').getByRole('img')).toBeVisible();

    // Light, and a small window: one below the other, and the page scrolls without jumping back.
    await page.evaluate(() => window.milo.invoke('preferences.update', { themeStudio: { version: 4, base: 'light', palette: 'milo', accentMode: 'single', colors: ['#3a8f5c', '#3a8f5c', '#3a8f5c'], glass: 'off' } }));
    await page.reload();
    await expect(home().getByRole('article')).toHaveCount(3);
    await shot('light');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(820, 640));
    await page.waitForTimeout(400);
    const box = page.locator('.history-scroll').first();
    await box.evaluate((e) => (e.scrollTop = e.scrollHeight));
    await page.waitForTimeout(2500);
    const at = await box.evaluate((e) => ({ top: e.scrollTop, end: e.scrollHeight - e.clientHeight }));
    expect(at.top).toBeGreaterThan(50);
    expect(at.end - at.top).toBeLessThan(2);
    await expect(page.getByRole('button', { name: /Jump to latest/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await shot('narrow');
  } finally {
    await closeMilo(app);
    server.close();
  }
});
