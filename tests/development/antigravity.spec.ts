import { antigravitySelectionJourney } from '../support/antigravitySelectionJourney';
import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { antigravityJourney } from '../support/antigravityJourney';
test('development Antigravity runtime picker and restart', async ({ devUrl }) => {
  test.setTimeout(120000);
  await antigravityJourney(data => electron.launch({ args: ['.'], env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl } }), 'evidence/local/073/antigravity-development');
});

test('development Antigravity exact native model and effort selection (synthetic)', async ({ devUrl }) => {
 test.setTimeout(120000);
 await antigravitySelectionJourney(data => electron.launch({ args: ['.'], env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl } }), 'evidence/local/073/antigravity-fixture-development');
});
