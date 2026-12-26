// v0.10.5 Gate B: Workspace Hub as a compact pop-up anchored to its toolbar button. Positioning,
// dismissal (outside click, Escape, toggle), no layout shift in the conversation, narrow windows,
// Git (local and remote branches, commits, worktrees, changes and diffs), safe branch switching,
// browser tabs and agents. STUB CLIs, disposable Git project with a local bare "origin".
import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { pickAgent } from '../support/choices';

const out = 'artifacts/v0.10.5-verification/hub';

async function setup() {
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-0105-hub-'));
  const project = path.join(root, 'project');
  const origin = path.join(root, 'origin.git');
  await mkdir(project, { recursive: true });
  const g = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', ...a], { encoding: 'utf8' });
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  await writeFile(path.join(project, 'auth.py'), 'def refresh():\n    return None\n');
  g(project, 'init', '-q', '-b', 'main');
  g(project, 'add', '-A');
  g(project, 'commit', '-q', '-m', 'Start the auth module');
  g(project, 'remote', 'add', 'origin', origin);
  g(project, 'push', '-q', '-u', 'origin', 'main');
  g(project, 'branch', 'feature/refresh');
  g(project, 'branch', 'remote-only');
  g(project, 'push', '-q', 'origin', 'remote-only');
  g(project, 'branch', '-D', 'remote-only');
  g(project, 'worktree', 'add', '-q', path.join(root, 'project-wt'), 'feature/refresh');
  await writeFile(path.join(project, 'auth.py'), 'def refresh():\n    return "token"\n');
  await writeFile(path.join(project, 'notes.md'), '# Notes\n');
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir, fakes.cursorDir]), MILO_VERIFY_CLI_EXECUTION: '1', MILO_TEST_TURN_TIMING: '6000,1500' };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as any;
  }, project);
  await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
  return { root, project, app, page, g };
}

async function mainCodexWork(page: Page) {
  await page.getByRole('button', { name: /^Choose (OpenCode|Codex|Claude Code) model$/ }).first().click();
  const picker = page.getByRole('dialog', { name: 'Choose model' });
  await pickAgent(picker, 'Codex');
  const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true }).first();
  const option = picker.getByRole('option', { name: /Stub Model/ }).first();
  for (let i = 0; i < 60 && !(await option.isVisible().catch(() => false)); i++) {
    if (!(await picker.isVisible().catch(() => false)) && (await chip.isVisible().catch(() => false))) await chip.click();
    await page.waitForTimeout(500);
  }
  await option.click({ timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const work = page.locator('.chat-view').getByRole('button', { name: 'Work', exact: true });
  if (await work.isVisible().catch(() => false)) await work.click();
}
const capture = async (app: ElectronApplication, name: string) => {
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'));
  await writeFile(`${out}/${name}.png`, Buffer.from(png, 'base64'));
};
async function size(app: ElectronApplication, page: Page, w: number, h: number) {
  await app.evaluate(({ BrowserWindow }, [width, height]) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.unmaximize();
    win.setContentSize(width, height);
  }, [w, h] as const);
  await page.waitForTimeout(400);
}
/** The conversation's geometry and scroll position: must not change when the Hub opens. */
const frame = (page: Page) =>
  page.evaluate(() => {
    const view = document.querySelector('.chat-view')!.getBoundingClientRect();
    const scroller = document.querySelector<HTMLElement>('.chat-view .message-scroll, .chat-view .agent-scroll, .chat-view [data-scroll]');
    return { x: view.x, y: view.y, w: view.width, h: view.height, scroll: scroller?.scrollTop ?? -1 };
  });

