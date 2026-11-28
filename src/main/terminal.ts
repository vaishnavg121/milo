import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { spawn, type IPty, type IDisposable } from 'node-pty';
import type { TerminalInfo } from '../shared/workspace';

type Session = TerminalInfo & {
  pty: IPty;
  buffer: string;
  cursor: number;
  exited: boolean;
  exitCode: number | null;
  listeners: IDisposable[];
  waiters: ((code: number | null) => void)[];
  closed: boolean;
  /** A directly launched program (not PowerShell) whose child processes must not outlive it. */
  program: boolean;
};
export class TerminalService {
  private sessions = new Map<string, Session>();
  /** Running terminals (id, folder, process id) for the Workspace Hub. */
  list() {
    return [...this.sessions.values()].filter((s) => !s.exited).map((s) => ({ id: s.id, cwd: s.cwd, pid: s.pid }));
  }
  get count() {
    return [...this.sessions.values()].filter((s) => !s.exited).length;
  }
  start(cwd: string, cols: number, rows: number, environment: NodeJS.ProcessEnv = process.env): TerminalInfo {
    const systemRoot = process.env.SystemRoot || 'C:\\Windows';
    const shell = path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    if (process.platform !== 'win32' || !existsSync(shell))
      throw new Error('Windows PowerShell is unavailable.');
    // User shell only; no command, profile, AI payload, or launch command is supplied.
    return this.launch(shell, ['-NoLogo', '-NoProfile'], cwd, cols, rows, environment, false);
  }
  /**
   * Run one validated native program (for example the official Antigravity CLI) directly in a
   * real ConPTY session. Arguments are passed as an array, never through a shell command line,
   * so the session's exit code is the program's own exit code.
   */
  startProgram(
    file: string,
    args: string[],
    cwd: string,
    cols: number,
    rows: number,
    environment: NodeJS.ProcessEnv,
  ): TerminalInfo {
    if (process.platform !== 'win32') throw new Error('Windows is required for this terminal.');
    if (!path.isAbsolute(file) || !existsSync(file))
      throw new Error('The program for this terminal is unavailable.');
    return this.launch(file, args, cwd, cols, rows, environment, true);
  }
  private launch(
    file: string,
    args: string[],
    cwd: string,
    cols: number,
    rows: number,
    environment: NodeJS.ProcessEnv,
    program: boolean,
  ): TerminalInfo {
    // Exited sessions stay readable in their tabs but do not count against the limit.
    if ([...this.sessions.values()].filter((s) => !s.exited).length >= 4)
      throw new Error('Close a terminal tab before opening another (maximum four running).');
    const env = Object.fromEntries(
      Object.entries(environment).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.MILO_TEST_DATA;
    const pty = spawn(file, args, {
      name: 'xterm-256color',
      cwd,
      cols,
      rows,
      env,
      useConpty: true,
      useConptyDll: true,
    });
    const session: Session = {
      id: randomUUID(),
      pid: pty.pid,
      cwd,
      pty,
      buffer: '',
      cursor: 0,
      exited: false,
      exitCode: null,
      listeners: [],
      waiters: [],
      closed: false,
      program,
    };
    session.listeners.push(
      pty.onData((data) => {
        session.cursor += data.length;
        session.buffer = (session.buffer + data).slice(-262144);
      }),
    );
    session.listeners.push(
      pty.onExit(({ exitCode }) => {
        session.exited = true;
        // A session closed by Milo reports no exit code: it was cancelled, not completed.
        session.exitCode = session.closed ? null : exitCode;
        for (const listener of session.listeners) listener.dispose();
        session.listeners = [];
        for (const waiter of session.waiters.splice(0)) waiter(session.exitCode);
      }),
    );
    this.sessions.set(session.id, session);
    return { id: session.id, pid: session.pid, cwd };
  }
  private get(id: string) {
    const session = this.sessions.get(id);
    if (!session) throw new Error('Terminal session is closed. Start a new terminal.');
    return session;
  }
  read(id: string, cursor: number) {
    const s = this.get(id),
      start = s.cursor - s.buffer.length;
    return {
      data: s.buffer.slice(Math.max(0, cursor - start)),
      cursor: s.cursor,
      truncated: cursor < start,
      exited: s.exited,
      exitCode: s.exitCode,
    };
  }
  /** Resolves with the program's exit code, or null when Milo closed the session. */
  exited(id: string): Promise<number | null> {
    const s = this.get(id);
    if (s.exited) return Promise.resolve(s.exitCode);
    return new Promise((resolve) => s.waiters.push(resolve));
  }
  /** Recent output held in memory for display only; never persisted or logged. */
  output(id: string) {
    return this.get(id).buffer;
  }
  isRunning(id: string) {
    const s = this.sessions.get(id);
    return Boolean(s && !s.exited);
  }
  input(id: string, data: string) {
    const s = this.get(id);
    if (s.exited) throw new Error('The shell has exited. Restart the terminal.');
    s.pty.write(data);
    return true;
  }
  resize(id: string, cols: number, rows: number) {
    const s = this.get(id);
    if (!s.exited) s.pty.resize(cols, rows);
    return true;
  }
  close(id: string) {
    const s = this.get(id);
    s.closed = true;
    if (!s.exited && s.program && process.platform === 'win32') {
      // End the program and every process it started, not just the console host.
      try {
        execFileSync(
          path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe'),
          ['/PID', String(s.pid), '/T', '/F'],
          { windowsHide: true, timeout: 5000, stdio: 'ignore' },
        );
      } catch {
        /* Already gone, or Windows refused; pty.kill below still ends the session. */
      }
    }
    if (!s.exited) s.pty.kill();
    for (const listener of s.listeners) listener.dispose();
    s.listeners = [];
    if (!s.exited) {
      s.exited = true;
      s.exitCode = null;
    }
    for (const waiter of s.waiters.splice(0)) waiter(null);
    this.sessions.delete(id);
    return true;
  }
  closeAll() {
    for (const id of this.sessions.keys()) {
      try {
        this.close(id);
      } catch {}
    }
  }
}
