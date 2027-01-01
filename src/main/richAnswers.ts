import type { CodingRuntime } from '../shared/antigravity';
import { RICH_NOTE } from '../shared/rich';
import type { Repository } from './database';
import type { HandoffService } from './handoffService';

type Remind = ReturnType<HandoffService['remind']>;
/**
 * Tells each agent of a conversation once that its answers can hold graphs, examples and quizzes, and again after its
 * own session was summarised or started anew. Agents that build something by themselves are not told.
 */
export async function withRich(repo: Repository, chatId: string, runtime: CodingRuntime, /** The agent takes the conversation over, in a session that may be new. */ queued: boolean, other: Remind): Remind {
  const known = await other;
  if (['auto.parent', 'team.parent'].some((k) => repo.setting<string | null>(`${k}/${chatId}`, null))) return known;
  const key = `chat.rich/${chatId}/${runtime}`;
  const compacted = Boolean(repo.setting<string | null>(`chat.compacted/${chatId}/${runtime}`, null));
  if (!compacted && !queued && repo.setting(key, false)) return known;
  return {
    text: [known?.text, RICH_NOTE].filter(Boolean).join('\n\n'), files: known?.files || [],
    delivered: () => {
      known?.delivered();
      repo.saveSetting(key, true);
    },
  };
}
