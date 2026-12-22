import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { draftNavigationJourney, attachmentKeyboardJourney } from '../support/hardeningJourney';
const launch = (data: string) =>
  electron.launch({
    executablePath: process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
    env: environment(data),
  });
test('packaged draft survives immediate navigation and restart', async () => {
  await draftNavigationJourney(launch);
});
test('packaged attachment menu keyboard access and dismissal', async () => {
  await attachmentKeyboardJourney(launch);
});
