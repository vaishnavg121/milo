import { mkdtemp, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { CliRuntimeService } from '../../src/main/cliRuntimeService';
import type { AccountStatus } from '../../src/shared/accounts';
import type { CliAccount, CliDetection, CliModel, CliRuntimeId } from '../../src/shared/runtimes';

export type FakeClaude = { sent?: string; cwd?: string; start: (t: string) => void; stop: () => void; stopped: boolean; event: (e: any) => void; exit: (code: number | null, gotResult: boolean) => void };

/**
 * The real CliRuntimeService and database with STUB runtimes: no CLI process starts. Sign-in,
 * models and logout behave as the stand-ins are told; every published account status is kept.
 */
export async function cliServiceFixture(extra: Partial<ConstructorParameters<typeof CliRuntimeService>[3]> = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-cli-service-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const claudes: FakeClaude[] = [];
  const published: AccountStatus[] = [];
  const keys = new Map<CliRuntimeId, string>();
  let codexClosed: (reason: string) => void = () => {};
  const account = (signedIn: boolean, extra: Partial<CliAccount> = {}): CliAccount => ({
    checked: true, checkedAt: new Date().toISOString(), signedIn, method: signedIn ? 'chatgpt' : 'none', plan: signedIn ? 'plus' : null, error: '', email: signedIn ? 'person@example.invalid' : null, ...extra,
  });
  const stub = {
    codexSignedIn: true,
    claudeSignedIn: true,
    modelCalls: 0,
    modelsFail: false,
    models: [
      { id: 'alpha', name: 'Alpha', efforts: ['low', 'high'], defaultEffort: 'low', verified: true, images: false, isDefault: true },
      { id: 'beta', name: 'Beta', efforts: ['medium'], defaultEffort: 'medium', verified: true, images: false },
    ] as CliModel[],
    logoutCalls: 0,
  };
  const codex = {
    stopped: false,
    interruptRefused: false,
    events: null as null | { notification: (m: string, p: any) => void },
    start: async () => account(stub.codexSignedIn),
    readAccount: async () => account(stub.codexSignedIn),
    models: async () => {
      stub.modelCalls++;
      if (stub.modelsFail) throw Error('model/list failed');
      return structuredClone(stub.models);
    },
    requireSandbox: async () => {},
    rateLimits: async () => [],
    hasThread: () => true,
    startThread: async (_r: string, _m: string, _model: unknown, events: any) => {
      codex.events = events;
      codex.threadsStarted++;
      return 'thread-1';
    },
    sentTexts: [] as string[],
    threadsStarted: 0,
    startTurn: async (_thread: string, text: string) => {
      codex.sentTexts.push(text);
      return 'turn-1';
    },
    interrupt: async () => {
      if (codex.interruptRefused) throw Error('no such turn');
    },
    logout: async () => {
      stub.logoutCalls++;
      stub.codexSignedIn = false;
      return account(false);
    },
    close: () => {},
  };
  const service = new CliRuntimeService(
    repo,
    { root: () => root, snapshot: () => ({ recent: [{ id: 'ws', path: root, name: path.basename(root), openedAt: '' }], activeId: 'ws', tabs: [], activeFile: null }) } as never,
    {
      has: (r) => keys.has(r),
      get: async (r) => keys.get(r) || null,
      set: async (r, k) => void keys.set(r, k),
      remove: async (r) => void keys.delete(r),
    },
    {
      approvals: { register: async () => ({ config: '{}', release: () => {} }) } as never,
      dataRoot: path.join(root, 'cli'),
      openUrl: async () => {},
      executionOverride: true,
      publish: (status) => published.push(status),
      claudeStatus: async () => ({ ...account(stub.claudeSignedIn), method: stub.claudeSignedIn ? 'claude.ai' : 'none', plan: stub.claudeSignedIn ? 'pro' : null }),
      makeClaudeTurn: (_exe, _cred, _opts, _cwd, onEvent, onExit) => {
        const turn: FakeClaude = { cwd: _cwd, stopped: false, start: (t: string) => void (turn.sent = t), stop: () => {}, event: onEvent, exit: onExit };
        claudes.push(turn);
        return turn as never;
      },
      makeCodex: (_exe, _cred, closed) => {
        codexClosed = closed;
        return codex as never;
      },
      ...extra,
    },
  );
  // Stand-in detection: no real CLI is started by these tests.
  service.detect = async (runtime: CliRuntimeId) => {
    const detection: CliDetection = { installed: true, path: `C:\\stub\\${runtime}.exe`, version: '0.0.0-stub', error: '', source: 'default', configuredPath: null };
    (service as any).detections.set(runtime, detection);
    return detection;
  };
  const chat = () => {
    const id = randomUUID();
    const at = new Date().toISOString();
    repo.db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run(id, 'test chat', null, 0, at, at);
    return id;
  };
  const assistant = (id: string) => repo.chat(id).messages.filter((m) => m.role === 'assistant');
  /** Poll state until the model list settles (it loads in the background). */
  const settled = async (runtime: CliRuntimeId, id: string) => {
    for (let i = 0; i < 50; i++) {
      const s = await service.state(runtime, id);
      if (s.modelsStatus !== 'loading') return s;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw Error('models never settled');
  };
  return {
    root, service, repo, claudes, codex, stub, published, keys, chat, assistant, settled,
    crashCodex: (reason: string) => codexClosed(reason),
    close: async () => {
      service.close();
      repo.close();
      await rm(root, { recursive: true, force: true }).catch(() => {});
    },
  };
}
