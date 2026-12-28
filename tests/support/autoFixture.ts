import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { ConversationProjects } from '../../src/main/conversationProjects';
import { AutoService } from '../../src/main/autoService';
import type { TurnResult } from '../../src/main/cliRuntimeService';
import type { Evaluate } from '../../src/main/autoRouter';
import type { AutoRun, AutoRuntime } from '../../src/shared/auto';
import type { CliRateLimit, CliRoute, CliRuntimeId } from '../../src/shared/runtimes';

export type Turn = { runtime: AutoRuntime; route: CliRoute; model: string; effort: string | null; mode: string; chatId: string; text: string; folder: string; role: 'lead' | 'worker' | 'tester' };
type Answer = string | Partial<TurnResult> | Error;
export const json = (value: unknown) => `Here it is.\n\`\`\`json\n${JSON.stringify(value)}\n\`\`\``;
export const step = (title: string, command = 'node --test', difficulty = 'normal') => ({ title, goal: `Build ${title}.`, difficulty, checks: [{ type: 'command', command }] });

/** The real AutoService, database and checks; the agents answer as the test's script says. */
/** The primary agent answers beside the work; a test that says nothing about it wants everything it writes done. */
export const answered = (turn: Turn) => /# Now: answer the user\n/.test(turn.text) && /Where the project stands/.test(turn.text);
export async function autoFixture(script: (turn: Turn, n: number) => Answer | Promise<Answer>, jev: Evaluate | null = null, extra: object = {}, extraTalk = false) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-auto-'));
  const folder = path.join(root, 'project');
  await mkdir(folder);
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const state = {
    signedIn: { codex: true, 'claude-code': true } as Record<string, boolean>,
    limits: {} as Record<string, CliRateLimit[]>,
    accounts: { codex: ['subscription'], 'claude-code': ['subscription'], opencode: [] } as Record<string, string[]>,
    /** Other models than the usual ones; null keeps those. */
    models: (_runtime: AutoRuntime): object[] | null => null,
    /** The small test of free models. */
    tryout: undefined as undefined | ((base: string, text: string, due: (m: string) => boolean, stop: AbortSignal, each: (d: { model: string; name: string; folder: string; text: string; seconds: number; error: string }) => void) => Promise<unknown>),
  };
  const turns: Turn[] = [];
  const stops: string[] = [];
  const pending = new Map<string, () => void>();
  const usual = (runtime: AutoRuntime) => (runtime === 'codex'
        ? [{ id: 'gpt-big', name: 'GPT Big', efforts: ['low', 'medium', 'high'], isDefault: true }, { id: 'gpt-mini', name: 'GPT Mini', efforts: ['low', 'medium'] }]
        : [{ id: 'default', name: 'Default model', efforts: ['low', 'high'] }, { id: 'opus', name: 'Opus (alias)', efforts: ['low', 'high'] }, { id: 'haiku', name: 'Haiku (alias)', efforts: ['low', 'high'] }]);
  const cli = {
    namedAccounts: (runtime: CliRuntimeId) => state.accounts[runtime].map((route, i) => ({ route: route as CliRoute, name: i ? `Account ${i + 1}` : 'Main account', main: !i, isDefault: !i })),
    status: async (runtime: CliRuntimeId, _refresh?: boolean, route: CliRoute = 'subscription') => ({
      detection: { installed: true }, account: { checked: true, signedIn: state.signedIn[runtime] }, gate: { executionEnabled: true, reason: '', workEnabled: true, workReason: '' }, rateLimits: state.limits[`${runtime}:${route}`] || [],
    }),
    models: async (runtime: AutoRuntime, _route: string, _chatId: string, allow?: (model: string, local: boolean) => boolean) => {
      const given = state.models(runtime) as { id: string; privacy?: string }[] | null;
      if (runtime !== 'opencode' || !given) return given ?? usual(runtime);
      // Models that only exist in tests, such as “free/a”, count as private; real names go through the real rules.
      return given.map((m) => (m.privacy || !/^(free|x)\//.test(m.id) ? m : { ...m, privacy: 'private' })).filter((m) => /^(free|x)\//.test(m.id) || !allow || allow(m.id, m.privacy === 'here'));
    },
    sendAndWait: async (runtime: AutoRuntime, chatId: string, text: string): Promise<TurnResult> => {
      const choice = repo.setting<any>(`cliRuntime.choice/${chatId}/${runtime}`, {});
      const mode = repo.setting<string>(`chat.mode/${chatId}`, '');
      const turn: Turn = { runtime, route: choice.route, model: choice.model, effort: choice.effort ?? null, mode, chatId, text, folder, role: mode === 'chat' ? 'lead' : /You are the tester/.test(text) ? 'tester' : 'worker' };
      turns.push(turn);
      const stopped = new Promise<Answer>((resolve) => pending.set(chatId, () => resolve({ outcome: 'stopped' })));
      const wants = answered(turn) && !extraTalk ? json({ message: 'I pass it on.', change: /# The user just wrote\n([\s\S]*?)\n\n/.exec(text)?.[1] || text.slice(0, 200) }) : null;
      const answer = await Promise.race([Promise.resolve(wants ?? script(turn, turns.length)), stopped]);
      pending.delete(chatId);
      if (answer instanceof Error) throw answer;
      // A builder changes the project, unless the test says what it changed.
      if (turn.role === 'worker' && (typeof answer === 'string' || (answer.outcome ?? 'complete') === 'complete') && !(typeof answer === 'object' && answer.files)) await writeFile(path.join((projects.get(chatId) as { path: string }).path, "work.js"), `// ${turns.length}\n`);
      return { outcome: 'complete', text: '', issue: null, usage: null, files: [], ...(typeof answer === 'string' ? { text: answer } : answer) };
    },
    stop: async (chatId: string) => {
      stops.push(chatId);
      pending.get(chatId)?.();
    },
    live: () => null,
    get tryout() {
      return state.tryout;
    },
  };
  const projects = new ConversationProjects(repo, { dataRoot: root, recent: () => [], toolsPath: () => null, busy: () => null, detach: () => {} });
  const active: boolean[] = [];
  const make = () => new AutoService(repo, { cli: cli as never, projects, jev: () => jev, active: (on) => active.push(on), ...extra });
  const chatId = repo.createChat('Auto').id;
  projects.set(chatId, { kind: 'path', path: folder });
  let auto = make();
  const run = () => auto.view(chatId).run as AutoRun;
  /** Wait until the run is in one of these states. */
  const until = async (...status: string[]) => {
    // A busy Windows computer needs its time for the real checks.
    for (const end = Date.now() + 90_000; Date.now() < end; ) {
      if (status.includes(run()?.status) && !auto.view(chatId).answering) return run();
      await new Promise((r) => setTimeout(r, 10));
    }
    throw Error(`still ${run()?.status} (${run()?.phase}): ${run()?.log.map((l) => l.text).join(' | ')}`);
  };
  return {
    root, folder, repo, projects, state, turns, stops, active, chatId, until, run,
    get auto() { return auto; },
    reopen: () => { auto.close(); auto = make(); return auto; },
    said: () => repo.chat(chatId).messages.filter((m) => m.role === 'assistant').map((m) => m.content),
    close: async () => {
      auto.close();
      await new Promise((r) => setTimeout(r, 30));
      repo.close();
      await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
    },
  };
}
