import { spawn } from 'node:child_process';
import path from 'node:path';

const header = Buffer.from('MILO-DPAPI-1\n');
async function protect(bytes: Buffer, action: 'Protect' | 'Unprotect'): Promise<Buffer> {
  if (process.platform !== 'win32') throw Error('Windows credential protection is unavailable.');
  // Fixed native utility; secret bytes travel only over main-owned stdin/stdout.
  // No credential appears in arguments, environment, shell history or error output.
  const command = `$ErrorActionPreference='Stop'; [void][Reflection.Assembly]::LoadWithPartialName('System.Security'); $b=[Convert]::FromBase64String([Console]::In.ReadLine()); $r=[Security.Cryptography.ProtectedData]::${action}($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($r))`;
  const environment = { ...process.env };
  delete environment.PSModulePath;
  return new Promise((resolve, reject) => {
    const child = spawn(
      path.join(
        process.env.SystemRoot || 'C:\\Windows',
        'System32',
        'WindowsPowerShell',
        'v1.0',
        'powershell.exe',
      ),
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command],
      { windowsHide: true, shell: false, env: environment, stdio: ['pipe', 'pipe', 'ignore'] },
    );
    let output = '',
      settled = false;
    const finish = (error?: Error, result?: Buffer) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(result!);
    };
    const failure = () =>
      Error(
        'Windows credential protection did not complete. The previous encrypted file is preserved.',
      );
    const timer = setTimeout(() => {
      child.kill();
      finish(failure());
    }, 20000);
    child.on('error', () => finish(failure()));
    child.stdin.on('error', () => finish(failure()));
    child.stdout.on('data', (chunk) => {
      output += chunk.toString('ascii');
      if (output.length > 32768) {
        child.kill();
        finish(failure());
      }
    });
    child.on('close', (code) => {
      if (code !== 0 || !output || output.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(output))
        finish(failure());
      else finish(undefined, Buffer.from(output, 'base64'));
    });
    child.stdin.end(bytes.toString('base64') + '\n');
  });
}
export async function encryptWindowsSecret(value: string) {
  return Buffer.concat([header, await protect(Buffer.from(value, 'utf8'), 'Protect')]);
}
export function isWindowsSecret(value: Buffer) {
  return value.subarray(0, header.length).equals(header);
}
export async function decryptWindowsSecret(value: Buffer) {
  if (!isWindowsSecret(value)) throw Error('Unsupported credential format.');
  return (await protect(value.subarray(header.length), 'Unprotect')).toString('utf8');
}
