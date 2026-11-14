import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { ambientJourney } from '../support/ambientJourney';

test('development real-time ambient motion and accessibility', async ({ devUrl }) => {
  test.setTimeout(120000);
  await ambientJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/ambient-development',
  );
});
