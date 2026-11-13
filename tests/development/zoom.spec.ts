import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { zoomJourney } from '../support/zoomJourney';
test('development native application zoom', async ({ devUrl }) => {
  await zoomJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/zoom-development',
  );
});
