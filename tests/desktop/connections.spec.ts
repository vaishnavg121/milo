import { test } from '@playwright/test';
import { launch } from './helpers';
import { connectionsJourney } from '../support/connectionsJourney';
test('connection profiles, encrypted setup and reviewed project continuation', async () => {
  test.setTimeout(150000);
  await connectionsJourney(launch, 'evidence/local/073/connections-desktop');
});