test('Workspace Hub pop-up: anchored, dismissible, no layout shift, Git with branches and safe switching, tabs, agents, narrow windows', async () => {
  test.setTimeout(300000);
  const s = await setup();
  const { app, page } = s;
  try {
    await size(app, page, 1440, 900);
    await mainCodexWork(page);
    const main = page.locator('.chat-view');
    await page.evaluate(async () => (window as any).milo.invoke('preview.new', undefined));
    await main.getByLabel('Codex draft message').fill('Please edit calc.py.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Codex approval request' })).toBeVisible({ timeout: 20000 });
    const button = page.getByRole('button', { name: 'Workspace hub', exact: true });
    // The attention dot appears while the pop-up is closed.
    await expect(button.locator('.toolbar-attention')).toBeVisible({ timeout: 15000 });

    const before = await frame(page);
    await button.click();
    const pop = page.getByRole('dialog', { name: 'Workspace Hub' });
    await expect(pop).toBeVisible();
    // Anchored: just below the button, right edges aligned, inside the window, 360–440 px wide.
    const b = (await button.boundingBox())!;
    const p = (await pop.boundingBox())!;
    expect(p.y).toBeGreaterThanOrEqual(b.y + b.height);
    expect(p.y - (b.y + b.height)).toBeLessThan(16);
    expect(Math.abs(p.x + p.width - (b.x + b.width))).toBeLessThan(2);
    expect(p.width).toBeGreaterThanOrEqual(360);
    expect(p.width).toBeLessThanOrEqual(440);
    expect(p.y + p.height).toBeLessThanOrEqual(900);
    // Nothing behind it moved, resized or scrolled; no dimming backdrop; no right panel opened.
    expect(await frame(page)).toEqual(before);
    expect(await page.locator('.right-dock').count()).toBe(0);
    expect(await page.locator('dialog[open], .dialog-backdrop').count()).toBe(0);
    await expect(pop.getByLabel('Needs you')).toContainText('Codex is waiting for your approval', { timeout: 15000 });
    await expect(pop.getByLabel('Active agents')).toContainText('Waiting for approval');
    await expect(pop.getByLabel('Git summary')).toContainText('main', { timeout: 15000 });
    await capture(app, '01-hub-popover-overview');

    // Escape closes and returns focus to the button; clicking the button reopens; clicking it again closes.
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    await expect(button).toBeFocused();
    await button.click();
    await expect(pop).toBeVisible();
    await button.click();
    await expect(pop).toBeHidden();
    // Outside click closes (and the click still reaches the conversation).
    await button.click();
    await expect(pop).toBeVisible();
    await page.mouse.click(200, 450);
    await expect(pop).toBeHidden();
    // Ctrl+Shift+B toggles it too (menu accelerator).
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('milo:shortcut', 'workspace-hub'));
    await expect(pop).toBeVisible();

    // Git: status, grouped changes with a diff, local and remote branches, commits and worktrees.
    await pop.getByRole('tab', { name: 'Git' }).click();
    await expect(pop.getByLabel('Git status')).toContainText('origin/main', { timeout: 15000 });
    const changes = pop.getByLabel('Changed files');
    await expect(changes).toContainText('auth.py');
    await expect(changes).toContainText('notes.md');
    await changes.getByRole('button', { name: 'Diff of auth.py' }).click();
    await expect(pop.getByLabel('Changes in auth.py')).toContainText('+    return "token"');
    await expect(pop.getByLabel('Local branches')).toContainText('feature/refresh');
    await pop.getByText(/^Remote branches \(/).click();
    await expect(pop.getByLabel('Remote branches')).toContainText('origin/remote-only');
    await expect(pop.getByLabel('Commit history')).toContainText('Start the auth module');
    await expect(pop.getByLabel('Worktree list')).toContainText('project-wt');
    // Independent internal scrolling: the body scrolls, the window does not.
    const scrolls = await pop.locator('.hub-body').evaluate((el) => el.scrollHeight > el.clientHeight);
    expect(scrolls).toBe(true);
    await capture(app, '02-hub-popover-git');

    // Safe switching, each guard in turn, with Git untouched until the last attempt:
    // 1. an agent at work blocks it.
    const head = () => execFileSync('git', ['-C', s.project, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim();
    await pop.getByRole('button', { name: 'Track origin/remote-only' }).click();
    await pop.getByRole('group', { name: 'Confirm branch switch' }).getByRole('button', { name: 'Switch branch' }).click();
    await expect(pop.getByRole('alert')).toContainText('Codex is working');
    expect(head()).toBe('main');
    // 2. Uncommitted changes block it (after the agent finishes).
    await page.getByRole('region', { name: 'Codex approval request' }).getByRole('button', { name: 'Approve once', exact: true }).click();
    for (let i = 0; i < 40; i++) {
      const runs = await page.evaluate(async () => (await (window as any).milo.invoke('hub.state', { git: false })).value.agents.filter((a: any) => ['thinking', 'streaming', 'executing', 'running-tests', 'waiting-for-permission', 'waiting-for-user'].includes(a.state)).length);
      if (!runs) break;
      await page.waitForTimeout(500);
    }
    // Clicking Approve (outside the pop-up) closed it; reopen it: it remembers the Git view.
    await expect(pop).toBeHidden();
    await button.click();
    await expect(pop.getByRole('tab', { name: 'Git' })).toHaveAttribute('aria-selected', 'true');
    await pop.getByText(/^Remote branches \(/).click();
    await pop.getByRole('button', { name: 'Track origin/remote-only' }).click();
    await pop.getByRole('group', { name: 'Confirm branch switch' }).getByRole('button', { name: 'Switch branch' }).click();
    await expect(pop.getByRole('alert')).toContainText('uncommitted change');
    expect(head()).toBe('main');
    expect(execFileSync('git', ['-C', s.project, 'status', '--porcelain'], { encoding: 'utf8' })).toMatch(/notes\.md/);
    await pop.getByRole('group', { name: 'Confirm branch switch' }).getByRole('button', { name: 'Cancel' }).click();
    // 3. A clean tree: it switches, creating a local tracking branch for the remote one.
    s.g(s.project, 'add', '-A');
    s.g(s.project, 'commit', '-q', '-m', 'Return a token');
    await pop.getByRole('button', { name: 'Refresh workspace hub' }).click();
    await expect(pop.getByLabel('Changed files')).toHaveCount(0, { timeout: 15000 });
    if (!(await pop.getByRole('button', { name: 'Track origin/remote-only' }).isVisible())) await pop.getByText(/^Remote branches \(/).click();
    await pop.getByRole('button', { name: 'Track origin/remote-only' }).click();
    await pop.getByRole('group', { name: 'Confirm branch switch' }).getByRole('button', { name: 'Switch branch' }).click();
    await expect(pop.locator('.hub-branch-chip')).toHaveText('remote-only', { timeout: 15000 });
    expect(execFileSync('git', ['-C', s.project, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim()).toBe('remote-only');
    expect(execFileSync('git', ['-C', s.project, 'rev-parse', '--abbrev-ref', '@{u}'], { encoding: 'utf8' }).trim()).toBe('origin/remote-only');

    // Workspace: browser tabs with title and host; Activity: agents.
    await pop.getByRole('tab', { name: 'Workspace' }).click();
    await expect(pop.getByLabel('Browser tabs')).toBeVisible();
    await expect(pop.getByLabel('Open tools')).toContainText('Terminals');
    await capture(app, '03-hub-popover-workspace');
    await pop.getByRole('tab', { name: 'Activity' }).click();
    // The Codex turn has finished by now (it was shown waiting for approval above).
    await expect(pop.getByLabel('Active agents')).toBeVisible();
    await expect(pop.getByLabel('Checks')).toContainText(/check|test/i);
    await capture(app, '04-hub-popover-activity');

    // Open full view: the side panel, and the pop-up closes.
    await pop.getByRole('button', { name: 'Open full view' }).first().click();
    await expect(pop).toBeHidden();
    await expect(page.getByRole('complementary', { name: 'Workspace Hub panel' })).toBeVisible();
    await capture(app, '05-hub-full-view');
    await page.locator('.right-dock').getByRole('button', { name: 'Close panel', exact: true }).click();

    // Narrow window: a sheet inside the window with every control reachable.
    // The window cannot be narrower than 900 px, so 200% zoom stands in for a phone-width (450 px) view.
    for (const [w, h, z] of [[900, 640, 1], [900, 700, 2]] as const) {
      await size(app, page, w, h);
      await page.evaluate(async (f) => (window as any).milo.invoke('preferences.update', { zoomFactor: f }), z);
      await page.waitForTimeout(500);
      await button.click();
      await expect(pop).toBeVisible();
      await expect(pop.getByRole('tab', { name: 'Overview' })).toBeVisible({ timeout: 15000 });
      const box = await pop.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
        const outside = [...el.querySelectorAll<HTMLElement>('button')].filter((x) => {
          const q = x.getBoundingClientRect();
          return q.width && (q.right > r.right + 1 || q.left < r.left - 1);
        }).length;
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw, vh, outside, sideways: el.scrollWidth > el.clientWidth + 1 };
      });
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(box.vw);
      expect(box.bottom).toBeLessThanOrEqual(box.vh);
      expect(box.outside).toBe(0);
      expect(box.sideways).toBe(false);
      await capture(app, `06-hub-popover-${w}x${h}@${z * 100}`);
      await page.keyboard.press('Escape');
      await expect(pop).toBeHidden();
    }
  } finally {
    await app.close();
  }
});
