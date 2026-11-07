import { spawn } from 'node:child_process';
import path from 'node:path';
export async function launchNativeAuth(
  executable: string,
  directory: string,
  integrationId: string,
  action: 'login' | 'profiles',
) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,199}$/.test(integrationId))
    throw Error(
      'This integration cannot be launched through the native authentication command. Use OpenCode directly.',
    );
  const quote = (v: string) => `'${v.replaceAll("'", "''")}'`;
  const script = `Start-Process -FilePath ${quote(executable)} -ArgumentList @('auth', '${action === 'profiles' ? 'switch' : 'login'}', ${quote(integrationId)}, '--standalone') -WorkingDirectory ${quote(directory)} -WindowStyle Normal -Wait`;
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.MILO_TEST_DATA;
  for (const key of Object.keys(env))
    if (/JEV|^OPENCODE_(?:SERVER_)?PASSWORD$/i.test(key)) delete env[key];
  const child = spawn(
    path.join(
      process.env.SystemRoot || 'C:\\Windows',
      'System32',
      'WindowsPowerShell',
      'v1.0',
      'powershell.exe',
    ),
    [
      '-NoLogo',
      '-NoProfile',
      '-NonInteractive',
      '-EncodedCommand',
      Buffer.from(script, 'utf16le').toString('base64'),
    ],
    { cwd: directory, env, windowsHide: true, detached: true, stdio: 'ignore' },
  );
  await new Promise<void>((resolve, reject) => {
    child.once('spawn', resolve);
    child.once('error', () =>
      reject(Error('The native OpenCode authentication terminal could not launch.')),
    );
  });
  child.unref();
}
