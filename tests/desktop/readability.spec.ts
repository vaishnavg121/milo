import { test, _electron as electron } from '@playwright/test';
import { environment } from './helpers';
import { readabilityJourney } from '../support/readabilityJourney';
test('readable composer at 100, 125 and 150 percent device scales and supported zoom extremes', async () => {
  test.setTimeout(90000);
  await readabilityJourney(
    (data, scale) =>
      electron.launch({
        args: ['.', `--force-device-scale-factor=${scale}`],
        env: environment(data),
      }),
    'evidence/local/071-complete/readability-desktop',
  );
});
