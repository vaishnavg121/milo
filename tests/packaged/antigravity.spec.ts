import { antigravitySelectionJourney } from '../support/antigravitySelectionJourney';
import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { antigravityJourney } from '../support/antigravityJourney';
test('packaged Antigravity missing CLI, runtime picker, draft and restart', async () => {
  test.setTimeout(120000);
  await antigravityJourney(data => electron.launch({ executablePath: process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'), env: environment(data) }), 'evidence/local/071-complete/antigravity-packaged');
});

test('packaged Antigravity exact native options and staged cancellation (synthetic)', async () => {
 test.setTimeout(120000);
 await antigravitySelectionJourney(data => electron.launch({ executablePath: process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'), env: environment(data) }), 'evidence/local/071-complete/antigravity-fixture-packaged');
});
