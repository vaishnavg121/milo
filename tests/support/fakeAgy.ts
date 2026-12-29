import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const fixtures = path.resolve('tests/fixtures/fake-agy');
const csc = path.join(process.env.SystemRoot || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');

const SHELL_SHIM = `#!/bin/bash
here="$(cd "$(dirname "$0")" && pwd)"
{ read -r node; read -r script; } < "$here/agy-shim.txt"
export FAKE_AGY_HOME="$here"
exec "$node" "$script" "$@"
`;

/** Compile the test-only launcher once per source change. */
function shim() {
  if (process.platform !== 'win32') {
    // The same launcher as a shell script, so these journeys also run on Linux.
    const script = path.join(os.tmpdir(), 'milo-fake-agy-shim', 'agy.sh');
    mkdirSync(path.dirname(script), { recursive: true });
    writeFileSync(script, SHELL_SHIM, { mode: 0o755 });
    return script;
  }
  const source = path.join(fixtures, 'agy-shim.cs');
  const out = path.join(os.tmpdir(), 'milo-fake-agy-shim', 'agy.exe');
  if (!existsSync(out) || statSync(out).mtimeMs < statSync(source).mtimeMs) {
    mkdirSync(path.dirname(out), { recursive: true });
    execFileSync(csc, ['/nologo', '/target:exe', `/out:${out}`, source], { windowsHide: true });
  }
  return out;
}

export type FakeAgyState = { signedIn: 'none' | 'consumer' | 'business'; log: string[] };

/**
 * Install the fake CLI at `<localAppData>\agy\bin\agy.exe` (Google's documented default
 * location), so Milo finds it through ordinary discovery with no test hooks.
 */
export function installFakeAgy(localAppData: string, signedIn: FakeAgyState['signedIn'] = 'none') {
  const bin = path.join(localAppData, 'agy', 'bin');
  mkdirSync(bin, { recursive: true });
  const exe = path.join(bin, 'agy.exe');
  copyFileSync(shim(), exe);
  writeFileSync(path.join(bin, 'agy-shim.txt'), `${process.execPath}\n${path.join(fixtures, 'agy.mjs')}\n`);
  writeFileSync(path.join(bin, 'state.json'), JSON.stringify({ signedIn, log: [] }));
  return {
    exe,
    state(): FakeAgyState {
      // The stand-in may be in the middle of writing it.
      for (let tries = 0; ; tries++)
        try {
          return JSON.parse(readFileSync(path.join(bin, 'state.json'), 'utf8'));
        } catch (e) {
          if (tries > 20) throw e;
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
        }
    },
    set(signedInNow: FakeAgyState['signedIn']) {
      const s = this.state();
      s.signedIn = signedInNow;
      writeFileSync(path.join(bin, 'state.json'), JSON.stringify(s));
    },
  };
}

/** Environment that hides any real Antigravity CLI so only the fake one can be discovered. */
export function fakeAgyEnvironment(base: Record<string, string>, localAppData: string) {
  const env: Record<string, string> = { ...base, LOCALAPPDATA: localAppData };
  // Hermetic: no ambient Google credentials from the developer's shell.
  for (const key of ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'AGY_ADC_AUTH', 'GOOGLE_APPLICATION_CREDENTIALS']) delete env[key];
  for (const key of Object.keys(env))
    if (key.toLowerCase() === 'path')
      // The stand-in comes first: Milo also reads the PATH in the registry, where Google's installer enters the real one.
      env[key] = [path.join(localAppData, 'agy', 'bin'), ...env[key].split(';').filter((dir: string) => !/[\\/]agy[\\/]bin\\?$/i.test(dir))].join(';');
  return env;
}
