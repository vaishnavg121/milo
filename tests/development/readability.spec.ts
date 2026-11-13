import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { readabilityJourney } from '../support/readabilityJourney';
test('development laptop readability and device scaling', async ({ devUrl }) => {
  test.setTimeout(90000);
  await readabilityJourney(
    (data, scale) =>
      electron.launch({
        args: ['.', `--force-device-scale-factor=${scale}`],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/readability-development',
  );
});
