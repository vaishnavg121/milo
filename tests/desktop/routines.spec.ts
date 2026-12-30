// Routines through Milo's real main process and window: the wish, the questions, the plan, a trial, a change by words,
// and a run at its time. The agents are stand-ins.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const shots = process.env.MILO_SHOTS;

test('a routine is planned with a few answers, tried once, changed by saying so, and runs at its time', async () => {
  test.setTimeout(150_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-routines-'));
  const notes = path.join(root, 'lecture notes');
  await mkdir(notes, { recursive: true });
  await writeFile(path.join(notes, 'Processes.md'), '# Processes\n');
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [], autoDelay: 250 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: [process.env.MILO_TEST_APP || '.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  const page: Page = await app.firstWindow();
  const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `routine-${name}.png`) })));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await app.evaluate(({ BrowserWindow, dialog }, folder) => {
      BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 900 });
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, notes);
    const main = page.locator('.routines-page');
    await page.getByRole('button', { name: 'Routines', exact: true }).click();
    await expect(main.getByRole('heading', { name: 'Routines' })).toBeVisible();
    await shot('1-start');
    await main.getByLabel('What should Milo do again and again?').fill('Three practice questions from my notes every weekday, ready by 18:00');
    await main.getByRole('combobox', { name: 'Models' }).selectOption('paid');
    await main.getByRole('button', { name: 'Plan it with me' }).click();

    // Two or three questions at a time, each with a suggestion.
    const talk = main.getByRole('region', { name: 'Planning' });
    await expect(talk.getByRole('group', { name: 'Which subjects should they be about?' })).toBeVisible({ timeout: 30_000 });
    await expect(talk.locator('fieldset')).toHaveCount(3);
    const files = main.getByRole('region', { name: 'Your files' });
    await expect(files).toContainText('It needs your lecture notes');
    await files.getByRole('button', { name: 'Choose the folder' }).click();
    await expect(files).toContainText('Your files: lecture notes');
    await shot('2-questions');
    await expect(talk.getByRole('button', { name: 'Go on' })).toBeDisabled();
    await talk.getByRole('radio', { name: 'Only operating systems' }).check();
    await talk.getByRole('button', { name: 'Use your suggestions for the rest' }).click();

    // One page with everything, and nothing runs before the yes.
    const yes = main.getByRole('button', { name: 'This is right' });
    await expect(yes).toBeVisible({ timeout: 30_000 });
    await expect(main.getByRole('switch', { name: 'This routine is on' })).toHaveCount(0);
    await expect(main.locator('.routine-folders code')).toContainText('lecture notes');
    await main.getByRole('combobox', { name: 'A missed time', exact: true }).selectOption('ask');
    await shot('3-plan');
    await yes.click();
    await main.getByRole('button', { name: 'Trial run' }).click();
    const did = main.getByRole('region', { name: 'What it did' });
    await expect(did.getByRole('listitem').first()).toContainText('Done', { timeout: 60_000 });
    await shot('4-trial');
    await did.getByRole('button', { name: /^Read questions\.md/ }).click();
    await expect(page.getByRole('dialog')).toContainText('What does a scheduler decide?');
    await shot('5-read');
    await page.keyboard.press('Escape');
    const own = path.join(root, 'data', 'Documents', 'Milo Routines', 'Practice questions');
    expect(existsSync(path.join(own, 'input', 'lecture notes', 'Processes.md'))).toBe(true);
    expect(readdirSync(path.join(own, 'results'))).toHaveLength(1);
    // Its conversations stay out of the list of chats.
    await expect(page.locator('.sidebar').getByText('Practice questions')).toHaveCount(0);

    // Changed by saying so: shown first.
    await main.getByLabel('Change it in your own words').fill('Not on Fridays please');
    await main.locator('.routine-say').getByRole('button', { name: 'Send' }).click();
    await expect(main.locator('.routine-change')).toContainText('on Monday, Tuesday, Wednesday and Thursday', { timeout: 30_000 });
    await shot('6-change');
    await main.getByRole('button', { name: 'Yes, from the next run on' }).click();
    await expect(main.locator('.routine-change')).toHaveCount(0);

    // At its time, a minute from now, without anybody doing anything.
    await main.getByRole('switch', { name: 'This routine is on' }).check();
    const id = await page.evaluate(async () => {
      const milo = (window as any).milo;
      const r = (await milo.invoke('routines.view', undefined)).value.routines[0];
      const at = new Date(Date.now() + 60_000);
      const time = { mode: 'start', times: [`${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`], repeat: 'week', days: [1, 2, 3, 4, 5, 6, 7], pauses: [] };
      const done = await milo.invoke('routines.set', { id: r.id, time });
      if (!done.ok) throw Error(done.error);
      return r.id as string;
    });
    expect(id).toBeTruthy();
    await expect(did.getByRole('listitem')).toHaveCount(2, { timeout: 90_000 });
    await expect(did.getByRole('listitem').first()).toContainText('Done', { timeout: 40_000 });
    await did.getByRole('button', { name: 'How it was made' }).first().click();
    await expect(page.getByRole('region', { name: 'Milo at work' })).toContainText('The result is ready.', { timeout: 15_000 });
    await shot('7-how');
    await page.getByRole('button', { name: 'Routines', exact: true }).click();
    await main.getByRole('switch', { name: 'Start Milo together with Windows' }).check();
    await shot('8-list');
    await main.getByRole('button', { name: 'Open Practice questions' }).click();
    await main.getByRole('button', { name: 'Remove this routine' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Remove it' }).click();
    await expect(main.getByRole('list', { name: 'Your routines' })).toHaveCount(0);
    expect(readdirSync(path.join(own, 'results'))).toHaveLength(2);
    expect(errors).toEqual([]);
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
