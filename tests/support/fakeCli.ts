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
  // Cursor's layout: launchers in the root, the program in versions/<version>/ (node.exe + index.js).
  const cursorDir = path.join(root, 'cursor-bin');
  const cursorVersion = make(path.join(cursorDir, 'versions', '2026.11.22-e9042b2'), 'node.exe', 'cursor.mjs');
  writeFileSync(path.join(cursorVersion, 'index.js'), '// STUB: the shim runs tests/fixtures/fake-cli/cursor.mjs\n');
  writeFileSync(path.join(cursorDir, 'cursor-agent.cmd'), '@rem STUB launcher (Milo starts versions\\<version>\\node.exe directly)\r\n');
  const state = (dir: string, file: string) => () => {
    // The stand-in rewrites its file in place, so a read can land while it is empty or half written.
    for (const end = Date.now() + 2000; ; )
      try {
        return existsSync(path.join(dir, file)) ? JSON.parse(readFileSync(path.join(dir, file), 'utf8')) : { log: [] };
      } catch (e) {
        if (Date.now() > end) throw e;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
      }
  };
  return {
    codexDir,
    claudeDir,
    codexState: state(codexDir, 'codex-state.json') as () => { signedIn: boolean; log: string[] },
    claudeState: state(claudeDir, 'claude-state.json') as () => { loggedIn: boolean; log: string[] },
    cursorDir,
    cursorState: state(cursorVersion, 'cursor-state.json') as () => { signedIn: boolean; log: string[] },
  };
}

/** Put the stub folders first on PATH and drop real CLI folders and provider variables. */
export function fakeCliEnvironment(base: Record<string, string>, dirs: string[], extra: Record<string, string> = {}) {
  const env: Record<string, string> = { ...base, ...extra };
  for (const key of Object.keys(env))
    if (/^(OPENAI_|CODEX_|ANTHROPIC_|CLAUDE|CURSOR_)/i.test(key)) delete env[key];
  for (const key of Object.keys(env))
    if (key.toLowerCase() === 'path')
      env[key] = [...dirs, ...env[key].split(path.delimiter).filter((d) => !existsSync(path.join(d, 'opencode.exe')) && !existsSync(path.join(d, 'node_modules', '@opencode', 'cli', 'bin', 'opencode.exe'))).filter((d) => !/OpenAI[\\/]Codex|\.local[\\/]bin|cursor-agent/i.test(d))].join(path.delimiter);
  return env;
}
