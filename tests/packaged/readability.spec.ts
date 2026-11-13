import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { readabilityJourney } from '../support/readabilityJourney';
test('packaged laptop readability and device scaling', async () => {
  test.setTimeout(90000);
  await readabilityJourney(
    (data, scale) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        args: [`--force-device-scale-factor=${scale}`],
        env: environment(data),
      }),
    'evidence/local/071-complete/readability-packaged',
  );
});
