import path from 'node:path';
import os from 'node:os';
import { realpath, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AntigravityDetection } from '../shared/antigravity';
const execute = promisify(execFile);
export const acpCommands = [
  ['--version'],
  ['--help'],
  ['acp', '--help'],
  ['models'],
  ['agents'],
] as const;
export async function findAgy(env: NodeJS.ProcessEnv = process.env): Promise<string | null> {
  const dirs = [
    path.join(os.homedir(), '.local', 'bin'),
    ...(env.PATH || env.Path || '').split(path.delimiter),
  ];
  for (const dir of [...new Set(dirs)]) {
    // Never resolve a relative PATH entry against an opened source repository.
    if (!path.isAbsolute(dir) || path.resolve(dir).toLowerCase() === process.cwd().toLowerCase())
      continue;
    try {
      const file = await realpath(path.join(dir, process.platform === 'win32' ? 'agy.exe' : 'agy'));
      if ((await stat(file)).isFile()) return file;
    } catch {
      /* Not installed in this public command location. */
    }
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
    });
    return r.stdout;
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
        'Install the official Antigravity CLI and put agy on PATH. The desktop IDE is a separate installation.',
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
  const compatible = checks[2].success && /acp|agent client protocol/i.test(outputs[2]);
  return {
    installed: true,
    path: file,
    version: outputs[0].trim().slice(0, 120),
    compatible,
    checks,
    error: compatible
      ? ''
      : 'This CLI did not confirm ACP support. Update it using the official setup guide.',
  };
}
