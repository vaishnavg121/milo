import type { TerminalInfo } from './workspace';
export type ToolLaunch = {
  id: string;
  kind: 'terminal' | 'browser';
  workspaceId?: string;
  title: string;
  terminal?: TerminalInfo;
  /** Unique per request, so asking again focuses an existing tab. */
  request?: string;
  profile?: 'antigravity-cli' | 'antigravity-signin';
  command?: string;
  interactiveCommand?: string;
};
export interface ToolOperations {
  'tools.take': { input: undefined; output: ToolLaunch | null };
}
