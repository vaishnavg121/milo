import { test, expect, _electron as electron } from '@playwright/test';
import { resolveConfig } from 'electron-vite';
import { createServer } from 'vite';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { environment } from '../desktop/helpers';
import { workspaceJourney } from '../support/workspaceJourney';

test('Vite development renderer supports the complete native workspace journey', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'milo-dev-workspace-'));
  const root = path.join(directory, 'source'),
    data = path.join(directory, 'data');
  await mkdir(path.join(root, 'src'), { recursive: true });
  await writeFile(path.join(root, 'src/first.ts'), 'export const answer = 42;\r\n');
  await writeFile(path.join(root, 'src/second.py'), 'print("Local workspace")\n');
  execFileSync('git', ['-C', root, 'init', '-b', 'milo-workspace-test'], { windowsHide: true });
  const resolved = await resolveConfig({ logLevel: 'warn' }, 'serve', 'development');
  const config = resolved.config!.renderer!;
  config.server = { ...config.server, host: 'localhost', port: 0 };
  const server = await createServer(config);
  await server.listen();
  const url = server.resolvedUrls!.local[0];
  const app = await electron.launch({
    args: ['.'],
    env: { ...environment(data), ELECTRON_RENDERER_URL: url },
  });
  try {
    expect((await app.firstWindow()).url()).toBe(url);
    const { shutdownPid } = await workspaceJourney(app, root, 'evidence/v0.3.0/development');
    await app.close();
    await expect
      .poll(() => {
        try {
          process.kill(shutdownPid, 0);
          return true;
        } catch {
          return false;
        }
      })
      .toBe(false);
  } finally {
    await app.close().catch(() => {});
    await server.close();
    await rm(directory, { recursive: true, force: true });
  }
});
