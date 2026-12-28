// Live task list across Codex, Claude Code, no-plan actions, stop, failure, quick reply, and chat switching. Stand-ins only.
import { expect, test, _electron as electron } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

test('live task list updates in place, folds when done, settles on stop/failure, and persists', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-tasklist-'));
  await mkdir(path.join(root, 'data'));
  const shots = process.env.MILO_TASK_SHOTS ? path.resolve('artifacts/local/a29-shots') : '';
  if (shots) await mkdir(shots, { recursive: true });

  const repo = new Repository(path.join(root, 'data', 'milo.sqlite3'));
  const codexChat = repo.createChat('Codex task list');
  repo.saveSetting(`chat.runtime/${codexChat.id}`, 'codex');
  repo.saveSetting(`chat.mode/${codexChat.id}`, 'chat');
  const otherChat = repo.createChat('Other chat');
  repo.saveSetting(`chat.runtime/${otherChat.id}`, 'codex');
  const claudeChat = repo.createChat('Claude task tools');
  repo.saveSetting(`chat.runtime/${claudeChat.id}`, 'claude-code');
  repo.saveSetting(`chat.mode/${claudeChat.id}`, 'work');
  repo.close();

  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: [], loggedIn: true }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1280, height: 860 });

    // 1. Codex normal + changed plan
    await page.getByRole('button', { name: /^Codex task list/ }).first().click();
    const box = page.getByLabel('Codex draft message');
    await expect(box).toBeVisible({ timeout: 20_000 });
    const send = page.getByRole('button', { name: 'Send', exact: true });
    await box.fill('task plan');
    await expect(send).toBeEnabled({ timeout: 20_000 });
    await box.press('Enter');

    const liveList = page.locator('.task-list.is-live').first();
    await expect(liveList).toBeVisible({ timeout: 20_000 });
    await expect(liveList).toHaveAttribute('open', '');
    await expect(liveList.locator('.task-list-count')).toContainText(/1 of 4|2 of 3/);
    if (shots) await page.screenshot({ path: path.join(shots, 'task-list-live-dark.png') });
    // Verify it updates in place without duplicating the checklist.
    await expect(liveList.locator('.task-list-count')).toContainText('2 of 3', { timeout: 10_000 });
    await expect(page.locator('.task-list.is-live')).toHaveCount(1);

    // Once finished, the checklist folds automatically to one line and can be reopened.
    const doneList = page.locator('.message .task-list').first();
    await expect(doneList).toBeVisible({ timeout: 20_000 });
    await expect(doneList).not.toHaveAttribute('open', '');
    await expect(doneList.locator('.task-list-count')).toContainText('3 of 3');
    await expect(doneList.locator('.task-list-current')).toContainText('All done');
    await expect(doneList.locator('.task-list-time')).toBeVisible();
    await doneList.locator('summary').click();
    await expect(doneList).toHaveAttribute('open', '');
    await expect(doneList.locator('.task-checklist li')).toHaveCount(3);
    if (shots) {
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(shots, 'task-list-done-open-dark.png'), animations: 'disabled' });
    }

    // 2. No-plan actions reply -> "Steps so far" with grouped reads + test command
    await box.fill('task actions');
    await box.press('Enter');
    const actionList = page.locator('.message .task-list').nth(1);
    await expect(actionList).toBeVisible({ timeout: 20_000 });
    await expect(actionList.locator('.task-list-title')).toHaveText('Steps so far');
    await actionList.locator('summary').click();
    await expect(actionList).toContainText('Reads 2 files');
    await expect(actionList).toContainText('Runs the tests');

    // 3. Stopped reply -> in_progress becomes stopped (never spinning, never completed)
    await box.fill('task stop');
    await box.press('Enter');
    const stopLive = page.locator('.task-list.is-live').first();
    await expect(stopLive).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    const stoppedList = page.locator('.message .task-list.is-stopped').first();
    await expect(stoppedList).toBeVisible({ timeout: 20_000 });
    await expect(stoppedList.locator('.task-list-count')).toContainText('1 stopped');
    await stoppedList.locator('summary').click();
    await expect(stoppedList.locator('li[data-status="stopped"]')).toHaveCount(1);
    await expect(stoppedList.locator('li[data-status="in_progress"]')).toHaveCount(0);

    // 4. Failed reply -> in_progress becomes failed (never spinning, never completed)
    await box.fill('task fail');
    await box.press('Enter');
    const failedList = page.locator('.message .task-list.has-failed').first();
    await expect(failedList).toBeVisible({ timeout: 20_000 });
    await expect(failedList.locator('.task-list-count')).toContainText('1 failed');
    const errDialog = page.getByRole('dialog', { name: 'Codex error' });
    if (await errDialog.isVisible().catch(() => false)) {
      await page.keyboard.press('Escape');
      await expect(errDialog).toBeHidden({ timeout: 5_000 }).catch(() => {});
    }
    await failedList.locator('summary').click();
    await expect(failedList.locator('li[data-status="failed"]')).toHaveCount(1);
    await expect(failedList.locator('li[data-status="in_progress"]')).toHaveCount(0);

    // 5. Quick reply -> no task list added
    const countBefore = await page.locator('.message .task-list').count();
    await box.fill('just say hi');
    await box.press('Enter');
    await expect(page.getByText('Done with the request.').first()).toBeVisible({ timeout: 20_000 });
    expect(await page.locator('.message .task-list').count()).toBe(countBefore);

    // 6. Switch away and back -> saved task lists are still there
    await page.getByRole('button', { name: /^Other chat/ }).first().click();
    await page.getByRole('button', { name: /^Codex task list/ }).first().click();
    await expect(page.locator('.message .task-list')).toHaveCount(countBefore, { timeout: 20_000 });

    // 7. Claude Code TaskCreate/TaskUpdate tools
    await page.getByRole('button', { name: /^Claude task tools/ }).first().click();
    const claudeBox = page.getByLabel('Claude Code draft message');
    await expect(claudeBox).toBeVisible({ timeout: 20_000 });
    await claudeBox.fill('task tools');
    await expect(send).toBeEnabled({ timeout: 20_000 });
    await claudeBox.press('Enter');
    const claudeDone = page.locator('.message .task-list').first();
    await expect(claudeDone).toBeVisible({ timeout: 20_000 });
    await expect(claudeDone.locator('.task-list-count')).toContainText('2 of 2');

    // 8. Capture real light-mode screenshot of all saved checklists
    if (shots) {
      await page.getByRole('button', { name: /^Settings/ }).first().click();
      await page.getByRole('button', { name: 'Appearance', exact: true }).click();
      await page.getByRole('button', { name: 'Light', exact: true }).click();
      await page.getByRole('button', { name: /^Codex task list/ }).first().click();
      await page.locator('.message .task-list').first().locator('summary').click();
      await page.locator('.message .task-list.has-failed').first().locator('summary').click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(shots, 'task-list-all-light.png'), animations: 'disabled' });
    }
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
