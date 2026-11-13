import { test } from '@playwright/test';
import { launch } from './helpers';
import { ambientJourney } from '../support/ambientJourney';
test('ambient effects move in real time and persist', async () => {
  test.setTimeout(120000);
  await ambientJourney(launch, 'evidence/local/071-complete/ambient-desktop');
});
