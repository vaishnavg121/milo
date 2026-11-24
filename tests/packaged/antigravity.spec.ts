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

test('packaged native account handoff follows CLI installation and cancellation (synthetic)', async () => {
  await antigravityAccountJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/075/account-setup',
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
