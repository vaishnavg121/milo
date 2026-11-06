import { expect, _electron as electron } from '@playwright/test';
export function environment(data: string): Record<string, string> {
  const env: Record<string, string> = Object.fromEntries(
    Object.entries({ ...process.env, MILO_TEST_DATA: data }).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
  delete env.ELECTRON_RUN_AS_NODE;
  return env;
}
export async function launch(data: string) {
  const app = await electron.launch({ args: ['.'], env: environment(data) });
  await app.firstWindow();
  // DOM visibility can precede Electron's ready-to-show frame normalization.
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()))
    .toBe(true);
  return app;
}
