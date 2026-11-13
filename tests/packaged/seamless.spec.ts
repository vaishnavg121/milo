import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { seamlessJourney } from '../support/seamlessJourney';
test('packaged seamless selection and context', async () => {
  test.setTimeout(120000);
  await seamlessJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/071-complete/selection-packaged',
  );
});
