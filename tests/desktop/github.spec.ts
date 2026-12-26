// GitHub in Milo: sign in, look at repositories, put a project there from the Git tool and push later.
// A small server stands in for GitHub, and bare repositories in a folder for its files.
import { _electron as electron, expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { closeMilo, environment } from './helpers';

const shots = process.env.MILO_SHOTS;
const TOKEN = 'gho_' + 'a'.repeat(36);
const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8', windowsHide: true }).trim();

test('sign in, see repositories, put a project on GitHub, and push only on request', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-github-'));
  const files = path.join(root, 'hub');
  const project = path.join(root, 'Weather');
  await mkdir(project);
  await writeFile(path.join(project, 'index.html'), '<h1>Rain</h1>');
  await writeFile(path.join(project, '.env'), 'KEY=1');
  const made: any[] = [];
  const thread = { number: 3, title: 'Show the wind too', state: 'open', user: { login: 'bo' }, created_at: '2026-12-01T00:00:00Z', body: 'It would help **sailors**.', comments: 1, labels: [{ name: 'idea' }] };
  const about = (name: string, priv = true) => ({ full_name: `ada/${name}`, name, owner: { login: 'ada' }, private: priv, description: 'Rain or sun, at a glance', language: 'TypeScript', stargazers_count: 4, default_branch: 'main', pushed_at: '2026-12-20T00:00:00Z' });
  const server = createServer((request, response) => {
    const where = request.url!.split('?')[0];
    const answer = (status: number, value: unknown) => response.writeHead(status, { 'content-type': 'application/json' }).end(typeof value === 'string' ? value : JSON.stringify(value));
    if (request.headers.authorization !== `Bearer ${TOKEN}`) return void answer(401, { message: 'Bad credentials' });
    let body = '';
    request.on('data', (b) => (body += b)).on('end', () => {
      if (request.method === 'POST' && where === '/user/repos') {
        const wish = JSON.parse(body);
        made.push(wish);
        execFileSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(files, 'ada', `${wish.name}.git`)]);
        return answer(201, { full_name: `ada/${wish.name}` });
      }
      const known: Record<string, unknown> = {
        '/user': { login: 'ada', id: 7 },
        '/user/repos': [about('sky'), about('notes', false)],
        '/repos/ada/sky': about('sky'),
        '/repos/ada/Weather': about('Weather'),
        '/repos/ada/sky/readme': '<p align="center"><b>Sky</b></p>\n\n# Sky\n\nLook up. See the [guide](docs/guide.md).',
        '/repos/ada/sky/commits': [{ sha: 'a'.repeat(40), commit: { message: 'Paint the clouds', author: { name: 'Ada', date: '2026-12-20T00:00:00Z' }, comment_count: 0 }, author: { login: 'ada' } }],
        [`/repos/ada/sky/commits/${'a'.repeat(40)}`]: { sha: 'a'.repeat(40), commit: { message: 'Paint the clouds\n\nSofter edges.', author: { name: 'Ada', date: '2026-12-20T00:00:00Z' }, comment_count: 0 }, author: { login: 'ada' }, files: [{ filename: 'clouds.ts', additions: 3, deletions: 1, patch: '@@ -1 +1,3 @@\n+soft' }] },
        '/repos/ada/sky/branches': [{ name: 'main', protected: true, commit: { sha: 'a'.repeat(40) } }, { name: 'wind', commit: { sha: 'b'.repeat(40) } }],
        '/repos/ada/sky/issues': [thread],
        '/repos/ada/sky/issues/3': thread,
        '/repos/ada/sky/issues/3/comments': [{ user: { login: 'ada' }, created_at: '2026-12-02T00:00:00Z', body: 'Good idea.' }],
        '/repos/ada/sky/pulls': [],
      };
      return where in known ? answer(200, known[where]) : answer(404, { message: 'Not Found' });
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  // The sign-in that Git on this computer has.
  const config = path.join(root, 'gitconfig');
  await writeFile(config, `[user]\n\tname = Ada\n\temail = ada@example.com\n[credential]\n\thelper = "!f() { echo username=ada; echo password=${TOKEN}; }; f"\n`);
  const env = { ...environment(path.join(root, 'data')), MILO_TEST_GITHUB: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, MILO_TEST_GITHUB_FILES: pathToFileURL(files).href, GIT_CONFIG_GLOBAL: config, GIT_CONFIG_NOSYSTEM: '1' };
  const app = await electron.launch({ args: ['.'], env });
  const page: Page = await app.firstWindow();
  const shot = async (name: string) => void (shots && (await page.waitForTimeout(500), await page.screenshot({ path: path.join(shots, `${name}.png`) })));
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1360, 860));
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    // The page: nothing before the sign-in, then everything.
    await nav.getByRole('button', { name: 'Plugins' }).click();
    await page.getByRole('tab', { name: 'GitHub', exact: true }).click();
    await shot('sign-in');
    await page.getByRole('button', { name: 'Sign in to GitHub' }).click();
    await expect(page.getByRole('list', { name: 'Repositories' }).getByRole('listitem')).toHaveCount(2);
    await shot('repositories');
    await page.getByLabel('Find a repository').fill('sky');
    await page.getByRole('button', { name: /sky/ }).first().click();
    await expect(page.locator('.github-text')).toContainText('Look up.');
    await expect(page.locator('.github-text')).not.toContainText('<p');
    await shot('about');
    await page.getByRole('tab', { name: 'Issues' }).click();
    await page.getByRole('button', { name: /Show the wind too/ }).click();
    await expect(page.getByLabel('Comment by ada')).toContainText('Good idea.');
    await shot('issue');
    await page.getByRole('tab', { name: 'Commits' }).click();
    await page.getByRole('button', { name: /Paint the clouds/ }).click();
    await page.getByText('clouds.ts').click();
    await expect(page.getByText('+soft')).toBeVisible();
    await page.getByRole('tab', { name: 'Pull requests' }).click();
    await expect(page.getByText('No pull requests here.')).toBeVisible();
    await page.getByRole('tab', { name: 'Branches' }).click();
    await page.getByRole('list', { name: 'Branches' }).getByRole('button', { name: /wind/ }).click();
    await expect(page.getByRole('tab', { name: 'Commits' })).toHaveAttribute('aria-selected', 'true');

    // The Git tool: private unless the user picks public, and secrets stay here.
    await nav.getByRole('button', { name: /New chat/ }).click();
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await page.getByRole('button', { name: 'Open Folder', exact: true }).first().click();
    await page.getByRole('button', { name: 'Open a tool' }).first().click();
    await page.getByRole('menuitem', { name: 'Git', exact: true }).click();
    const bar = page.locator('.dock-git').getByRole('region', { name: 'GitHub' });
    await expect(bar).toContainText('Only on this computer');
    await shot('git-tool-before');
    await bar.getByRole('button', { name: 'Put on GitHub' }).click();
    const dialog = page.getByRole('dialog', { name: 'Put this project on GitHub' });
    await expect(dialog.getByLabel('Private', { exact: true })).toBeChecked();
    await expect(dialog.getByText('ada/Weather')).toBeVisible();
    await shot('put-on-github');
    expect(made).toHaveLength(0);
    await dialog.getByRole('button', { name: 'Make a private repository' }).click();
    await expect(bar).toContainText('Everything saved is on GitHub');
    expect(made).toEqual([{ name: 'Weather', description: '', private: true, auto_init: false }]);
    const bare = path.join(files, 'ada', 'Weather.git');
    expect(git(bare, 'ls-tree', '-r', '--name-only', 'main')).toBe('index.html');

    // A later change waits until the user saves and pushes it.
    await writeFile(path.join(project, 'index.html'), '<h1>Sun</h1>');
    await page.getByRole('button', { name: 'Refresh Git status' }).click();
    await bar.getByLabel('What changed').fill('Sun instead of rain');
    await bar.getByRole('button', { name: 'Save 1 file' }).click();
    await expect(bar).toContainText('1 commit not on GitHub yet');
    expect(git(bare, 'log', '-1', '--format=%s', 'main')).toBe('First version');
    await shot('git-tool-after');
    await bar.getByRole('button', { name: 'Push', exact: true }).click();
    await expect(bar).toContainText('Everything saved is on GitHub');
    expect(git(bare, 'log', '-1', '--format=%s|%an', 'main')).toBe('Sun instead of rain|Ada');
    await bar.getByRole('button', { name: 'ada/Weather' }).click();
    await expect(page.locator('.dock-workspace .github-title').first()).toContainText('ada/Weather');
    await shot('github-tool');
  } finally {
    await closeMilo(app);
    server.close();
  }
});
