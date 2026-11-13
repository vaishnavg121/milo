import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { dailyJourney } from '../support/dailyJourney';
test('development daily dock, tabs and zoom', async ({ devUrl }) => {
  test.setTimeout(150000);
  await dailyJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/daily-development',
  );
});
