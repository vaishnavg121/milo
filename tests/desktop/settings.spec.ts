import { test } from '@playwright/test';
import { launch } from './helpers';
import {
  settingsShellJourney,
  settingsEverydayJourney,
  settingsDataJourney,
  settingsLiveResetJourney,
  settingsVisualJourney,
} from '../support/settingsJourney';
test('Settings control center navigation, search and persistence', async () => {
  test.setTimeout(60000);
  await settingsShellJourney(launch, 'evidence/local/071-complete/settings-desktop');
});

test('Settings everyday preferences, theme reset scope and persistence', async () => {
  await settingsEverydayJourney(launch, 'evidence/local/071-complete/settings-desktop');
});

test('Settings workspace data folders diagnostics and existing data remain safe', async () => {
  await settingsDataJourney(launch, 'evidence/local/071-complete/settings-desktop');
});

test('Settings layout reset keeps a real terminal and dirty editor alive', async () => {
  await settingsLiveResetJourney(launch);
});

test('Settings all sections at laptop sizes and supported zoom levels', async () => {
  test.setTimeout(120000);
  await settingsVisualJourney(launch, 'evidence/local/071-complete/settings-desktop');
});
