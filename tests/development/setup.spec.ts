import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { setupJourney } from '../support/setupJourney';

test('development native setup terminal and encrypted prompt', async ({ devUrl }) => {
  test.setTimeout(120000);
  await setupJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/071-complete/setup-development',
  );
});
