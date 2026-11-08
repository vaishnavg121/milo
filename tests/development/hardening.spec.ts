import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { draftNavigationJourney, attachmentKeyboardJourney } from '../support/hardeningJourney';
test('development draft survives immediate navigation and restart', async ({ devUrl }) => {
  await draftNavigationJourney((data) =>
    electron.launch({ args: ['.'], env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl } }),
  );
});
test('development attachment menu keyboard access and dismissal', async ({ devUrl }) => {
  await attachmentKeyboardJourney((data) =>
    electron.launch({ args: ['.'], env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl } }),
  );
});
