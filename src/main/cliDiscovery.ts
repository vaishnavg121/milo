import path from 'node:path';
import os from 'node:os';
import { stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { CliDetection, CliRuntimeId } from '../shared/runtimes';
import { windowsSystemPath, windowsUserPath } from './antigravityDiscovery';
import { runtimeEnvironment } from './cliRuntimeEnv';
import { resolveCursorLaunch } from './cursorAcp';
const execute = promisify(execFile);

const executableName: Record<CliRuntimeId, string> = { codex: 'codex.exe', 'claude-code': 'claude.exe', cursor: 'cursor-agent.cmd' };

/** Documented default install folders (official Windows installers). */
export function defaultFolders(runtime: CliRuntimeId, env: NodeJS.ProcessEnv = process.env, home = os.homedir()) {
  if (runtime === 'cursor') return env.LOCALAPPDATA ? [path.join(env.LOCALAPPDATA, 'cursor-agent')] : [];
  return runtime === 'codex'
    ? env.LOCALAPPDATA
      ? [path.join(env.LOCALAPPDATA, 'Programs', 'OpenAI', 'Codex', 'bin')]
      : []
    : [path.join(home, '.local', 'bin')];
}

/** An absolute, local, existing `.exe` file. Links are allowed; the link path is kept. */
export async function validateCliExecutable(file: string, runtime: CliRuntimeId) {
  if (!path.isAbsolute(file) || file.includes('\0') || file.startsWith('\\\\'))
    throw Error('Choose an absolute local executable path.');
  const name = path.basename(file).toLowerCase();
  // Cursor installs launchers named cursor-agent.cmd and agent.cmd in the same folder.
  if (name !== executableName[runtime] && !(runtime === 'cursor' && name === 'agent.cmd'))
    throw Error(`Choose ${executableName[runtime]}, the official executable.`);
  if (!(await stat(file)).isFile()) throw Error('That path is not a file.');
  return path.resolve(file);
}

type Source = NonNullable<CliDetection['source']>;
export async function findCli(
  runtime: CliRuntimeId,
  options: {
    configuredPath?: string | null;
    env?: NodeJS.ProcessEnv;
    home?: string;
    userPath?: string[];
    systemPath?: string[];
  } = {},
): Promise<{ path: string | null; source: CliDetection['source']; error: string }> {
  const env = options.env || process.env;
  if (options.configuredPath) {
    // An explicit path never silently falls back to another installation.
    try {
      return { path: await validateCliExecutable(options.configuredPath, runtime), source: 'configured', error: '' };
    } catch (e) {
      return { path: null, source: null, error: `The chosen executable is unavailable: ${(e as Error).message}` };
    }
  }
  const groups: [Source, string[]][] = [
    ['process-path', (env.PATH || env.Path || '').split(path.delimiter)],
    ['user-path', options.userPath || (await windowsUserPath(env))],
    ['system-path', options.systemPath || (await windowsSystemPath(env))],
    ['default', defaultFolders(runtime, env, options.home)],
  ];
  for (const [source, dirs] of groups)
    for (const dir of dirs) {
      // Relative PATH entries would resolve against an opened project: never use them.
      if (!dir || !path.isAbsolute(dir)) continue;
      try {
        return { path: await validateCliExecutable(path.join(dir, executableName[runtime]), runtime), source, error: '' };
      } catch {
        /* Not here. */
      }
    }
  return { path: null, source: null, error: '' };
}

/** Run `--version` with the allowlisted environment; a file that cannot run is not "installed". */
export async function detectCli(
  runtime: CliRuntimeId,
  configuredPath: string | null,
  find = findCli,
  run = async (file: string, args: string[] = ['--version']) =>
    (
      await execute(file, args, {
        shell: false,
        windowsHide: true,
        timeout: 15000,
        maxBuffer: 64 * 1024,
        cwd: os.tmpdir(),
        env: runtimeEnvironment(runtime, { route: 'subscription' }),
      })
    ).stdout,
): Promise<CliDetection> {
  const found = await find(runtime, { configuredPath });
  const base: CliDetection = { installed: false, path: found.path, version: '', error: found.error, source: found.source, configuredPath, launch: null };
  if (!found.path)
    return {
      ...base,
      error:
        found.error ||
        (runtime === 'codex'
          ? 'Codex CLI is not installed. Install it with the official command shown in Settings.'
          : runtime === 'cursor'
            ? 'Cursor CLI is not installed. Install it with the official command shown in Settings.'
            : 'Claude Code is not installed. Install it with the official command shown in Settings.'),
    };
  // Cursor's launcher is a .cmd; Milo starts the program it runs directly, without a shell.
  const launch = runtime === 'cursor' ? await resolveCursorLaunch(path.dirname(found.path)) : null;
  if (runtime === 'cursor' && !launch) return { ...base, error: 'Cursor CLI is installed but its program folder is incomplete. Run `agent update` or reinstall it.' };
  try {
    const out = launch ? await run(launch.file, [...launch.args, '--version']) : await run(found.path);
    const version = out.match(/\b\d+\.\d+\.\d+(?:[-+][\w.-]+)?\b/)?.[0] || '';
    if (!version) return { ...base, error: 'The executable ran but did not report a version.' };
    return { ...base, installed: true, version, launch };
  } catch {
    return { ...base, error: 'The executable was found but could not run. Reinstall it or choose another.' };
  }
}

/** Official install commands, from the providers' Windows instructions (Phase 0, section 7). */
export const installCommand: Record<CliRuntimeId, string> = {
  codex: 'powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"',
  'claude-code': 'irm https://claude.ai/install.ps1 | iex',
  cursor: "irm 'https://cursor.com/install?win32=true' | iex",
};
