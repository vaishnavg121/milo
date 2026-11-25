import { test, _electron as electron } from '@playwright/test';
import { cliRuntimeJourney } from '../support/cliRuntimeJourney';

test('Codex and Claude Code: gate, connect, model and effort, approvals, Stop, resume, terminals (STUB CLIs)', async () => {
  test.setTimeout(300000);
  await cliRuntimeJourney((env) => electron.launch({ args: ['.'], env }), 'evidence/local/080/cli-desktop');
});
