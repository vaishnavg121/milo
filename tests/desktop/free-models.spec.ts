// Settings > AI & Agents > Free models: local programs, online services, and the user's word on a free plan.
// Ollama and OpenCode are stand-ins; no request leaves this computer.
import { expect, test } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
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
  const app = await launch(path.join(root, 'data'));
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow, shell }, origin) => {
      BrowserWindow.getAllWindows()[0].setBounds({ width: 1400, height: 1080 });
      const g = globalThis as any;
      g.opened = [];
      shell.openExternal = async (url: string) => void g.opened.push(url);
      // A real Ollama or LM Studio on this computer stays out of the test.
      process.getBuiltinModule('node:fs/promises').statfs = async () => ({ bavail: 1e8, bsize: 4096 }) as never;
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
    await expect(part.getByRole('switch')).toHaveCount(1);
    await part.locator('.free-source', { hasText: 'Groq' }).getByRole('button', { name: 'Get a key' }).click();
    expect(await app.evaluate(() => (globalThis as any).opened)).toEqual(['https://console.groq.com/keys']);
    if (shots) await part.screenshot({ path: path.join(shots, 'free-models-connected.png') });
    const saved = () => page.evaluate(async () => (await (window as any).milo.invoke('free.view', {})).value.plans);
    expect(await saved()).toEqual(['google']);
    await plan.click();
    await expect(plan).not.toBeChecked();
    expect(await saved()).toEqual([]);
  } finally {
    await closeMilo(app);
    await ollama.close();
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});
