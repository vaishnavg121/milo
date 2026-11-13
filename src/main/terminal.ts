import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { spawn, type IPty, type IDisposable } from 'node-pty';
import type { TerminalInfo } from '../shared/workspace';

type Session = TerminalInfo & {
  pty: IPty;
  buffer: string;
  cursor: number;
  exited: boolean;
  exitCode: number | null;
  listeners: IDisposable[];
};
export class TerminalService {
  private sessions = new Map<string, Session>();
  get count() {
    return [...this.sessions.values()].filter((s) => !s.exited).length;
  }
  start(cwd: string, cols: number, rows: number, environment: NodeJS.ProcessEnv = process.env): TerminalInfo {
    if (this.sessions.size >= 4)
      throw new Error('Close a terminal tab before opening another (maximum four).');
    const systemRoot = process.env.SystemRoot || 'C:\\Windows';
    const shell = path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    if (process.platform !== 'win32' || !existsSync(shell))
      throw new Error('Windows PowerShell is unavailable.');
    const env = Object.fromEntries(
      Object.entries(environment).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.MILO_TEST_DATA;
    // User shell only; no command, profile, AI payload, or launch command is supplied.
    const pty = spawn(shell, ['-NoLogo', '-NoProfile'], {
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
        session.exitCode = exitCode;
        for (const listener of session.listeners) listener.dispose();
        session.listeners = [];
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
    if (!s.exited) s.pty.kill();
    for (const listener of s.listeners) listener.dispose();
    s.listeners = [];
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
