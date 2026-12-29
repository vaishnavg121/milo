// Settings > AI & Agents > Free models > Connect all: every free service in one place.
// OpenCode and the services are stand-ins; no key is real and no request leaves this computer.
import { expect, test } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, launch } from './helpers';
import { openCodeCalls, stubOpenCode } from '../support/openCodeStub';
import { openPage } from '../support/ui';

const shots = process.env.MILO_SHOTS;
const ACCOUNT = '1234567890abcdef1234567890abcdef';

test('all free services in one place: keys pasted at once are sorted, tried and connected', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-connect-free-'));
  const project = path.join(root, 'planner');
  await mkdir(project);
  const app = await launch(path.join(root, 'data'));
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow, shell }) => {
      BrowserWindow.getAllWindows()[0].setBounds({ width: 1280, height: 960 });
      const g = globalThis as any;
      g.opened = [];
      shell.openExternal = async (url: string) => void g.opened.push(url);
    });
    await stubOpenCode(app, project, { installed: true, phase: 'disconnected' });
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.getByLabel('Settings sections').getByRole('button', { name: 'AI & Agents' }).click();
    await openPage(page, 'Free models');
    await page.locator('#free-models').getByRole('button', { name: 'Connect all', exact: true }).click();
    const all = page.getByRole('dialog', { name: 'Connect all free services' });
    const row = (name: string) => all.getByRole('listitem').filter({ has: page.getByRole('heading', { name: new RegExp(`^${name}`) }) });
    const box = all.getByLabel('Your keys');
    // OpenCode starts by itself, and the services are asked for one after another.
    await expect(box).toBeEnabled({ timeout: 10_000 });
    expect(await openCodeCalls(app)).toContain('connect');
    await expect(all.getByRole('listitem')).toHaveCount(9);
    await expect(all.getByRole('status').filter({ hasText: 'of 9 connected' })).toHaveText('0 of 9 connected');
    const middle = await all.evaluate((d) => { const r = d.getBoundingClientRect(); return [Math.round(r.left), Math.round(innerWidth - r.right)]; });
    expect(Math.abs(middle[0] - middle[1]), 'the window is in the middle').toBeLessThan(20);
    if (shots) await page.screenshot({ path: path.join(shots, 'connect-free-start.png') });
    await all.getByRole('button', { name: /^Open NVIDIA’s key page/ }).click();
    expect(await app.evaluate(() => (globalThis as any).opened.length)).toBe(1);

    // Each open service says what to do on its page.
    await expect(all.locator('.connect-free-steps')).toHaveCount(9);
    await expect(row('Kilo')).toContainText('copy what starts with kilo_pat_');

    // Several keys in one go: each to its own service, one refused, one that Milo cannot place.
    await app.evaluate(() => void ((globalThis as any).oc.says = { groq: 'refused' }));
    await box.fill(`nvapi-${'a'.repeat(64)}\ngsk_${'b'.repeat(52)}\n${'Zz9'.repeat(16)}`);
    await all.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(row('NVIDIA')).toContainText('Connected');
    await expect(row('Groq')).toContainText('does not know this key');
    await expect(box).toHaveValue('');
    await expect(all).not.toContainText('Zz9'.repeat(16));
    await all.getByLabel(/^Which service is/).selectOption('agnes');
    await expect(row('Agnes')).toContainText('Connected');

    // Cloudflare needs an account number too.
    await box.fill(`CLOUDFLARE_API_TOKEN=${'c1'.repeat(20)}`);
    await all.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(row('Cloudflare')).toContainText('number of your Cloudflare account');
    if (shots) await page.screenshot({ path: path.join(shots, 'connect-free-middle.png') });
    await all.getByLabel('Cloudflare account number').fill(ACCOUNT);
    await all.getByRole('button', { name: 'Go on' }).click();
    await expect(row('Cloudflare')).toContainText('Connected');

    // OpenRouter connects without a key to copy, and what is not wanted is skipped.
    await row('OpenRouter').getByRole('button', { name: 'Sign in' }).click();
    await expect(row('OpenRouter')).toContainText('Say yes on OpenRouter’s page');
    await expect(row('OpenRouter')).toContainText('Connected');
    await row('Z.ai').getByRole('button', { name: 'Skip Z.ai' }).click();
    await expect(row('Z.ai')).toContainText('Skipped');
    await expect(all.getByRole('button', { name: /^Open Kilo/ })).toBeVisible();
    await expect(all.getByRole('status').filter({ hasText: 'of 9 connected' })).toHaveText('4 of 9 connected');

    const plan = all.getByRole('switch', { name: /are on their free plans/ });
    await expect(plan).not.toBeChecked();
    await plan.click();
    await expect(plan).toBeChecked();
    expect(await page.evaluate(async () => (await (window as any).milo.invoke('free.view', {})).value.plans)).toContain('google');
    if (shots) await page.screenshot({ path: path.join(shots, 'connect-free-end.png') });
    // Nothing reaches past the edge, also in a small window.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 800, height: 700 }));
    await expect.poll(() => all.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
    if (shots) await page.screenshot({ path: path.join(shots, 'connect-free-small.png') });
    const keys = (await openCodeCalls(app)).filter((c) => c.startsWith('free:'));
    expect(keys.map((k) => k.split(':')[1])).toEqual(['nvidia', 'groq', 'agnes', 'cloudflare-workers-ai', 'cloudflare-workers-ai']);
    expect(keys.at(-1)).toMatch(new RegExp(`:${ACCOUNT}$`));
    await all.getByRole('button', { name: 'Done' }).click();
    await expect(all).toHaveCount(0);
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});

test('the model picker leads straight to it', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-connect-free-'));
  const project = path.join(root, 'planner');
  await mkdir(project);
  const app = await launch(path.join(root, 'data'));
  try {
    const page = await app.firstWindow();
    await stubOpenCode(app, project, { installed: true, phase: 'ready' });
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    await page.getByRole('button', { name: 'Free models', exact: true }).click();
    await page.getByRole('button', { name: 'Connect free models' }).click();
    const all = page.getByRole('dialog', { name: 'Connect all free services' });
    await expect(all).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(all).toHaveCount(0);
    // It comes only when asked for, not each time the settings open.
    await expect(page.locator('#free-models')).toBeVisible();
    await openPage(page, 'Free models').catch(() => {});
    await expect(all).toHaveCount(0);
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});
