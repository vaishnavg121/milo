import { antigravitySelectionJourney } from '../support/antigravitySelectionJourney';
import { test } from '@playwright/test';
import { launch } from './helpers';
import { antigravityJourney } from '../support/antigravityJourney';
import { antigravityAccountJourney } from '../support/antigravityAccountJourney';
test('Antigravity missing CLI, runtime picker, draft and restart', async () => {
  test.setTimeout(120000);
  await antigravityJourney(launch, 'evidence/local/073/antigravity-desktop');
});

test('native account handoff follows CLI installation and cancellation (synthetic)', async () => {
  await antigravityAccountJourney(launch);
});

test('desktop Antigravity exact native model and effort selection (synthetic)', async () => {
  test.setTimeout(120000);
  await antigravitySelectionJourney(launch, 'evidence/local/073/antigravity-fixture-desktop');
});
