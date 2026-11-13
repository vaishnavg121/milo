import { antigravitySelectionJourney } from '../support/antigravitySelectionJourney';
import { test } from '@playwright/test';
import { launch } from './helpers';
import { antigravityJourney } from '../support/antigravityJourney';
test('Antigravity missing CLI, runtime picker, draft and restart', async () => {
  test.setTimeout(120000);
  await antigravityJourney(launch, 'evidence/local/071-complete/antigravity-desktop');
});

test('desktop Antigravity exact native options and staged cancellation (synthetic)', async () => {
 test.setTimeout(120000);
 await antigravitySelectionJourney(launch, 'evidence/local/071-complete/antigravity-fixture-desktop');
});
