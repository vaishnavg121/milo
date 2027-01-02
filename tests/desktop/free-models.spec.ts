// Settings > AI & Agents > Free models: local programs, online services, and the user's word on a free plan.
// Ollama and OpenCode are stand-ins; no request leaves this computer.
import { expect, test } from '@playwright/test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, launch } from './helpers';
import { fakeOllama } from '../support/fakeOllama';
import { stubOpenCode } from '../support/openCodeStub';
import { openPage } from '../support/ui';

const shots = process.env.MILO_SHOTS;

test('free models: what runs here, what is online, and a paid-for key is never taken for a free one', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-free-'));
  const project = path.join(root, 'planner');
  await mkdir(project);
  const ollama = await fakeOllama([{ id: 'qwen3.5:9b' }, { id: 'old:7b', tools: false }], { context: 4096 });
  await fetch(`${ollama.origin}/v1/chat/completions`, { method: 'POST', body: JSON.stringify({ model: 'qwen3.5:9b', messages: [] }) }).then((r) => r.text());
  // Two free models from before: one is not in the public list any more, one costs money now.
  await mkdir(path.join(root, 'data'));
  const repo = new Repository(path.join(root, 'data', 'milo.sqlite3'));
  repo.saveSetting('free.known', { 'nvidia/old': { name: 'Old One', free: 'price' }, 'zai/dear': { name: 'Dear One', free: 'price' }, 'nvidia/same': { name: 'Same', free: 'price' } });
  repo.close();
  const list = path.join(root, 'models.json');
  await writeFile(list, JSON.stringify({ nvidia: { id: 'nvidia', name: 'NVIDIA', models: { same: { id: 'same', name: 'Same', cost: { input: 0, output: 0 } } } }, zai: { id: 'zai', name: 'Z.ai', models: { dear: { id: 'dear', name: 'Dear One', cost: { input: 1, output: 2 } } } } }));
  process.env.MILO_TEST_MODELS = list;
  const app = await launch(path.join(root, 'data'));
  delete process.env.MILO_TEST_MODELS;
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow, shell }, origin) => {
      BrowserWindow.getAllWindows()[0].setBounds({ width: 1400, height: 1080 });
      const g = globalThis as any;
      g.opened = [];
      shell.openExternal = async (url: string) => void g.opened.push(url);
      // A real Ollama or LM Studio on this computer stays out of the test.
      process.getBuiltinModule('node:fs/promises').statfs = async () => ({ bavail: 1e8, bsize: 4096 }) as never;
      // Milo's own code has the function by name: without this a nearly full disk here would fail the test.
      process.getBuiltinModule('node:module').syncBuiltinESMExports();
      const real = g.fetch;
      g.ollama = origin;
      g.fetch = (url: string, init: unknown) => real(String(url).replace('http://127.0.0.1:11434', g.ollama).replace('http://127.0.0.1:1234', 'http://127.0.0.1:9'), init);
    }, ollama.origin);
    await stubOpenCode(app, project, { installed: true, phase: 'disconnected' });
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.getByLabel('Settings sections').getByRole('button', { name: 'AI & Agents' }).click();
    await openPage(page, 'Free models');
    const part = page.locator('#free-models');
    await part.scrollIntoViewIfNeeded();
    await expect(part.getByText('Running, 2 models')).toBeVisible();
    await expect(part.getByText('Reads only 4,096 tokens at once: too little for an agent')).toBeVisible();
    await expect(part.getByText('Cannot use tools, so agents skip it')).toBeVisible();
    await expect(part.getByText(/cannot work with files and commands/)).toBeVisible();
    await expect(part.getByText('Not found. Install and start it, then check again.')).toBeVisible();
    // One click makes a copy that reads enough, and the hint is gone.
    await part.getByRole('button', { name: 'Set up qwen3.5:9b for agents' }).click();
    await expect(part.getByText('Reads 32,000 tokens at once')).toBeVisible();
    await expect(part.getByText(/cannot work with files and commands/)).toHaveCount(0);
    // Nothing is downloaded before the click, and the button says how much it is.
    ollama.state.hold = true;
    await part.getByRole('button', { name: 'Download Qwen 3.5 4B (3.4 GB)' }).click();
    await expect(part.getByText('Downloading Qwen 3.5 4B: 50%')).toBeVisible();
    if (shots) await part.screenshot({ path: path.join(shots, 'free-models-download.png') });
    await part.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(part.getByText(/^Stopped\./)).toBeVisible();
    ollama.state.hold = false;
    await part.getByRole('button', { name: 'Download Qwen 3.5 4B (3.4 GB)' }).click();
    await expect(part.getByText(/Qwen 3.5 4B is ready for agents/)).toBeVisible();
    await expect(part.getByText('qwen3.5:4b-64k')).toBeVisible();
    // Without OpenCode nothing claims to be connected, and nothing can be connected yet.
    await expect(part.getByRole('button', { name: /^Connect (NVIDIA|Groq)/ })).toHaveCount(0);
    if (shots) await part.screenshot({ path: path.join(shots, 'free-models-start.png') });

    await part.getByRole('button', { name: 'Connect OpenCode' }).click();
    await part.getByRole('button', { name: 'Connect Google AI Studio' }).click();
    await part.getByRole('button', { name: 'Sign in with Google' }).click();
    const plan = part.getByRole('switch', { name: /My Google AI Studio key is on the free plan/ });
    await expect(plan).toBeVisible({ timeout: 10_000 });
    await expect(plan).not.toBeChecked();
    await plan.click();
    await expect(plan).toBeChecked();
    // A service that lists its free models itself needs no such word.
    await part.getByRole('button', { name: 'Connect NVIDIA' }).click();
    await part.getByLabel('NVIDIA API key').fill('synthetic-key');
    await part.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(part.getByRole('button', { name: 'Change key for NVIDIA' })).toBeVisible();
    await expect(part.getByRole('switch', { name: /key is on the free plan/ })).toHaveCount(1);
    await part.locator('.free-source', { hasText: 'Groq' }).getByRole('button', { name: 'Get a key' }).click();
    expect(await app.evaluate(() => (globalThis as any).opened)).toEqual(['https://console.groq.com/keys']);
    if (shots) await part.screenshot({ path: path.join(shots, 'free-models-connected.png') });
    const saved = () => page.evaluate(async () => (await (window as any).milo.invoke('free.view', {})).value.plans);
    expect(await saved()).toEqual(['google']);
    await plan.click();
    await expect(plan).not.toBeChecked();
    expect(await saved()).toEqual([]);

    // A service that is switched off shows no key and counts as nothing. New services start that way.
    const services = () => page.evaluate(async () => (await (window as any).milo.invoke('free.view', {})).value.on);
    await expect(part.getByRole('switch', { name: 'Use Agnes' })).not.toBeChecked();
    await expect(part.getByRole('switch', { name: 'Use FreeAI' })).not.toBeChecked();
    expect(await services()).toContain('nvidia');
    await part.getByRole('switch', { name: 'Use NVIDIA' }).click();
    await expect(part.getByRole('switch', { name: 'Use NVIDIA' })).not.toBeChecked();
    await expect(part.getByRole('button', { name: 'Change key for NVIDIA' })).toHaveCount(0);
    expect(await services()).not.toContain('nvidia');
    await part.getByRole('switch', { name: 'Use NVIDIA' }).click();
    await expect(part.getByRole('button', { name: 'Change key for NVIDIA' })).toBeVisible();

    // The public list says which free models are gone or cost money now. It is told until it was read.
    await part.getByRole('button', { name: 'Are they still free?' }).click();
    const news = part.locator('.free-news');
    await expect(news).toContainText('Old One from NVIDIA does not exist any more.');
    await expect(news).toContainText('Dear One from Z.ai costs money now, so Milo does not use it as a free model.');
    await expect(news.getByRole('listitem')).toHaveCount(2);
    if (shots) await page.screenshot({ path: path.join(shots, 'free-models-news.png') });
    await news.getByRole('button', { name: 'OK' }).click();
    await expect(news).toHaveCount(0);
  } finally {
    await closeMilo(app);
    await ollama.close();
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});

