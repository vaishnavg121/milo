import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { uxJourney } from '../support/uxJourney';
test('development conversation-first UX and retained work context', async ({ devUrl }) => {
  await uxJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/development-ux',
  );
});
