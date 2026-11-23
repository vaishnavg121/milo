import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { simplifiedJourney } from '../support/simplifiedJourney';
import { browserJourney } from '../support/browserJourney';
const launch = (data: string) =>
  electron.launch({
    executablePath: process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'),
    env: environment(data),
  });
test('packaged attachments, modes, export and restored drafts', async () => {
  await simplifiedJourney(launch, 'evidence/local/072/packaged-ux');
});
test('packaged browser isolation and navigation', async () => {
  await browserJourney(launch, 'evidence/local/072/packaged-ux');
});
