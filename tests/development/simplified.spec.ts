import { _electron as electron } from '@playwright/test';
import { test } from './fixtures';
import { environment } from '../desktop/helpers';
import { simplifiedJourney } from '../support/simplifiedJourney';
import { browserJourney } from '../support/browserJourney';
test('development attachments, modes, local export and restored drafts', async ({ devUrl }) => {
  await simplifiedJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/v0.6.2-correction/development-ux',
  );
});
test('development browser isolation and navigation', async ({ devUrl }) => {
  await browserJourney(
    (data) =>
      electron.launch({
        args: ['.'],
        env: { ...environment(data), ELECTRON_RENDERER_URL: devUrl },
      }),
    'evidence/v0.6.2-correction/development-ux',
  );
});
