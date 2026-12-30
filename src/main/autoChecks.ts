import { execFile, spawn } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type { AutoCheck, AutoCheckResult } from '../shared/auto';
import { AUTO_LIMITS } from '../shared/auto';
import { acpResourceAllowed } from './antigravityAdapter';
import { installsPackages, isSingleCommand, reviewAction } from './approvalPolicy';

/** Folders that installs and builds fill: their files say nothing about what an agent wrote. */
const GENERATED = /^(\.git|\.milo|node_modules|dist|build|out|target|coverage|__pycache__|\.venv|venv|\.next|\.cache)$/;

/** Project files written since `since`. Agents also write with commands, which their own file lists leave out. */
export async function changedSince(root: string, since: number, max = 200): Promise<string[]> {
  const found: string[] = [];
  const folders = [''];
  for (let seen = 0; folders.length && found.length < max && seen < 20_000; ) {
    const folder = folders.shift()!;
    for (const entry of await readdir(path.join(root, folder), { withFileTypes: true }).catch(() => [])) {
      seen++;
      const name = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!GENERATED.test(entry.name)) folders.push(name);
      } else if (entry.isFile() && ((await stat(path.join(root, name)).catch(() => null))?.mtimeMs ?? 0) >= since) found.push(name);
    }
  }
  return found.slice(0, max);
}

const KEPT = 6000;
/** The end of the output, where results and errors are. */
const tail = (text: string) => {
  // eslint-disable-next-line no-control-regex
  const clean = text.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '').trim();
  return clean.length > KEPT ? `[…]\n${clean.slice(-KEPT)}` : clean;
};

function endTree(pid: number | undefined) {
  if (!pid) return;
  if (process.platform === 'win32')
    execFile(`${process.env.SystemRoot || 'C:\\Windows'}\\System32\\taskkill.exe`, ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 5000 }, () => {});
  else
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {}
}

/**
 * Milo's own evidence: it runs the check itself instead of trusting the agent's word. A command runs
 * only when the approval rules would let an agent run it without a card, so a check can never do more.
 */
