import { randomUUID } from 'node:crypto';

export type AgentNewsKind = 'started' | 'asks' | 'answered' | 'finished' | 'stopped' | 'failed';
export type AgentNewsItem = {
  id: string;
  at: string;
  chatId: string;
  /** The agent's id, "milo" for a project in Milo mode, or "team" for one of several agents in a conversation. */
  runtime: string;
  kind: AgentNewsKind;
  /** "Codex is done" */
  title: string;
  /** The beginning of the answer, what it asks, or what went wrong. */
  text: string;
};

/** The beginning of an answer as plain words, for a notification. */
export function brief(text: string, most = 160) {
  const words = text
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(#{1,6}|[-*+>]|\d+\.)\s+/gm, '')
    .replace(/[*`|]|__|~~/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return words.length > most ? `${words.slice(0, most).replace(/\s\S*$/, '')}…` : words;
}

/**
 * One place that hears what every agent does: a turn starts, asks the user, goes on after the answer, and ends.
 * Notifications, the icon by the clock and the phone hang on it. It holds nothing and decides nothing.
 */
export class AgentNews {
  private listeners = new Set<(n: AgentNewsItem) => void>();
  on(listener: (n: AgentNewsItem) => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }
  tell(n: Omit<AgentNewsItem, 'id' | 'at'>) {
    const item = { ...n, id: randomUUID(), at: new Date().toISOString() };
    for (const listener of this.listeners)
      try {
        listener(item);
      } catch {
        // One listener that fails must not keep the others, or the agent's turn, from going on.
      }
  }
}

export type AtWork = { chatId: string; title: string; who: string; /** It waits for the user. */ asks: boolean; auto: boolean };

/** "2 agents are working", for the icon by the clock and the question before quitting. */
export function workLine(all: Pick<AtWork, 'asks'>[]) {
  const asks = all.filter((a) => a.asks).length;
  const busy = all.length - asks;
  const agents = (n: number, one: string, more: string) => `${n} ${n === 1 ? `agent ${one}` : `agents ${more}`}`;
  return [busy ? agents(busy, 'is working', 'are working') : '', asks ? agents(asks, 'waits for you', 'wait for you') : ''].filter(Boolean).join(', ') || 'Nothing is running';
}
