import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { cliRuntimeJourney } from '../support/cliRuntimeJourney';

test('packaged Codex and Claude Code: gate, connect, approvals, Stop, resume, terminals (STUB CLIs)', async () => {
  test.setTimeout(300000);
  await cliRuntimeJourney(
    (env) => electron.launch({ executablePath: process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'), env }),
    'evidence/local/080/cli-packaged',
  );
});