test('Chat lists the free models by service, with what each is good at, who sees it and when a limit ends', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-free-list-'));
  const project = path.join(root, 'planner');
  await mkdir(project);
  const app = await launch(path.join(root, 'data'));
  try {
    const page = await app.firstWindow();
    await stubOpenCode(app, project, { installed: true, phase: 'ready' });
    await app.evaluate(() => {
      (globalThis as any).oc.free = [
        ['opencode', 'deepseek-v4.1-flash-free', null],
        ['nvidia', 'moonshotai/kimi-k3.1-pro', new Date(Date.now() + 3_600_000).toISOString()],
        ['nvidia', 'someone/new', new Date(Date.now() + 3_600_000).toISOString()],
      ];
      (globalThis as any).oc.refresh();
    });
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    const free = picker.getByRole('group', { name: 'Free models', exact: true });
    await expect(free.getByRole('button', { name: 'NVIDIA' })).toContainText('Its free limit is used up until');
    await free.getByRole('button', { name: 'OpenCode Zen' }).click();
    await expect(picker.getByRole('option')).toHaveCount(1);
    await expect(picker).toContainText('Good at:');
    await picker.getByRole('button', { name: 'Back', exact: true }).click();
    await free.getByRole('button', { name: 'NVIDIA' }).click();
    await expect(picker.getByRole('option')).toHaveCount(2);
    await expect(picker).toContainText('Its free limit is used up until');
    await expect(picker).toContainText('May learn');
    await expect(picker).not.toContainText('Not on Milo’s list');
    if (shots) await page.screenshot({ path: path.join(shots, 'free-list.png') });
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});
