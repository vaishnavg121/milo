import { _electron as electron, test } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import {
  settingsShellJourney,
  settingsEverydayJourney,
  settingsDataJourney,
  settingsLiveResetJourney,
  settingsVisualJourney,
} from '../support/settingsJourney';
test('packaged Settings navigation and search', async () => {
  test.setTimeout(120000);
  await settingsShellJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/071-complete/settings-packaged',
  );
});
test('packaged Settings everyday appearance preferences', async () => {
  test.setTimeout(120000);
  await settingsEverydayJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/071-complete/settings-packaged',
  );
});
test('packaged Settings data diagnostics and preservation', async () => {
  test.setTimeout(120000);
  await settingsDataJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/071-complete/settings-packaged',
  );
});
test('packaged Settings live layout reset', async () => {
  test.setTimeout(120000);
  await settingsLiveResetJourney((data) =>
    electron.launch({
      executablePath:
        process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
      env: environment(data),
    }),
  );
});
test('packaged Settings responsive sections and zoom', async () => {
  test.setTimeout(120000);
  await settingsVisualJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/071-complete/settings-packaged',
  );
});
