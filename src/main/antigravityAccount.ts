import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { AntigravityAdapter, scrubbedCliEnvironment } from './antigravityAdapter';

/**
 * Hosts the official CLI uses for its Google sign-in page. Milo never builds an
 * authorization URL itself; it only opens the exact URL the CLI printed, and only when
 * that URL points at Google's own sign-in service over HTTPS.
 */
const AUTHORIZATION_HOSTS = new Set(['accounts.google.com']);

const ANSI = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b[@-_]/g;

/**
 * Find the sign-in URL the official CLI printed in its terminal. ConPTY may wrap a long URL
 * across lines, so the text between the URL start and the next blank line is joined without
 * whitespace (URLs never contain whitespace).
 */
export function authorizationUrl(output: string): string | null {
  const text = output.replace(ANSI, '').replace(/\r/g, '');
  const start = text.search(/https:\/\/accounts\.google\.com\//);
  if (start < 0) return null;
  const rest = text.slice(start);
  const end = rest.search(/\n\s*\n|\s{2,}\S|Then paste|$/);
  const candidate = rest.slice(0, end < 0 ? undefined : end).replace(/\s+/g, '');
  return validAuthorizationUrl(candidate);
}

export function validAuthorizationUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      !AUTHORIZATION_HOSTS.has(url.hostname) ||
      url.username ||
      url.password ||
      url.port ||
      !url.pathname.startsWith('/o/oauth2/')
    )
      return null;
    return url.toString();
  } catch {
    return null;
  }
}

type Launch = (file: string, args: string[], cwd: string) => ChildProcessWithoutNullStreams;
const launchCli: Launch = (file, args, cwd) =>
  spawn(file, args, {
    cwd,
    env: scrubbedCliEnvironment(),
    shell: false,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

async function withServer<T>(
  executable: string,
  cwd: string,
  launch: Launch,
  work: (adapter: AntigravityAdapter) => Promise<T>,
) {
  const adapter = new AntigravityAdapter(
    cwd,
    { update: () => {}, permission: () => {}, closed: () => {} },
    (file, directory) => launch(file, ['acp'], directory),
  );
  try {
    await adapter.start(executable);
    return await work(adapter);
  } finally {
    adapter.close();
  }
}

export type SignOutResult = 'signed-out' | 'still-signed-in';
/**
 * Sign the official CLI out of Google with the ACP `logout` method, then verify with a fresh
 * server: without a sign-in it must answer "Authentication required". Throws
 * LogoutUnsupportedError when the installed server does not advertise logout.
 */
export async function signOutOfCli(
  executable: string,
  cwd: string,
  progress: (phase: 'signing-out' | 'verifying-sign-out') => void = () => {},
  launch: Launch = launchCli,
): Promise<SignOutResult> {
  progress('signing-out');
  await withServer(executable, cwd, launch, (adapter) => adapter.logout());
  progress('verifying-sign-out');
  const required = await withServer(executable, cwd, launch, (adapter) =>
    adapter.requiresAuthentication(),
  );
  return required ? 'signed-out' : 'still-signed-in';
}
