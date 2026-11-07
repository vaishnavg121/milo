import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { realpathSync, statSync } from 'node:fs';
export function isTrustedFrame(url: string, developmentURL?: string): boolean {
  try {
    const parsed = new URL(url);
    if (developmentURL) {
      const dev = new URL(developmentURL);
      return (
        parsed.origin === dev.origin && dev.hostname === 'localhost' && parsed.pathname === '/'
      );
    }
    return (
      parsed.protocol === 'milo:' && parsed.hostname === 'app' && parsed.pathname === '/index.html'
    );
  } catch {
    return false;
  }
}
export function externalURL(value: string): string {
  const url = new URL(value);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
    throw new Error('Only ordinary HTTP or HTTPS links can be opened.');
  return url.href;
}
export function selectedDirectory(value: string): string {
  if (!path.isAbsolute(value) || value.startsWith('\\\\') || value.includes('\0'))
    throw new Error('Choose a local directory.');
  const canonical = realpathSync(value);
  if (!statSync(canonical).isDirectory()) throw new Error('The selected directory is unavailable.');
  return canonical;
}
export function resourcePath(url: string, root: string): string {
  const parsed = new URL(url);
  if (
    parsed.protocol !== 'milo:' ||
    parsed.hostname !== 'app' ||
    parsed.username ||
    parsed.password
  )
    throw new Error('Invalid app resource.');
  const relative = decodeURIComponent(parsed.pathname).replace(/^\//, '');
  if (relative.includes('\\') || relative.includes(':') || relative.includes('\0'))
    throw new Error('Invalid resource path.');
  const candidate = path.resolve(root, relative);
  if (!candidate.startsWith(path.resolve(root) + path.sep))
    throw new Error('Resource path escaped application assets.');
  return candidate;
}
export type WindowState = {
  x?: number;
  y?: number;
  width: number;
  height: number;
  maximized: boolean;
};
export function restoreBounds(
  saved: WindowState | null,
  displays: { x: number; y: number; width: number; height: number }[],
): WindowState {
  const primary = displays[0] || { x: 0, y: 0, width: 1440, height: 900 };
  if (!saved || ![saved.width, saved.height].every(Number.isFinite))
    return {
      width: Math.min(1280, primary.width),
      height: Math.min(840, primary.height),
      maximized: false,
    };
  const area = displays.find(
    (d) =>
      typeof saved.x === 'number' &&
      typeof saved.y === 'number' &&
      saved.x >= d.x &&
      saved.x < d.x + d.width - 80 &&
      saved.y >= d.y &&
      saved.y < d.y + d.height - 40,
  );
  const display = area || primary;
  return {
    x: area ? saved.x : undefined,
    y: area ? saved.y : undefined,
    width: Math.max(900, Math.min(saved.width, display.width)),
    height: Math.max(640, Math.min(saved.height, display.height)),
    maximized: !!saved.maximized,
  };
}

export function previewURL(value: string) {
  const url = new URL(value);
  if (
    value.length > 2048 ||
    url.username ||
    url.password ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
  )
    throw Error(
      'Preview supports HTTPS sites and HTTP localhost only. Credentials and file/application URLs are blocked.',
    );
  return url.href;
}
