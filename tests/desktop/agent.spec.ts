import { test } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { launch } from './helpers';
import { agentConnectionJourney, agentResumeJourney } from '../support/agentJourney';
test('installed OpenCode connects, discovers, creates and resumes through native UI', async () => {
  test.setTimeout(180000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-agent-desktop-'));
  let app = await launch(path.join(root, 'data'));
  try {
    const session = await agentConnectionJourney(app, root, 'evidence/local/071-complete/desktop-agent');
    await app.close();
    app = await launch(path.join(root, 'data'));
    await agentResumeJourney(app, session);
  } finally {
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
});
