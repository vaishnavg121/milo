import {test} from '@playwright/test';import {launch} from './helpers';import {sidebarJourney} from '../support/sidebarJourney';
test('sidebar overlay pin context menus and persistence',async()=>{await sidebarJourney(launch,'evidence/local/071-complete/sidebar-desktop');});
