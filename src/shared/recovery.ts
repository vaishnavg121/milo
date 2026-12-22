import type { CodingRuntime } from './antigravity';
export type RecoveryCheckpoint = {
  id: string;
  sourceChatId: string;
  workspaceId: string;
  createdAt: string;
  sourceRuntime: CodingRuntime;
  sourceProfileId: string | null;
  text: string;
  fingerprint: string;
  files: { path: string; status: string; sha256: string | null }[];
  warnings: string[];
};
export interface RecoveryOperations {
  'recovery.prepare': {
    input: { workspaceId: string; chatId: string };
    output: RecoveryCheckpoint;
  };
  'recovery.accept': {
    input: { id: string; runtime: CodingRuntime; profileId?: string; approved: boolean };
    output: { chatId: string; draft: string };
  };
}
