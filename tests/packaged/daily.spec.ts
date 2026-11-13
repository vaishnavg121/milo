import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { dailyJourney } from '../support/dailyJourney';
test('packaged daily dock, tabs and zoom', async () => {
  test.setTimeout(150000);
  await dailyJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/071-complete/daily-packaged',
  );
});
