import { useEffect, useSyncExternalStore } from 'react';
import type { CodingRuntime } from '../../shared/antigravity';

/**
 * What the main agent of each conversation is doing right now. The panel that talks to the agent reports it here,
 * and the agent pills and Milo show it, so that they always tell the same story.
 */
export type Work = {
  runtime: CodingRuntime;
  /** The model, or the agent when it uses its usual one. */
  who: string;
  mode: 'chat' | 'work';
  /** `asks`: it waits for an approval or an answer. */
  state: 'thinking' | 'answering' | 'working' | 'asks' | 'stopping';
  doing: string;
  before: string[];
  files: string[];
  startedAt?: string;
  /** Since when it waits for the user: that time is not the agent's work. */
  waitsSince?: string;
  contextPercent?: number | null;
  stop: () => void;
};
const current = new Map<string, Work>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const same = (a: Work | undefined, b: Work | null) =>
  Boolean(a && b) && (['runtime', 'who', 'mode', 'state', 'doing', 'startedAt', 'contextPercent'] as const).every((k) => a![k] === b![k]) && a!.before.join('\n') === b!.before.join('\n') && a!.files.join('\n') === b!.files.join('\n');

/** Reports what the agent of this conversation does; null when it does nothing. */
export function useReportWork(chatId: string | undefined, work: Work | null) {
  useEffect(() => {
    if (!chatId || same(current.get(chatId), work) || (!work && !current.has(chatId))) return;
    const waits = work?.state === 'asks' ? (current.get(chatId)?.waitsSince ?? new Date().toISOString()) : undefined;
    if (work) current.set(chatId, { ...work, waitsSince: waits });
    else current.delete(chatId);
    for (const l of listeners) l();
  });
  useEffect(
    () => () => {
      if (chatId && current.delete(chatId)) for (const l of listeners) l();
    },
    [chatId],
  );
}
export const useWork = (chatId: string) => useSyncExternalStore(subscribe, () => current.get(chatId) || null);
