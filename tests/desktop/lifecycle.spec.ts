import { test } from '@playwright/test';
import { launch } from './helpers';
import { lifecycleJourney } from '../support/lifecycleJourney';
test('lazy conversations, local titles, retries and manual rename', async () => {
  await lifecycleJourney(launch, 'evidence/local/071-complete/lifecycle-desktop');
});
