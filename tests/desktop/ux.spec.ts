import { test } from '@playwright/test';
import { launch } from './helpers';
import { uxJourney } from '../support/uxJourney';
test('conversation-first launch, quick models, focused work tools and restoration', async () => {
  await uxJourney(launch, 'evidence/local/071-complete/desktop-ux');
});
