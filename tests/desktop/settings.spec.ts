import { test } from '@playwright/test';
import { launch } from './helpers';
import { settingsShellJourney } from '../support/settingsJourney';
test('Settings control center navigation, search and persistence', async () => {
  test.setTimeout(60000);
  await settingsShellJourney(launch, 'evidence/v0.6.3/settings-desktop');
});
