import path from 'node:path';
import os from 'node:os';
import { realpath, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AntigravityDetection } from '../shared/antigravity';
const execute = promisify(execFile);
const registryPathKeys = {
  user: 'HKCU\\Environment',
  system: 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment',
} as const;
/**
 * Read the live PATH from the registry. An installer that updates PATH does not
 * update this already-running process, so the registry is the source of truth.
 */
export async function windowsRegistryPath(
  scope: keyof typeof registryPathKeys,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string[]> {
  if (process.platform !== 'win32') return [];
  try {
    const result = await execute(
      path.join(env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'),
      ['query', registryPathKeys[scope], '/v', 'Path'],
      { shell: false, windowsHide: true, timeout: 3000, maxBuffer: 64 * 1024 },
    );
    const value = result.stdout.match(/^\s*Path\s+REG_(?:EXPAND_)?SZ\s+(.+)$/im)?.[1] || '';
    return value
      .split(';')
      .map((dir) =>
        dir.trim().replace(
          /%([^%]+)%/g,
          (whole, name) =>
            Object.entries(env).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1] ||
            whole,
        ),
      )
      .filter(Boolean);
  } catch {
    return [];
  }
}
export const windowsUserPath = (env: NodeJS.ProcessEnv = process.env) =>
  windowsRegistryPath('user', env);
export const windowsSystemPath = (env: NodeJS.ProcessEnv = process.env) =>
  windowsRegistryPath('system', env);
export const acpCommands = [['--version'], ['--help'], ['acp', '--help']] as const;
export async function validateAgyExecutable(file: string): Promise<string> {
  if (!path.isAbsolute(file) || file.includes('\0') || file.startsWith('\\\\'))
    throw Error('Choose an absolute local Antigravity executable path.');
  const resolved = await realpath(file);
  if (
    !(await stat(resolved)).isFile() ||
    (process.platform === 'win32' && path.extname(resolved).toLowerCase() !== '.exe')
  )
    throw Error('Choose the native Antigravity CLI executable, not a folder or shell script.');
  return resolved;
}
export async function findAgy(
  env: NodeJS.ProcessEnv = process.env,
  configuredPath?: string | null,
  home = os.homedir(),
  cachedPath?: string | null,
  userPath?: string[],
  systemPath?: string[],
): Promise<string | null> {
  if (configuredPath) {
    // An explicit path must never silently fall back to another installation.
    try {
      return await validateAgyExecutable(configuredPath);
    } catch {
      return null;
    }
  }
  const dirs = [
    ...(env.PATH || env.Path || '').split(path.delimiter),
    ...(userPath || (await windowsUserPath(env))),
    ...(systemPath || (await windowsSystemPath(env))),
    // Google's documented default, %LOCALAPPDATA%/agy/bin, needs no PATH refresh.
    ...(env.LOCALAPPDATA ? [path.join(env.LOCALAPPDATA, 'agy', 'bin')] : []),
    path.join(home, '.local', 'bin'),
  ];
  for (const dir of [...new Set(dirs)]) {
    // Never resolve a relative PATH entry against an opened source repository.
    if (!path.isAbsolute(dir) || path.resolve(dir).toLowerCase() === process.cwd().toLowerCase())
      continue;
    try {
      return await validateAgyExecutable(
        path.join(dir, process.platform === 'win32' ? 'agy.exe' : 'agy'),
      );
    } catch {
      /* Not installed in this public command location. */
    }
  }
  if (cachedPath) {
    try {
      return await validateAgyExecutable(cachedPath);
    } catch {}
  }
  return null;
}
export async function detectAntigravity(
  find = findAgy,
  run = async (file: string, args: readonly string[]) => {
    const r = await execute(file, [...args], {
      shell: false,
      windowsHide: true,
      timeout: 8000,
      maxBuffer: 256 * 1024,
      cwd: os.tmpdir(),
      env: { ...process.env, AGY_CLI_DISABLE_AUTO_UPDATE: 'true' },
    });
    // agy 1.5.7 writes successful help text to stderr on Windows.
    return `${r.stdout}\n${r.stderr}`;
  },
): Promise<AntigravityDetection> {
  const file = await find();
  if (!file)
    return {
      installed: false,
      path: null,
      version: '',
      compatible: false,
      error:
        'Install the official Antigravity CLI, or choose its executable if it is already installed. The desktop IDE is a separate installation.',
      checks: [],
    };
  const outputs: string[] = [],
    checks: AntigravityDetection['checks'] = [];
  for (const args of acpCommands) {
    try {
      outputs.push(await run(file, args));
      checks.push({ command: `agy ${args.join(' ')}`, success: true });
    } catch {
      outputs.push('');
      checks.push({ command: `agy ${args.join(' ')}`, success: false });
    }
  }
  const version = outputs[0].match(/\b\d+\.\d+\.\d+(?:[-+][\w.-]+)?\b/)?.[0] || '';
  const compatible = Boolean(
    version &&
    checks[0].success &&
    checks[2].success &&
    /acp|agent client protocol/i.test(outputs[2]),
  );
  return {
    installed: true,
    path: file,
    version,
    compatible,
    modelListingSupported: /^\s+models\s/m.test(outputs[1]),
    agentListingSupported: /^\s+agents\s/m.test(outputs[1]),
    isolationSupported:
      compatible &&
      ['--gemini-dir', '--include-default-customizations', '--disable-telemetry'].every((flag) =>
        outputs[2].includes(flag),
      ),
    checks,
    error: compatible
      ? ''
      : 'This CLI did not confirm ACP support. Update it using the official setup guide.',
  };
}
