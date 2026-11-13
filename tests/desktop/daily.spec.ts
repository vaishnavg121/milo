import { test } from '@playwright/test';
import { launch } from './helpers';
import { dailyJourney } from '../support/dailyJourney';
test('daily workspace supports genuine splits, independent tabs, zoom and restoration', async () => {
  test.setTimeout(150000);
  await dailyJourney(launch, 'evidence/local/071-complete/daily-desktop');
});
