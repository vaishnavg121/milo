import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { connectionsJourney } from '../support/connectionsJourney';
test('development connection profiles, encrypted setup and reviewed continuation', async ({
  devUrl,
}) => {
  test.setTimeout(150000);
  await connectionsJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/local/073/connections-development',
  );
});
