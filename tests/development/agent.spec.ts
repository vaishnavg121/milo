import { expect, _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { environment } from '../desktop/helpers';
import { agentConnectionJourney } from '../support/agentJourney';

test('Vite development renderer connects to real OpenCode', async ({ devUrl }) => {
  test.setTimeout(180000);
  const directory = await mkdtemp(path.join(tmpdir(), 'milo-dev-workspace-'));
  const root = path.join(directory, 'source'),
    data = path.join(directory, 'data');
  await mkdir(path.join(root, 'src'), { recursive: true });
  await writeFile(path.join(root, 'src/first.ts'), 'export const answer = 42;\r\n');
  await writeFile(path.join(root, 'src/second.py'), 'print("Local workspace")\n');
  execFileSync('git', ['-C', root, 'init', '-b', 'milo-workspace-test'], { windowsHide: true });
  const url = devUrl;
  const app = await electron.launch({
    args: ['.'],
    env: { ...environment(data), ELECTRON_RENDERER_URL: url },
  });
  try {
    expect((await app.firstWindow()).url()).toBe(url);
    await agentConnectionJourney(app, root, 'evidence/local/071-complete/development-agent');
  } finally {
    await app.close().catch(() => {});
    await rm(directory, { recursive: true, force: true });
  }
});
