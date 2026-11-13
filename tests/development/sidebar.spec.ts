import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { sidebarJourney } from '../support/sidebarJourney';
test('development sidebar overlay and context menus', async ({ devUrl }) => {
  await sidebarJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/sidebar-development',
  );
});
