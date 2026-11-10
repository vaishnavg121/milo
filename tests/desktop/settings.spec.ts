import { test } from '@playwright/test';
import { launch } from './helpers';
import { settingsShellJourney, settingsEverydayJourney } from '../support/settingsJourney';
test('Settings control center navigation, search and persistence', async () => {
  test.setTimeout(60000);
  await settingsShellJourney(launch, 'evidence/v0.6.3/settings-desktop');
});

test('Settings everyday preferences, theme reset scope and persistence', async () => {
  await settingsEverydayJourney(launch, 'evidence/v0.6.3/settings-desktop');
});
