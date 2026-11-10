import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { seamlessJourney } from '../support/seamlessJourney';
test('development seamless selection and context', async ({ devUrl }) => {
  test.setTimeout(120000);
  await seamlessJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/v0.6.2-correction/selection-development',
  );
});
