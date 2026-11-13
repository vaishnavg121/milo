import { test } from '@playwright/test';
import { launch } from './helpers';
import { lifecycleJourney } from '../support/lifecycleJourney';
test('lazy conversations, local titles, retries and manual rename', async () => {
  await lifecycleJourney(launch, 'evidence/v0.7.1/lifecycle-desktop');
});
