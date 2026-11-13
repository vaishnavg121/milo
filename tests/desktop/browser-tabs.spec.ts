import {test} from '@playwright/test';import {launch} from './helpers';import {browserTabsJourney} from '../support/browserTabsJourney';
test('application links use real dockable browser tabs with secure OAuth routing and restoration',async()=>{test.setTimeout(150000);await browserTabsJourney(launch,'evidence/local/071-complete/browser-tabs-desktop');});
