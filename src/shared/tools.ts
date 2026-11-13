import type { TerminalInfo } from './workspace';
export type ToolLaunch = {
  id: string;
  kind: 'terminal' | 'browser';
  workspaceId?: string;
  title: string;
  terminal?: TerminalInfo;
  command?: string;
  interactiveCommand?: string;
};
export interface ToolOperations {
  'tools.take': { input: undefined; output: ToolLaunch | null };
}
