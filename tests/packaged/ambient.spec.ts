import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { ambientJourney } from '../support/ambientJourney';
test('packaged ambient effects move in real time and persist', async () => {
  test.setTimeout(120000);
  await ambientJourney(data => electron.launch({ executablePath: process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'), env: environment(data) }), 'evidence/local/071-complete/ambient-packaged');
});
