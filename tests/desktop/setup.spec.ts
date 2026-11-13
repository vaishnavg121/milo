import { test } from '@playwright/test';
import { launch } from './helpers';
import { setupJourney } from '../support/setupJourney';
test('native setup terminal and encrypted API-key prompt preserve the conversation',async()=>{
  test.setTimeout(120000);await setupJourney(launch,'evidence/local/071-complete/setup-desktop');
});
