import { test, _electron as electron } from '@playwright/test';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { connectionsJourney } from '../support/connectionsJourney';
test('packaged connection profiles, encrypted setup and reviewed continuation', async () => {
  test.setTimeout(150000);
  await connectionsJourney(
    (data) =>
      electron.launch({
        executablePath:
          process.env.MILO_PACKAGED_EXE || path.resolve('release/v0.7.2/win-unpacked/Milo.exe'),
        env: environment(data),
      }),
    'evidence/local/073/connections-packaged',
  );
});
