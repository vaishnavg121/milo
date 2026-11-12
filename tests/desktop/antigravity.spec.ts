import { test } from '@playwright/test';
import { launch } from './helpers';
import { antigravityJourney } from '../support/antigravityJourney';
test('Antigravity missing CLI, runtime picker, draft and restart', async () => {
  test.setTimeout(120000);
  await antigravityJourney(launch, 'evidence/v0.7.0/antigravity-desktop');
});
