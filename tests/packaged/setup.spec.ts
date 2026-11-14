import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { setupJourney } from '../support/setupJourney';

test('packaged native setup terminal and encrypted prompt', async () => {
  test.setTimeout(120000);
  await setupJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/071-complete/setup-packaged',
  );
});
