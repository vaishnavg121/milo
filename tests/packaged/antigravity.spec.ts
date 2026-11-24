import { antigravitySelectionJourney } from '../support/antigravitySelectionJourney';
import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { antigravityJourney } from '../support/antigravityJourney';
import { antigravityAccountJourney } from '../support/antigravityAccountJourney';
test('packaged Antigravity missing CLI, runtime picker, draft and restart', async () => {
  test.setTimeout(120000);
  await antigravityJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/073/antigravity-packaged',
  );
});

test('packaged Antigravity connect, CLI sign-in, work account, sign-out and restart (fake CLI)', async () => {
  test.setTimeout(180000);
  await antigravityAccountJourney(
    (env) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env,
      }),
    'evidence/local/076/account-packaged',
  );
});

test('packaged Antigravity exact native model and effort selection (synthetic)', async () => {
  test.setTimeout(120000);
  await antigravitySelectionJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/073/antigravity-fixture-packaged',
  );
});
