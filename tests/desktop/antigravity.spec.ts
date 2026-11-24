import { antigravitySelectionJourney } from '../support/antigravitySelectionJourney';
import { test, _electron as electron } from '@playwright/test';
import { launch } from './helpers';
import { antigravityJourney } from '../support/antigravityJourney';
import { antigravityAccountJourney } from '../support/antigravityAccountJourney';
test('Antigravity missing CLI, runtime picker, draft and restart', async () => {
  test.setTimeout(120000);
  await antigravityJourney(launch, 'evidence/local/073/antigravity-desktop');
});

test('Antigravity connect, CLI sign-in, work account, sign-out and restart (real main process, fake CLI)', async () => {
  test.setTimeout(180000);
  await antigravityAccountJourney((env) => electron.launch({ args: ['.'], env }), 'evidence/local/076/account-desktop');
});

test('desktop Antigravity exact native model and effort selection (synthetic)', async () => {
  test.setTimeout(120000);
  await antigravitySelectionJourney(launch, 'evidence/local/073/antigravity-fixture-desktop');
});
