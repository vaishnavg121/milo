import { test } from '@playwright/test';
import { launch } from './helpers';
import { seamlessJourney } from '../support/seamlessJourney';
test('seamless composer selection, connection, paged models and truthful context', async () => {
  test.setTimeout(120000);
  await seamlessJourney(launch, 'evidence/local/073/selection-desktop');
});
