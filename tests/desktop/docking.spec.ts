import { test } from '@playwright/test';
import { launch } from './helpers';
import { dockingJourney } from '../support/dockingJourney';
test('natural docking previews exact final layout and cancels safely', async () => {
  test.setTimeout(150000);
  await dockingJourney(launch, 'evidence/v0.6.2-correction/docking-desktop');
});
