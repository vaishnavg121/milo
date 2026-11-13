import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import {
  settingsShellJourney,
  settingsEverydayJourney,
  settingsDataJourney,
  settingsLiveResetJourney,
  settingsVisualJourney,
} from '../support/settingsJourney';
test('development Settings navigation and search', async ({ devUrl }) => {
  test.setTimeout(120000);
  await settingsShellJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/settings-development',
  );
});
test('development Settings everyday appearance preferences', async ({ devUrl }) => {
  test.setTimeout(120000);
  await settingsEverydayJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/settings-development',
  );
});
test('development Settings data diagnostics and preservation', async ({ devUrl }) => {
  test.setTimeout(120000);
  await settingsDataJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/settings-development',
  );
});
test('development Settings live layout reset', async ({ devUrl }) => {
  test.setTimeout(120000);
  await settingsLiveResetJourney((data) =>
    electron.launch({ args: ['.'], env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl } }),
  );
});
test('development Settings responsive sections and zoom', async ({ devUrl }) => {
  test.setTimeout(120000);
  await settingsVisualJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/settings-development',
  );
});
