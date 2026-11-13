import { test } from '@playwright/test';
import { launch } from './helpers';
import { seamlessJourney } from '../support/seamlessJourney';
test('seamless composer selection, connection, virtualized models and truthful context', async () => {
  test.setTimeout(120000);
  await seamlessJourney(launch, 'evidence/local/071-complete/selection-desktop');
});
