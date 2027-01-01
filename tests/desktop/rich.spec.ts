// An answer with an example to change, a graph and a quiz, as the person sees and uses it.
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { TAUGHT } from '../support/richAnswer';
import { closeMilo, environment } from './helpers';

const shots = process.env.MILO_SHOTS;
test('an answer holds an example with values to change, a graph that can be read and a quiz', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-rich-')), data = path.join(root, 'data');
  const env = environment(data);
  let app = await electron.launch({ args: ['.'], env });
  let page = await app.firstWindow();
  await expect(page.locator('.sidebar')).toBeVisible();
  await closeMilo(app);
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const { id } = repo.createChat('Bonds');
  repo.addRuntimeMessage(id, 'user', 'Explain what a bond is worth.', { runtime: 'codex' });
  repo.addRuntimeMessage(id, 'assistant', TAUGHT, { runtime: 'codex' });
  repo.close();
  app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  page = await app.firstWindow();
  const faults: string[] = [];
  page.on('pageerror', (e) => faults.push(e.message));
  const shot = async (l: ReturnType<typeof page.locator>, name: string) => void (shots && (await l.scrollIntoViewIfNeeded(), await page.waitForTimeout(350), await l.screenshot({ path: path.join(shots, `${name}.png`) })));
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 940 }));
    await page.locator('.sidebar-chat-row').filter({ hasText: 'Bonds' }).getByRole('button').first().click();
    const example = page.getByRole('region', { name: 'What is this bond worth today?' });
    const worth = example.locator('dd').nth(1);
    await expect(worth).toHaveText('€1,081.11');
    await shot(example, 'rich-example');
    const line = example.locator('.rich-line.series-1'), before = await line.getAttribute('d');
    await example.getByLabel('Years, as a number').fill('20');
    await expect(worth).toHaveText('€1,135.90');
    expect(await line.getAttribute('d')).not.toBe(before);
    await example.getByRole('slider', { name: 'Market interest' }).press('End');
    await expect(example.getByLabel('Market interest, as a number')).toHaveValue('15');
    await expect(worth).toHaveText('€374.07');
    // More than is allowed stays at the most, and leaving the field shows what counts.
    await example.getByLabel('Years, as a number').fill('900');
    await example.getByLabel('Years, as a number').blur();
    await expect(example.getByLabel('Years, as a number')).toHaveValue('30');
    await example.getByRole('button', { name: 'Back to the first values' }).click();
    await expect(worth).toHaveText('€1,081.11');

    const graph = page.getByRole('region', { name: 'Loss when the market interest rises by one point' });
    const plot = graph.getByRole('img');
    await plot.scrollIntoViewIfNeeded();
    await plot.hover({ position: { x: 300, y: 90 } });
    await expect(graph.locator('.rich-tip')).toContainText('Pays 2%');
    await shot(graph, 'rich-graph');
    await plot.focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowRight');
    await expect(graph.locator('.rich-tip')).toBeVisible();
    await graph.getByRole('button', { name: 'Show the numbers' }).click();
    await expect(graph.getByRole('cell', { name: '18.9' })).toBeVisible();
    await graph.getByRole('button', { name: 'Show the graph' }).click();
    await graph.getByRole('button', { name: 'Large' }).click();
    const large = page.getByRole('dialog', { name: 'Loss when the market interest rises by one point' });
    await expect(large.getByRole('img')).toHaveAttribute('height', '460');
    if (shots) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(shots, 'rich-large.png') }); }
    await page.keyboard.press('Escape');
    await expect(large).toHaveCount(0);

    const quiz = page.getByRole('region', { name: 'Test yourself' });
    await quiz.getByRole('button', { name: 'It rises' }).click();
    await expect(quiz.getByText('Not quite.')).toBeVisible();
    await expect(quiz.getByText('Its later payments are discounted more.')).toBeVisible();
    await shot(quiz, 'rich-quiz');
    await quiz.getByRole('button', { name: 'Next question' }).click();
    await expect(quiz).toContainText('What is $1000 in two years');
    await quiz.getByLabel('Your answer').fill('907');
    await quiz.getByRole('button', { name: 'Check', exact: true }).click();
    await expect(quiz.getByText('Right.')).toBeVisible();
    await quiz.getByRole('button', { name: 'See the result' }).click();
    await expect(quiz).toContainText('1 of 2 right');
    await shot(quiz, 'rich-result');
    await quiz.getByRole('button', { name: 'Try it again' }).click();
    await expect(quiz.getByText('Question 1 of 2')).toBeVisible();

    // What a free model really wrote: an input with a few values to choose from, and a bracket forgotten.
    const real = page.getByRole('region', { name: 'Bond Duration Calculator' });
    await expect(real.locator('dd').nth(6)).toHaveText('7.7217');
    await real.getByRole('group', { name: 'Coupons per year' }).getByRole('button', { name: 'Semi-annual' }).click();
    await expect(real.locator('dd').nth(6)).toHaveText('7.7946');
    await shot(real, 'rich-real');

    await expect(page.getByText('The model wrote an example that Milo cannot draw.')).toBeVisible();
    // Nothing is wider than the answer.
    expect(await page.locator('.history-scroll').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    if (shots) {
      await page.evaluate(() => window.milo.invoke('preferences.update', { themeStudio: { version: 4, base: 'light', palette: 'milo', accentMode: 'single', colors: ['#3a8f5c', '#3a8f5c', '#3a8f5c'], glass: 'off' } }));
      await page.reload();
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 1500 }));
      await page.locator('.sidebar-chat-row').filter({ hasText: 'Bonds' }).getByRole('button').first().click();
      await shot(example, 'rich-example-light');
      await shot(quiz, 'rich-quiz-light');
    }
    expect(faults).toEqual([]);
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
