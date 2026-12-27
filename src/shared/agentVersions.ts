import type { CliRuntimeId } from './runtimes';

/** Agents whose versions Milo tries before they work. Cursor offers no way to be tried without an account. */
export type VersionedAgent = CliRuntimeId | 'opencode';

export type AgentVersionView = {
  version: string;
  /**
   * ready: it may work. checking: Milo is trying it now. limited: only Chat mode. blocked: a limit did not hold.
   * unfinished: Milo could not find out, and the user may decide. allowed: the user decided to use it anyway.
   */
  state: 'none' | 'ready' | 'checking' | 'limited' | 'blocked' | 'unfinished' | 'allowed';
  /** One or two sentences for the user; empty when there is nothing to say. */
  text: string;
};

export interface AgentVersionOperations {
  /** `again` tries the installed version once more; `allow` asks the user and lets an unfinished one work. */
  'agents.version': { input: { agent: VersionedAgent; action: 'look' | 'again' | 'allow' }; output: AgentVersionView };
}
