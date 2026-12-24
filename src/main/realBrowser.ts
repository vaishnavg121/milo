import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';

/**
 * Google signs people in only in a real browser: not in one inside another app, and not in one that a
 * program controls (support.google.com/accounts/answer/7675428). So Milo opens the installed Chrome or
 * Edge as it is, in an ordinary window, with a profile folder of its own. Milo never controls that
 * window: no debugging port, no scripts, no extensions, and it reads nothing from the profile.
 */
export type RealBrowser = { name: 'Chrome' | 'Edge'; path: string };
export type Area = { x: number; y: number; width: number; height: number };

const PLACES: [RealBrowser['name'], string[]][] = [
  ['Chrome', ['Google', 'Chrome', 'Application', 'chrome.exe']],
  ['Edge', ['Microsoft', 'Edge', 'Application', 'msedge.exe']],
];

/** The browser Windows opens links with, when it is Chrome or Edge; else the one that is installed. */
export function findRealBrowser(usual = '', env: NodeJS.ProcessEnv = process.env, exists: (file: string) => boolean = existsSync): RealBrowser | null {
  const roots = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter((root): root is string => !!root);
  const found = PLACES.flatMap(([name, parts]) => {
    const file = roots.map((root) => path.win32.join(root, ...parts)).find(exists);
    return file ? [{ name, path: file }] : [];
  });
  return found.find((b) => path.win32.basename(b.path) === path.win32.basename(usual).toLowerCase()) || found[0] || null;
}

/** Where the window goes: over Milo's page, but never too small to use and never outside the screen. */
export function windowArea(page: Area, screen: Area): Area {
  const width = Math.min(screen.width, Math.max(page.width, 720)),
    height = Math.min(screen.height, Math.max(page.height, 640));
  const within = (at: number, size: number, from: number, length: number) => Math.round(Math.max(from, Math.min(at, from + length - size)));
  return { x: within(page.x, width, screen.x, screen.width), y: within(page.y, height, screen.y, screen.height), width: Math.round(width), height: Math.round(height) };
}

export function realBrowserArguments(profile: string, url: string, area: Area): string[] {
  if (!/^https?:\/\//i.test(url) || /\s/.test(url)) throw Error('Only ordinary HTTP or HTTPS pages can be opened.');
  return [
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--new-window',
    `--window-position=${area.x},${area.y}`,
    `--window-size=${area.width},${area.height}`,
    url,
  ];
}

/** The window belongs to the person, not to Milo: it stays open when Milo closes. */
export async function openRealBrowser(browser: RealBrowser, profile: string, url: string, area: Area, env: NodeJS.ProcessEnv): Promise<void> {
  const args = realBrowserArguments(profile, url, area);
  await mkdir(profile, { recursive: true });
  await new Promise<void>((resolve, reject) => {
    const child = spawn(browser.path, args, { detached: true, stdio: 'ignore', env });
    child.once('error', () => reject(Error(`${browser.name} could not be started.`)));
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

/** Removes the profiles, sign-ins included. Windows refuses the rename while a window still uses one. */
export async function clearRealBrowser(folder: string): Promise<void> {
  if (!existsSync(folder)) return;
  const old = `${folder}-old`;
  await rm(old, { recursive: true, force: true });
  await rename(folder, old).catch(() => {
    throw Error('Close the Chrome or Edge window that Milo opened, then clear the logins again. The logins in Milo’s own browser are cleared.');
  });
  await rm(old, { recursive: true, force: true, maxRetries: 3 });
}
