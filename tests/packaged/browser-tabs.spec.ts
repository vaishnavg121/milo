import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { browserTabsJourney } from '../support/browserTabsJourney';

test('packaged dockable browser routing and restoration', async () => {
  test.setTimeout(150000);
  await browserTabsJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/071-complete/browser-tabs-packaged',
  );
});
