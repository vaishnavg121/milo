import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { lifecycleJourney } from '../support/lifecycleJourney';
test('development lazy conversations and titles', async ({ devUrl }) => {
  await lifecycleJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/lifecycle-development',
  );
});
