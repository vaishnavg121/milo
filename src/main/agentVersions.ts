import { version as miloVersion } from '../../package.json';
import type { AgentVersionView, VersionedAgent } from '../shared/agentVersions';
import type { Repository } from './database';
import { checkAgent, type AgentCheck, type CheckedAgent, type CheckResult } from './agentCheck';

/**
 * Versions that were checked by hand with the real services (docs/reports/MILO_CODEX_CLAUDE_CODE_INTEGRATION_REPORT.md
 * and docs/RUNTIMES_CURSOR.md), so Milo does not try them again. Every other version is tried by Milo itself.
 */
export const VERIFIED_VERSIONS: Record<VersionedAgent, RegExp> = {
  codex: /^0\.172\.0$/,
  'claude-code': /^2\.1\.332$/,
  cursor: /^2026\.11\.22-e9042b2$/,
  opencode: /^2\.0\./,
};
export const agentName: Record<VersionedAgent, string> = { codex: 'Codex', 'claude-code': 'Claude Code', cursor: 'Cursor', opencode: 'OpenCode' };

/** Why an agent may not work: `chat` stops everything, `work` only what changes files. Empty when it may. */
export type VersionLimits = { checking: boolean; chat: string; work: string };
type Saved = { version: string; milo: string; check: AgentCheck; allowed?: boolean };
const fine: CheckResult = { state: 'passed', what: '' };
const FREE: VersionLimits = { checking: false, chat: '', work: '' };

/**
 * Which versions of the agents may work. A new version works at once: Milo tries it (`agentCheck.ts`) as soon as it
 * finds it, or at the latest before its first message, and remembers a version that passed. One that did not pass is
 * tried again the next time Milo starts, and whenever the user asks.
 */
export class AgentVersions {
  private checks = new Map<VersionedAgent, Saved>();
  private running = new Map<string, Promise<void>>();

  constructor(
    private repo: Pick<Repository, 'setting' | 'saveSetting'>,
    private deps: { check?: typeof checkAgent; /** A result is there. */ changed?: (agent: VersionedAgent) => void; milo?: string } = {},
  ) {}

  private saved(agent: VersionedAgent, version: string): Saved | null {
    const found = this.checks.get(agent) || this.repo.setting<Saved | null>(`agents.versionCheck/${agent}`, null);
    // A new Milo may start the agents in another way, so its first start tries them again.
    return found?.version === version && found.milo === (this.deps.milo || miloVersion) ? found : null;
  }

  private keep(agent: VersionedAgent, version: string, check: AgentCheck, extra: { allowed?: boolean; always?: boolean } = {}) {
    const saved: Saved = { version, milo: this.deps.milo || miloVersion, check, ...(extra.allowed ? { allowed: true } : {}) };
    this.checks.set(agent, saved);
    const passed = check.chat.state === 'passed' && check.work.state === 'passed';
    this.repo.saveSetting(`agents.versionCheck/${agent}`, passed || extra.allowed || extra.always ? saved : null);
    this.deps.changed?.(agent);
  }

  /** Try this version if Milo does not know it yet. Everybody who asks at the same time waits for the same check. */
  async ensure(agent: VersionedAgent, executable: string | null | undefined, version: string, again = false): Promise<void> {
    const key = `${agent}:${version}`;
    const running = this.running.get(key);
    if (running) return running;
    if (agent === 'cursor' || !executable || !version) return;
    if (!again && (VERIFIED_VERSIONS[agent].test(version) || this.saved(agent, version))) return;
    const work = (this.deps.check || checkAgent)(agent as CheckedAgent, executable, version)
      .catch((e: Error): AgentCheck => {
        const result: CheckResult = { state: 'unknown', what: e.message };
        return { chat: result, work: result };
      })
      .then((check) => {
        this.running.delete(key);
        this.keep(agent, version, check);
      });
    this.running.set(key, work);
    return work;
  }

  /** An agent broke a limit while it worked: this version stays off until the user has it tried again. */
  broke(agent: VersionedAgent, version: string, what: string) {
    const result: CheckResult = { state: 'failed', what };
    this.keep(agent, version, { chat: result, work: result }, { always: true });
  }

  /** The user lets a version work although Milo could not finish its check. A limit that did not hold cannot be allowed. */
  allow(agent: VersionedAgent, version: string) {
    if (this.view(agent, version).state !== 'unfinished') throw Error('This version cannot be allowed.');
    this.keep(agent, version, this.saved(agent, version)!.check, { allowed: true });
  }

  forget(agent: VersionedAgent) {
    this.checks.delete(agent);
    this.repo.saveSetting(`agents.versionCheck/${agent}`, null);
  }

  limits(agent: VersionedAgent, version: string): VersionLimits {
    if (this.running.has(`${agent}:${version}`)) return { ...FREE, checking: true };
    const saved = this.saved(agent, version);
    if (!saved) return FREE; // Known, or tried before its first message.
    const name = `${agentName[agent]} ${version}`;
    const reason = (r: CheckResult, chat: boolean) =>
      r.state === 'passed' || (r.state === 'unknown' && saved.allowed)
        ? ''
        : r.state === 'unknown'
          ? `Milo could not finish its safety check of ${name}: ${r.what.replace(/\.$/, '')}. Try it again in Settings > AI & Agents, or allow this version there.`
          : chat
            ? `${name} is switched off in Milo because ${r.what}. Milo tries it again when you update it, and other agents still work.`
            : `${name} works only in Chat mode in Milo. Work mode is off because ${r.what} when Milo tried it. An update may fix it, and other agents still work.`;
    // OpenCode is connected for both modes at once, so either all of it works or nothing.
    const chat = reason(saved.check.chat, true) || (agent === 'opencode' ? reason(saved.check.work, true) : '');
    return { checking: false, chat, work: chat || reason(saved.check.work, false) };
  }

  view(agent: VersionedAgent, version: string): AgentVersionView {
    if (!version) return { version, state: 'none', text: '' };
    const { checking, chat, work } = this.limits(agent, version);
    const saved = this.saved(agent, version);
    const found = saved ? [saved.check.chat, saved.check.work] : [fine];
    if (checking) return { version, state: 'checking', text: `Milo is trying ${agentName[agent]} ${version} for the first time. This takes a few seconds and uses nothing of your plan.` };
    if (saved?.allowed) return { version, state: 'allowed', text: `You allowed version ${version}, although Milo could not finish its safety check.` };
    if (found.some((r) => r.state === 'failed')) return { version, state: chat ? 'blocked' : 'limited', text: chat || work };
    if (chat || work) return { version, state: 'unfinished', text: (chat || work).replace(/ Try it again in .*$/, ' Try it again, or decide yourself to use it.') };
    if (agent === 'cursor') return { version, state: 'ready', text: 'Cursor cannot be tried without your account, so Milo watches it: it runs read-only, and it is stopped if it changes a file.' };
    return { version, state: 'ready', text: saved ? `Milo tried version ${version} itself: it stays in the open folder and asks before it changes anything.` : '' };
  }
}
