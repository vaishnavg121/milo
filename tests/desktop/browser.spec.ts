import { test } from '@playwright/test';
import { launch } from './helpers';
import { browserJourney } from '../support/browserJourney';
test('isolated browser previews localhost, supports history and blocks privileged schemes and IPC', async () => {
  await browserJourney(launch);
});
