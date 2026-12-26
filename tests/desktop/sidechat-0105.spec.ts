// v0.10.5 Gate C: Side Chat is a full "Build with Milo" conversation. The shared welcome and
// composer, suggested questions that only fill the draft, its own runtime and model, linked context,
// concurrent streaming beside a running Main Chat, enforced read-only (a write request is refused
// by Milo's approval tool, not by a prompt), and separate drafts that survive a restart.
// STUB CLIs, disposable Git project.
import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { existsSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const out = 'artifacts/v0.10.5-verification/side-chat';

async function setup() {
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-0105-side-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'auth.py'), 'def refresh():\n    return None\n');
  const g = (...a: string[]) => execFileSync('git', ['-C', project, '-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', ...a], { stdio: 'ignore' });
  g('init', '-q', '-b', 'main');
  g('add', '-A');
  g('commit', '-q', '-m', 'Start');
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir, fakes.cursorDir]), MILO_VERIFY_CLI_EXECUTION: '1', MILO_TEST_TURN_TIMING: '9000,1500' };
  const start = async () => {
    const app = await electron.launch({ args: ['.'], env });
    const page = await app.firstWindow();
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    return { app, page };
  };
  return { project, fakes, start };
}
async function mainCodexWork(page: Page) {
  await page.getByRole('button', { name: /^Choose (OpenCode|Codex|Claude Code) model$/ }).first().click();
  const picker = page.getByRole('dialog', { name: 'Choose model' });
  await picker.getByRole('button', { name: 'Codex', exact: true }).click();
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

test('Side Chat: Build with Milo welcome, shared composer, own runtime, linked context, concurrent turns, enforced read-only, separate persisted drafts', async () => {
  test.setTimeout(300000);
  const s = await setup();
  let { app, page } = await s.start();
  try {
    await mainCodexWork(page);
    const main = page.locator('.chat-view');
    // The Main Chat welcome uses the same Build with Milo heading.
    await expect(main.getByRole('heading', { name: 'Build with Milo' })).toBeVisible();
    await main.getByLabel('Codex draft message').fill('Plan the token refresh for auth.py. Stay silent please.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(main.getByRole('button', { name: 'Stop', exact: true }).first()).toBeVisible({ timeout: 20000 });

    await page.getByRole('button', { name: 'Side chat', exact: true }).click();
    const side = page.getByRole('complementary', { name: 'Side Chat panel' }).getByLabel('Side Chat', { exact: true });
    await expect(side.getByRole('heading', { name: 'Build with Milo' })).toBeVisible({ timeout: 20000 });
    await expect(side).toContainText('Plan the token refresh for auth.py');
    await expect(side).toContainText('Read-only: it can read the project but not change it.');
    await expect(side.getByRole('group', { name: 'Suggested questions' }).getByRole('button')).toHaveCount(4);
    // The same composer as Main Chat: draft box, model chip, context use, send action, status line.
    for (const scope of [main, side]) {
      const composer = scope.locator('form.agent-configuration');
      await expect(composer.locator('.composer-bottom')).toBeVisible();
      await expect(composer.locator('.cli-usage')).toBeVisible();
      await expect(composer.getByRole('button', { name: /^Choose (Codex|Claude Code|Cursor) model$/ })).toBeVisible();
    }
    await capture(app, '01-side-build-with-milo');

    // Its own runtime, chosen in its own composer; Main Chat keeps Codex.
    const chip = side.getByRole('button', { name: /^Choose (Codex|Claude Code|Cursor) model$/ });
    if ((await chip.getAttribute('aria-label')) !== 'Choose Claude Code model') {
      await chip.click();
      const p = page.getByRole('dialog', { name: 'Choose model' });
      await expect(p.getByRole('button', { name: 'OpenCode', exact: true })).toBeDisabled();
      await p.getByRole('button', { name: 'Claude Code', exact: true }).click();
      await expect(side.getByRole('button', { name: 'Choose Claude Code model', exact: true })).toBeVisible({ timeout: 20000 });
      for (let i = 0; i < 3 && (await p.isVisible().catch(() => false)); i++) await page.keyboard.press('Escape');
    }
    await expect(main.getByRole('button', { name: 'Choose Codex model', exact: true })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Side Chat panel' }).getByLabel('Side conversations')).toContainText('Side chat · Claude Code');

    // A suggestion fills the side draft only: nothing is sent.
    await side.getByRole('button', { name: 'What is the main agent doing right now?' }).click();
    await expect(side.getByLabel('Claude Code draft message')).toHaveValue('What is the main agent doing right now?');
    await expect(side.getByLabel('Claude Code draft message')).toBeFocused();
    expect(s.fakes.claudeState().log.filter((l) => l.startsWith('prompt:')).length).toBe(0);

    // Concurrent: the side turn streams and finishes while the main turn is still running.
    await side.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(side).toContainText('Claude stub reply.', { timeout: 30000 });
    await expect(main.getByRole('button', { name: 'Stop', exact: true }).first()).toBeVisible();
    expect(s.fakes.claudeState().log.join('\n')).toMatch(/sidecontext:Plan the token refresh for auth\.py/);
    await capture(app, '02-side-concurrent-reply');

    // Enforced read-only: asked to edit, Claude Code's write request is refused by Milo's approval
    // tool (no approval card, no file written), whatever the prompt says.
    await side.getByLabel('Claude Code draft message').fill('Please edit notes.md for me.');
    await side.getByRole('button', { name: 'Send', exact: true }).click();
    await expect.poll(() => s.fakes.claudeState().log.some((l) => l.startsWith('write-decision:')), { timeout: 30000 }).toBe(true);
    expect(s.fakes.claudeState().log.find((l) => l.startsWith('write-decision:'))).toBe('write-decision:deny');
    expect(existsSync(path.join(s.project, 'notes.md'))).toBe(false);
    await expect(side.getByRole('region', { name: 'Claude Code approval request' })).toHaveCount(0);
    // v0.10.6: Side Chat is not Plan mode. It asks first (manual) and has only read-only and web tools.
    expect(s.fakes.claudeState().log.filter((l) => l.startsWith('turn:')).every((l) => /--tools/.test(l) && /mode=manual/.test(l))).toBe(true);

    // Folded, it is a pill and the main chat has the room; opened again, everything is still there.
    const room = async () => (await main.boundingBox())!.width;
    const beside = await room();
    await page.getByRole('button', { name: 'Collapse panel' }).click();
    await expect(side).toBeHidden();
    await expect.poll(room).toBeGreaterThanOrEqual(beside);
    await page.getByRole('button', { name: 'Expand Side Chat' }).click();
    await expect(side).toContainText('Claude stub reply.');
    await expect.poll(room).toBe(beside);

    // Separate drafts: one in each composer, both kept across a restart.
    await expect(side).toContainText('Claude stub reply.', { timeout: 30000 });
    await main.getByLabel('Codex draft message').fill('Main draft stays here.');
    await side.getByLabel('Claude Code draft message').fill('Side draft stays here.');
    await page.waitForTimeout(800);
    await app.close();
    ({ app, page } = await s.start());
    const panel2 = page.getByRole('complementary', { name: 'Side Chat panel' });
    if (!(await panel2.isVisible().catch(() => false))) {
      await page.waitForTimeout(1500);
      if (!(await panel2.isVisible().catch(() => false))) await page.locator('.sidebar').getByText(/token refresh/i).first().click();
    }
    await expect(panel2).toBeVisible({ timeout: 15000 });
    await expect(panel2.getByLabel('Claude Code draft message')).toHaveValue('Side draft stays here.', { timeout: 15000 });
    await expect(page.locator('.chat-view').getByLabel('Codex draft message')).toHaveValue('Main draft stays here.');
    await capture(app, '03-side-after-restart');
  } finally {
    await app.close();
  }
});
