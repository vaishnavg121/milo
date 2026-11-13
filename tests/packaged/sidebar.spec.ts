import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { sidebarJourney } from '../support/sidebarJourney';
test('packaged sidebar overlay and context menus', async () => {
  await sidebarJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/071-complete/sidebar-packaged',
  );
});
