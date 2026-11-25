import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { installFakeAgy } from './fakeAgy';

const fixtures = path.resolve('tests/fixtures/fake-cli');

/**
 * Install STUB `codex.exe` and `claude.exe` (the compiled test launcher running
 * tests/fixtures/fake-cli/*.mjs) into their own folders. They are put first on PATH for the app,
 * so ordinary discovery finds them before any real CLI.
 */
export function installFakeClis(root: string) {
  // Reuse the compiled test launcher from the Antigravity stand-in.
  const agy = installFakeAgy(path.join(root, 'agy-host'));
  const make = (folder: string, exe: string, script: string) => {
    mkdirSync(folder, { recursive: true });
    copyFileSync(agy.exe, path.join(folder, exe));
    writeFileSync(path.join(folder, 'agy-shim.txt'), `${process.execPath}\n${path.join(fixtures, script)}\n`);
    return folder;
  };
  const codexDir = make(path.join(root, 'codex-bin'), 'codex.exe', 'codex.mjs');
  const claudeDir = make(path.join(root, 'claude-bin'), 'claude.exe', 'claude.mjs');
  const state = (dir: string, file: string) => () =>
    existsSync(path.join(dir, file)) ? JSON.parse(readFileSync(path.join(dir, file), 'utf8')) : { log: [] };
  return {
    codexDir,
    claudeDir,
    codexState: state(codexDir, 'codex-state.json') as () => { signedIn: boolean; log: string[] },
    claudeState: state(claudeDir, 'claude-state.json') as () => { loggedIn: boolean; log: string[] },
  };
}

/** Put the stub folders first on PATH and drop real CLI folders and provider variables. */
export function fakeCliEnvironment(base: Record<string, string>, dirs: string[], extra: Record<string, string> = {}) {
  const env: Record<string, string> = { ...base, ...extra };
  for (const key of Object.keys(env))
    if (/^(OPENAI_|CODEX_|ANTHROPIC_|CLAUDE)/i.test(key)) delete env[key];
  for (const key of Object.keys(env))
    if (key.toLowerCase() === 'path')
      env[key] = [...dirs, ...env[key].split(';').filter((d) => !/OpenAI[\\/]Codex|\.local[\\/]bin/i.test(d))].join(';');
  return env;
}
