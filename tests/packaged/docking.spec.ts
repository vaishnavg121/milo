import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { dockingJourney } from '../support/dockingJourney';
test('packaged live docking and cancellation', async () => {
  test.setTimeout(150000);
  await dockingJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/071-complete/docking-packaged',
  );
});
