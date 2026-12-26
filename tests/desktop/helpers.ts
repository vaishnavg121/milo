import path from 'node:path';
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
/** Close Milo whatever a failed step left open: "Close workspace?" is answered with Close, so the first error is the one reported. */
export async function closeMilo(app: Awaited<ReturnType<typeof launch>>) {
  await app
    .evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
    })
    .catch(() => {});
  await app.close().catch(() => {});
}

/** The built app, or the packaged one when the packaged tests run the same journey (playwright.packaged.config.ts). */
export const miloUnderTest = (...args: string[]) =>
  process.env.MILO_JOURNEYS_PACKAGED ? { executablePath: process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe'), args } : { args: ['.', ...args] };