export async function runCheck(root: string, check: AutoCheck, options: { installs: boolean; signal?: AbortSignal; timeoutMs?: number; env?: NodeJS.ProcessEnv; /** The end of its output so far. */ output?: (text: string) => void }): Promise<AutoCheckResult> {
  const result = (status: AutoCheckResult['status'], detail: string): AutoCheckResult => ({ check, status, detail });
  if (check.type === 'file') {
    const file = path.resolve(root, check.path);
    if (path.relative(root, file).startsWith('..') || !(await acpResourceAllowed(root, file))) return result('refused', 'This path is outside the project or protected.');
    const info = await stat(file).catch(() => null);
    if (!info) return result('failed', `${check.path} does not exist.`);
    return info.isFile() && !info.size ? result('failed', `${check.path} is empty.`) : result('passed', '');
  }
  const { command } = check;
  if (!isSingleCommand(command)) return result('refused', 'A check must be one simple command, without &&, pipes, redirects, variables or single quotes.');
  const verdict = await reviewAction('serious', root, { kind: 'command', command, shell: 'unknown' });
  if (verdict.ask && !(options.installs && (await installsPackages(root, command, 'unknown')))) return result('refused', verdict.why);
  if (options.signal?.aborted) return result('failed', 'Stopped before it ran.');
  const limit = options.timeoutMs ?? AUTO_LIMITS.checkMs;
  return new Promise((resolve) => {
    // cmd.exe on Windows (npm is a .cmd there); the rules above already read the command that way.
    const child = spawn(command, { cwd: root, shell: true, windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'], env: { ...(options.env || process.env), CI: '1', NO_COLOR: '1' } });
    let output = '';
    let ended = '';
    const take = (chunk: Buffer) => {
      output = (output + chunk.toString('utf8')).slice(-200_000);
      options.output?.(output.slice(-4000));
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    const stop = (why: string) => {
      ended = why;
      endTree(child.pid);
      // A program that left the group can hold the output open: do not wait for it for ever.
      setTimeout(() => finish(null), 5000).unref();
    };
    const timer = setTimeout(() => stop(`It did not end within ${Math.round(limit / 1000)} s. A check has to end by itself.`), limit);
    const abort = () => stop('Stopped.');
    options.signal?.addEventListener('abort', abort, { once: true });
    let done = false;
    const finish = (code: number | null, error = '') => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
      const text = tail(output);
      if (ended || error) resolve(result('failed', [ended || error, text].filter(Boolean).join('\n')));
      else resolve(result(code === 0 ? 'passed' : 'failed', code === 0 ? text : `Exit code ${code}.\n${text}`));
    };
    child.on('error', (e) => finish(null, e.message));
    child.on('close', (code) => finish(code));
  });
}

/** Test files that pass whatever the code does: `console.assert` only prints a line when something is wrong. */
export async function emptyTests(root: string, files: string[]): Promise<string[]> {
  const found: string[] = [];
  for (const f of new Set(files.map((x) => x.replaceAll('\\', '/')))) {
    if (!/\.(test|spec)\.[cm]?[jt]sx?$/.test(f)) continue;
    const text = await readFile(path.join(root, f), 'utf8').catch(() => '');
    if (!/\bconsole\.assert\s*\(/.test(text)) continue;
    if (!/(?<!console\.)\bassert(\.\w+)*\s*\(|\b(expect|equal|strictEqual|deepEqual|deepStrictEqual|notEqual|match|throws|rejects|ok)\s*\(|\bthrow\b|\bprocess\.exit/.test(text.replace(/console\.assert/g, ''))) found.push(f);
  }
  return found;
}

/**
 * A step that writes tests has to pass them, also when its plan only asks whether the files are there.
 * `plainNode`: "npm test" means nothing else than Node's own tests in this project.
 */
export function withTests(checks: AutoCheck[], files: string[], plainNode = false): AutoCheck[] {
  const plain = files.map((f) => f.replaceAll('\\', '/').replace(/^\.\//, '')).filter((f) => /^[\w./-]+$/.test(f) && !f.includes('..'));
  const js = plain.filter((f) => /\.(test|spec)\.[cm]?js$/.test(f)).slice(0, 5);
  // Without names Node runs every test file in the folder, also a broken trial that nobody can delete.
  // "npm test" also needs a package.json, which another step may only be writing.
  const every = (c: AutoCheck) => c.type === 'command' && (c.command.trim() === 'node --test' || (plainNode && !plain.includes('package.json') && /^npm (run )?test$/.test(c.command.trim())));
  if (js.length && checks.some(every)) {
    const own: AutoCheck = { type: 'command', command: `node --test ${js.join(' ')}` };
    return [...checks.filter((c) => !every(c) && !(c.type === 'command' && c.command === own.command)), own];
  }
  if (checks.some((c) => c.type === 'command')) return checks;
  if (js.length) return [...checks, { type: 'command', command: `node --test ${js.join(' ')}` }];
  return plain.some((f) => /(^|\/)test_\w+\.py$/.test(f)) ? [...checks, { type: 'command', command: 'python -m unittest' }] : checks;
}

/** Words of a section that is only announced. */
const LATER = /\b(coming soon|under construction|not (?:yet )?implemented|placeholder|will (?:go|be (?:added|available)) here|to be added|lorem ipsum)\b/i;
/** “This section will appear here soon” announces a part; “Finished books will appear here” is how an empty list should speak. */
const SOON = /\b(?:section|view|page|screen|tab|part|feature|content|text)s? (will (?:appear|be shown|be) here)\b|\b(will (?:appear|be shown|be) here soon)\b/i;
/** The words with which a page only announces a part of itself. */
export const announced = (text: string) => {
  const found = LATER.exec(text) || SOON.exec(text);
  return found ? found[1] || found[2] : null;
};
