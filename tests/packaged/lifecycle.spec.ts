import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { lifecycleJourney } from '../support/lifecycleJourney';
test('packaged lazy conversations and titles', async () => {
  await lifecycleJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/071-complete/lifecycle-packaged',
  );
});
