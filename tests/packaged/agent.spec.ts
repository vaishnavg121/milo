import { test, _electron as electron } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { agentConnectionJourney, agentResumeJourney } from '../support/agentJourney';
test('packaged OpenCode integration connects without development server', async () => {
  test.setTimeout(180000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-agent-packaged-'));
  let app = await electron.launch({
    executablePath: process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
    env: environment(path.join(root, 'data')),
  });
  try {
    const session = await agentConnectionJourney(app, root, 'evidence/local/073/packaged-agent');
    await app.close();
    app = await electron.launch({
      executablePath: process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
      env: environment(path.join(root, 'data')),
    });
    await agentResumeJourney(app, session);
  } finally {
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
});
