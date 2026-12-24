import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';

/**
 * Google signs people in only in a real browser: not in one inside another app, and not in one that a
 * program controls (support.google.com/accounts/answer/7675428). So Milo opens the installed Chrome as
 * it is, in an ordinary window, with a profile folder of its own. Milo never controls that window: no
 * debugging port, no scripts, no extensions, and it reads nothing from the profile.
 *
 * Not Edge: a new Edge profile signs in with the Windows account by itself and starts to sync, so it
 * would not be separate from the person's own browsing.
 */
export type Area = { x: number; y: number; width: number; height: number };

export function findChrome(env: NodeJS.ProcessEnv = process.env, exists: (file: string) => boolean = existsSync): string | null {
  return (
    [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA]
      .filter((root): root is string => !!root)
      .map((root) => path.win32.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'))
      .find(exists) || null
  );
}

/** Where the window goes: over Milo's page, but never too small to use and never outside the screen. */
export function windowArea(page: Area, screen: Area): Area {
  const width = Math.min(screen.width, Math.max(page.width, 720)),
    height = Math.min(screen.height, Math.max(page.height, 640));
  const within = (at: number, size: number, from: number, length: number) => Math.round(Math.max(from, Math.min(at, from + length - size)));
  return { x: within(page.x, width, screen.x, screen.width), y: within(page.y, height, screen.y, screen.height), width: Math.round(width), height: Math.round(height) };
}

/** Without --new-window, a later page becomes a tab of the open window instead of a window that hides it. */
export function chromeArguments(profile: string, url: string, area: Area): string[] {
  if (!/^https?:\/\//i.test(url) || /\s/.test(url)) throw Error('Only ordinary HTTP or HTTPS pages can be opened.');
  return [
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    `--window-position=${area.x},${area.y}`,
    `--window-size=${area.width},${area.height}`,
    url,
  ];
}

/** The window belongs to the person, not to Milo: it stays open when Milo closes. */
export async function openChrome(chrome: string, profile: string, url: string, area: Area, env: NodeJS.ProcessEnv): Promise<void> {
  const args = chromeArguments(profile, url, area);
  await mkdir(profile, { recursive: true });
  await new Promise<void>((resolve, reject) => {
    const child = spawn(chrome, args, { detached: true, stdio: 'ignore', env });
    child.once('error', () => reject(Error('Chrome could not be started.')));
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

/** Removes the profile, sign-ins included. Windows refuses the rename while a window still uses one. */
export async function clearChrome(folder: string): Promise<void> {
  if (!existsSync(folder)) return;
  const old = `${folder}-old`;
  await rm(old, { recursive: true, force: true });
  await rename(folder, old).catch(() => {
    throw Error('Close the Chrome window that Milo opened, then clear the logins again. The logins in Milo’s own browser are cleared.');
  });
  await rm(old, { recursive: true, force: true, maxRetries: 3 });
}
