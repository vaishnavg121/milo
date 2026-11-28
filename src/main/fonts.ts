import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { familiesFromRegistry, type InstalledFont } from '../shared/typography';

const execute = promisify(execFile);
const KEYS = ['HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts', 'HKCU\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts'];

let cached: Promise<{ fonts: InstalledFont[]; source: string; error: string }> | null = null;

/**
 * Font families installed on this computer, from the Windows font registry (machine and per-user
 * installs). Read once per session; names only, no font files are read or copied.
 */
export function installedFonts() {
  cached ||= (async () => {
    if (process.platform !== 'win32') return { fonts: [], source: 'unsupported platform', error: 'Font discovery is available on Windows.' };
    const reg = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe');
    const outputs = await Promise.all(
      KEYS.map((key) => execute(reg, ['query', key], { windowsHide: true, timeout: 8000, maxBuffer: 4 * 1024 * 1024 }).then((r) => r.stdout, () => '')),
    );
    const fonts = familiesFromRegistry(outputs.join('\n'));
    return fonts.length
      ? { fonts, source: 'Windows font registry (this computer and your user)', error: '' }
      : { fonts, source: 'Windows font registry', error: 'No installed fonts could be read; the defaults are used.' };
  })();
  return cached;
}
