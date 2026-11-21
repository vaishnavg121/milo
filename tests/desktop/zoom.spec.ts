import { test } from '@playwright/test';
import { launch } from './helpers';
import { zoomJourney } from '../support/zoomJourney';
test('native zoom shortcuts and Settings share persisted state', async () => {
  await zoomJourney(launch, 'evidence/local/072/zoom-desktop');
});
