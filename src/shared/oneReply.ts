/**
 * OpenCode writes a new message for each request to its model. The user reads them as one answer: what the agent did and
 * said, in that order, under one name.
 */
type Shown = { id: string; role: string; agentId?: string | null; state?: string; content: string; toolEvents: unknown };
export type Part<M> = {
  message: M;
  /** Its name and picture stand here. */
  first: boolean;
  /** The end of the answer: what belongs to all of it stands here. */
  last: boolean;
  /** Messages that are shown as a part of this one, so that a search still finds them. */
  also: string[];
  /** All that the agent said in this answer. */
  said: string;
};

/** These write one message for each answer. OpenCode's own messages carry the name of its agent, such as "build". */
export const ONE_MESSAGE = /^(?:codex|claude-code|cursor|opencode|milo:.*)$/;
export const isPart = (m: { role: string; agentId?: string | null }) => m.role === 'assistant' && !ONE_MESSAGE.test(m.agentId || 'opencode');

export function answersOf<M extends Shown>(messages: M[]): Part<M>[] {
  const out: Part<M>[] = [];
  let reply: M[] = [];
  const close = () => {
    if (!reply.length) return;
    const said = reply.map((m) => m.content.trim()).filter(Boolean).join('\n\n');
    const newest = reply.at(-1)!;
    const parts: Part<M>[] = [];
    let steps: { id?: string }[] = [];
    let also: string[] = [];
    for (const m of reply) {
      const own = (Array.isArray(m.toolEvents) ? (m.toolEvents as { id?: string }[]) : []).filter(Boolean).map((s) => (reply.length > 1 ? { ...s, id: `${m.id}/${s.id}` } : s));
      const end = m === newest;
      // Its words come before the steps they announce, and steps without words between them belong together.
      if (reply.length > 1 && m.content.trim() && own.length) {
        parts.push({ message: { ...m, state: 'complete', toolEvents: steps }, first: false, last: false, also, said });
        steps = own;
        also = [];
        if (end) parts.push({ message: { ...m, id: `${m.id}/steps`, content: '', toolEvents: steps }, first: false, last: false, also, said });
      } else if (m.content.trim() || end || m.state === 'error') {
        parts.push({ message: { ...m, toolEvents: [...steps, ...own] }, first: false, last: false, also, said });
        steps = [];
        also = [];
      } else {
        steps.push(...own);
        also.push(m.id);
      }
    }
    parts[0].first = true;
    parts.at(-1)!.last = true;
    out.push(...parts);
    reply = [];
  };
  for (const m of messages) {
    if (isPart(m)) reply.push(m);
    else {
      close();
      out.push({ message: m, first: true, last: true, also: [], said: m.content });
    }
  }
  close();
  return out;
}

type Call = { name?: string; target?: string; status?: string; kind?: string; detail?: string };
/** So often the same step in a row brings nothing new. A command may be a wait for something. */
const SAME_LOOK = 4;
const SAME_COMMAND = 8;
/** The step that an agent repeats without a word between and with the same result, when it goes round in circles; null when it does not. */
export function circling(messages: Shown[]): { name: string; target: string; times: number } | null {
  let times = 0;
  let same = '';
  let step: Call = {};
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role !== 'assistant') break;
    const calls = (Array.isArray(m.toolEvents) ? (m.toolEvents as Call[]) : []).filter((t) => t && t.kind !== 'plan' && !/^(?:running|pending|streaming)$/.test(t.status || ''));
    for (const c of [...calls].reverse()) {
      const key = [c.name, c.target, c.detail].join('\n');
      if (same && key !== same) return enough();
      same = key;
      step = c;
      times++;
    }
    if (m.content.trim()) break;
  }
  return enough();
  function enough() {
    // Without a target nobody can tell whether it is the same step, and one file can take many edits.
    return step.target && step.kind !== 'file-change' && times >= (step.kind === 'command' ? SAME_COMMAND : SAME_LOOK) ? { name: String(step.name), target: step.target, times } : null;
  }
}
