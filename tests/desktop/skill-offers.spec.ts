// Skills that Milo offers by itself: while a message is written, when the user asks for one, in the plan of a routine,
// and for a wish after the yes. The CLIs, skills.sh and GitHub are stand-ins.
import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { SkillService } from '../../src/main/skillService';
import type { AutoRun } from '../../src/shared/auto';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { skillSites, standIn } from '../support/skillSites';

const shots = process.env.MILO_SHOTS;
async function milo(name: string, prepare: (repo: Repository, project: string, data: string) => Promise<void> | void, use: (m: { app: ElectronApplication; page: Page; shot: (name: string) => Promise<void>; received: () => string }) => Promise<void>) {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-offers-'));
  const [data, project] = [path.join(root, 'data'), path.join(root, name)];
  await mkdir(project, { recursive: true });
  await mkdir(data, { recursive: true });
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  await prepare(repo, project, data);
  repo.close();
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true }));
  const env = { ...fakeCliEnvironment(environment(data), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
    await standIn(app);
    await use({
      app, page,
      shot: async (n) => void (shots && (await page.waitForTimeout(600), await page.screenshot({ path: path.join(shots, `${n}.png`) }))),
      received: () => { try { return readFileSync(path.join(fakes.codexDir, 'last-input.txt'), 'utf8'); } catch { return ''; } },
    });
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
}
const conversation = (repo: Repository, title: string, project: string, mode: string) => {
  const { id } = repo.createChat(title);
  repo.addRuntimeMessage(id, 'user', 'About marks', { runtime: 'codex' });
  for (const [k, v] of [['runtime', 'codex'], ['activeRuntime', 'codex'], ['mode', mode], ['project', { kind: 'folder', path: project }]] as const) repo.saveSetting(`chat.${k}/${id}`, v);
  return id;
};

test('Work: a kind of work is offered by itself, and “Find me a skill for …” opens the window instead of asking the agent', async () => {
  test.setTimeout(80_000);
  await milo('marks', (repo, project) => void conversation(repo, 'Marks page', project, 'work'), async ({ page, shot, received }) => {
    await page.locator('.sidebar').getByText('Marks page').first().click();
    const box = page.getByRole('textbox', { name: /draft message/ });
    const button = page.getByRole('button', { name: /^Skills for this conversation/ });
    const dialog = page.getByRole('dialog', { name: 'Skills for this conversation' });
    await box.fill('Rename the first column');
    await expect(button).toHaveAccessibleName('Skills for this conversation: 0 on');
    await box.fill('Draw a chart of the marks of Dana');
    await expect(button).toHaveAccessibleName(/Look for skills: data visualization/, { timeout: 10_000 });
    await expect(button).toContainText('Skills for data visualization?');
    await shot('offer-work');
    await button.click();
    await expect(dialog.getByLabel('Kind of work')).toHaveValue('data visualization');
    await expect(dialog.getByRole('region', { name: 'From the internet' })).toContainText('chart-lab/skills', { timeout: 10_000 });
    await page.keyboard.press('Escape');
    // Said once.
    await expect(button).toHaveAccessibleName('Skills for this conversation: 0 on');
    await expect(box).toHaveValue('Draw a chart of the marks of Dana');

    for (const [say, words, found] of [['Find me a skill for receipt design', 'receipt design', 'receipt-look'], ['Is there a skill for data visualization?', 'data visualization', 'chart-care']]) {
      await box.fill(say);
      if (words === 'receipt design') await box.press('Enter');
      else await page.getByRole('button', { name: /^Send/ }).first().click();
      await expect(dialog.getByLabel('Kind of work')).toHaveValue(words);
      await expect(dialog.getByRole('region', { name: 'From the internet' })).toContainText(found, { timeout: 10_000 });
      await shot(`offer-asked-${found}`);
      await page.keyboard.press('Escape');
      await expect(box).toHaveValue('');
    }
    await expect(page.locator('.message').filter({ hasText: /skill for/ })).toHaveCount(0);
    expect(received()).not.toContain('skill for');
  });
});

test('a routine chooses its skills once, shows them with the plan, and gives them to its runs', async () => {
  test.setTimeout(120_000);
  await milo('prices', () => {}, async ({ page, shot, received }) => {
    const main = page.locator('.routines-page');
    await page.getByRole('button', { name: 'Routines', exact: true }).click();
    await main.getByLabel('What should Milo do again and again?').fill('A price list with skills every Friday');
    await main.getByRole('combobox', { name: 'Models' }).selectOption('paid');
    await main.getByRole('button', { name: 'Plan it with me' }).click();
    await main.getByRole('button', { name: 'Use your suggestions for the rest' }).click({ timeout: 30_000 });
    const list = main.locator('.plan-skill-list');
    await expect(list.getByRole('switch', { name: 'Use receipt-look' })).toBeChecked({ timeout: 60_000 });
    await expect(list).toContainText('The prices line up, so the list reads at a glance.');
    await expect(list).toContainText('For “Write the list”');
    await list.scrollIntoViewIfNeeded();
    await shot('offer-routine');
    await list.getByRole('button', { name: 'Read receipt-look' }).click();
    await expect(page.getByRole('dialog', { name: 'receipt-look' })).toContainText('RECEIPT GUIDE');
    await page.keyboard.press('Escape');
    await main.getByRole('button', { name: 'This is right' }).click();
    await main.getByRole('button', { name: 'Trial run' }).click();
    await expect(main.getByRole('region', { name: 'What it did' }).getByRole('listitem').first()).toContainText('Done', { timeout: 60_000 });
    void received;
    await main.locator('.routine-plan summary').first().click();
    await expect(list).toContainText('Approved before, from paper-studio/skills');
  });
});

test('Milo mode: a skill for a wish after the yes waits for the user’s word, and the work does not', async () => {
  test.setTimeout(80_000);
  await milo('bill', async (repo, project, data) => {
    const id = conversation(repo, 'Bill splitter', project, 'auto');
    const skills = new SkillService(repo, { root: path.join(data, 'skills'), home: null, fetch: skillSites().fetch as never });
    const found = (await skills.search(['receipt design'], [])).offers.find((o) => o.id === 'receipt-look')!;
    const got = await skills.propose(id, 'receipt-look');
    const { parts: _parts, ...skill } = found;
    const at = new Date().toISOString();
    const step = (sid: string, title: string, status: string, more = {}) => ({ id: sid, title, goal: `${title}.`, difficulty: 'normal', checks: [], kind: 'build', part: 'build', replanned: 0, status, attempts: [], verdict: '', after: [], ...more });
    repo.saveSetting('auto.runs', [id]);
    repo.saveSetting(`auto.run/${id}`, {
      version: 1, chatId: id, statement: 'Split a bill', options: { installs: false, discuss: true, findSkills: true }, accounts: {}, excluded: [], status: 'paused', note: 'You paused it.', until: null, phase: 'work', startedAt: at, updatedAt: at,
      lead: null, summary: 'A bill splitter.', assumptions: [], howToRun: '', approved: true, current: 'b', prompt: '', feedback: [], instructions: [], notices: [], finalRounds: 0, turns: 0, issues: [], log: [],
      steps: [step('a', 'The page', 'done'), step('b', 'The printed receipt', 'waiting', { skills: ['receipt-look'] })],
      skills: [{ ...skill, ...got, why: 'You want it to look like a printed receipt.', on: false, scripts: false, fresh: true }],
    } as unknown as AutoRun);
  }, async ({ page, shot }) => {
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await page.locator('.sidebar').getByText('Bill splitter').first().click();
    const asks = page.getByRole('region', { name: 'Skills that wait for your yes' });
    await expect(asks).toContainText('A skill for “The printed receipt”: receipt-look', { timeout: 20_000 });
    await expect(asks).toContainText('The work goes on without it until you say yes.');
    await shot('offer-fresh');
    await asks.getByRole('button', { name: 'Read receipt-look' }).click();
    await expect(page.getByRole('dialog', { name: 'receipt-look' })).toContainText('RECEIPT GUIDE');
    await page.keyboard.press('Escape');
    await asks.getByRole('button', { name: 'Use it' }).click();
    await expect(asks).toHaveCount(0);
    const run = (await page.evaluate(async () => (window as any).milo.invoke('auto.state', { chatId: (await (window as any).milo.invoke('snapshot', undefined)).value.chats.find((c: { title: string }) => c.title === 'Bill splitter').id }))).value.run as AutoRun;
    expect(run.skills!.map((s) => [s.on, s.origin, s.fresh])).toEqual([[true, 'approved', undefined]]);
  });
});
