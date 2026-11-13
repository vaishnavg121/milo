import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { dockingJourney } from '../support/dockingJourney';
test('development live docking and cancellation', async ({ devUrl }) => {
  test.setTimeout(150000);
  await dockingJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/docking-development',
  );
});
