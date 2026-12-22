import { test } from '@playwright/test';
import { launch } from './helpers';
import { simplifiedJourney } from '../support/simplifiedJourney';
test('chat-first navigation, draft-preserving modes, native attachments and local export', async () => {
  await simplifiedJourney(launch);
});
