import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { browserTabsJourney } from '../support/browserTabsJourney';

test('development dockable browser routing and restoration', async ({ devUrl }) => {
  test.setTimeout(150000);
  await browserTabsJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/browser-tabs-development',
  );
});
