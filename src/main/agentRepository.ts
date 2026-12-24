import { randomUUID, createHash } from 'node:crypto';
import type { AgentSession, AgentActivity, RunConfiguration } from '../shared/agent';
import type { Message } from '../shared/contracts';
import type { Repository } from './database';

export function agentMessageId(sessionId: string, remoteId: string) {
  const hash = createHash('sha256')
    .update(`milo-opencode/${sessionId}/${remoteId}`)
    .digest('hex')
    .slice(0, 32);
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20)}`;
}
export class AgentRepository {
  constructor(private repo: Repository) {}
  private decode(row: Record<string, unknown>): AgentSession {
    return { ...row, usage: row.usage ? JSON.parse(row.usage as string) : null } as AgentSession;
  }
  list(workspaceId: string) {
    return (
      this.repo.db
        .prepare(
          'SELECT * FROM agent_sessions WHERE workspaceId=? ORDER BY updatedAt DESC LIMIT 100',
        )
        .all(workspaceId) as Record<string, unknown>[]
    ).map((r) => this.decode(r));
  }
  byChat(chatId: string) {
    const row = this.repo.db.prepare('SELECT * FROM agent_sessions WHERE chatId=?').get(chatId);
    return row ? this.decode(row) : null;
  }
  /** Auto Mode keeps its sessions in a workspace of its own; opening one takes it over, in the same folder. */
  move(id: string, workspaceId: string) {
    this.repo.db.prepare('UPDATE agent_sessions SET workspaceId=? WHERE id=?').run(workspaceId, id);
  }
  get(id: string) {
    const row = this.repo.db.prepare('SELECT * FROM agent_sessions WHERE id=?').get(id);
    if (!row) throw new Error('This agent session is unavailable.');
    return this.decode(row);
  }
  /**
   * Whether OpenCode can start its first session in this conversation: a new, empty one, or one
   * with history that was handed to OpenCode. Its messages stay, and the reviewed context goes with
   * the next message. Local notes alone are never turned into an agent conversation.
   */
  connectable({ chat, messages }: ReturnType<Repository['chat']>) {
    if (chat.agentSessionId) return false;
    const pending = this.repo.pendingFirst(chat.id);
    // A note from Milo, such as the chosen project folder, is not history.
    if (messages.every((m) => m.role === 'system' || m.id === pending)) return true;
    return this.repo.setting<{ to: string }[]>(`handoff.history/${chat.id}`, []).at(-1)?.to === 'opencode';
  }
  create(
    input: Omit<
      AgentSession,
      'id' | 'chatId' | 'createdAt' | 'updatedAt' | 'lastEventId' | 'usage' | 'state' | 'error'
    > & { chatId?: string },
  ) {
    const existing = input.chatId ? this.repo.chat(input.chatId) : null;
    if (existing && !this.connectable(existing))
      throw Error(
        'Only an empty conversation, or one switched to OpenCode in the model picker, can be connected. Existing history is preserved.',
      );
    if (existing && existing.chat.projectId !== input.projectId)
      throw Error('The original conversation project must be preserved.');
    const chat = existing?.chat || this.repo.createChat(input.title, input.projectId);
    try {
      const row: AgentSession = {
        ...input,
        id: randomUUID(),
        chatId: chat.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        state: 'idle',
        lastEventId: null,
        usage: null,
        error: '',
      };
      this.repo.db
        .prepare(
          'INSERT INTO agent_sessions(id,chatId,projectId,workspaceId,directory,providerId,modelId,agentId,remoteId,title,state,createdAt,updatedAt,lastEventId,usage,error,variantId) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        )
        .run(
          row.id,
          row.chatId,
          row.projectId,
          row.workspaceId,
          row.directory,
          row.providerId,
          row.modelId,
          row.agentId,
          row.remoteId,
          row.title,
          row.state,
          row.createdAt,
          row.updatedAt,
          null,
          null,
          '',
          row.variantId,
        );
      return row;
    } catch (error) {
      if (!existing) this.repo.removeChat(chat.id);
      throw error;
    }
  }
  save(session: AgentSession, messages: Message[]) {
    this.repo.transaction(() => {
      this.repo.db
        .prepare(
          'UPDATE agent_sessions SET state=?,updatedAt=?,lastEventId=?,usage=?,error=?,providerId=?,modelId=?,agentId=?,variantId=? WHERE id=?',
        )
        .run(
          session.state,
          session.updatedAt,
          session.lastEventId,
          JSON.stringify(session.usage),
          session.error,
          session.providerId,
          session.modelId,
          session.agentId,
          session.variantId,
          session.id,
        );
      const statement = this.repo.db.prepare(
        'INSERT INTO messages(id,chatId,content,role,agentId,modelId,accountId,state,toolEvents,contextRefs,createdAt,execution) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET content=excluded.content,state=excluded.state,toolEvents=excluded.toolEvents,agentId=excluded.agentId,modelId=excluded.modelId,contextRefs=excluded.contextRefs,execution=coalesce(messages.execution,excluded.execution)',
      );
      for (const m of messages)
        statement.run(
          m.id,
          m.chatId,
          m.content,
          m.role,
          m.agentId,
          m.modelId,
          null,
          m.state,
          JSON.stringify(m.toolEvents),
          JSON.stringify(m.contextRefs),
          m.createdAt,
          m.execution ? JSON.stringify(m.execution) : null,
        );
      this.repo.db
        .prepare('UPDATE chats SET updatedAt=? WHERE id=?')
        .run(session.updatedAt, session.chatId);
      const first = messages.find((m) => m.role === 'user' && m.content.trim());
      if (first) {
        this.repo.autoTitle(session.chatId, first.content);
        const pending = this.repo.pendingFirst(session.chatId);
        if (pending) {
          const local = this.repo.chat(session.chatId).messages.find((m) => m.id === pending);
          if (local?.content === first.content) {
            this.repo.db.prepare('DELETE FROM messages WHERE id=?').run(pending);
            this.repo.saveSetting(`chat.pendingFirst/${session.chatId}`, null);
          }
        }
      }
    });
  }
  submission(sessionId: string, remoteMessageId: string, configuration: RunConfiguration) {
    this.repo.db
      .prepare('INSERT OR REPLACE INTO agent_submissions VALUES(?,?,?)')
      .run(sessionId, remoteMessageId, JSON.stringify(configuration));
  }
  submissions(sessionId: string): Record<string, RunConfiguration> {
    return Object.fromEntries(
      this.repo.db
        .prepare('SELECT remoteMessageId,configuration FROM agent_submissions WHERE sessionId=?')
        .all(sessionId)
        .map((r) => [r.remoteMessageId, JSON.parse(r.configuration as string)]),
    );
  }
  event(sessionId: string, event: AgentActivity) {
    this.repo.db
      .prepare('INSERT OR IGNORE INTO agent_events VALUES(?,?,?,?,?)')
      .run(sessionId, event.id, event.type, event.at, event.detail);
    this.repo.db
      .prepare(
        'DELETE FROM agent_events WHERE sessionId=? AND eventId NOT IN (SELECT eventId FROM agent_events WHERE sessionId=? ORDER BY at DESC LIMIT 500)',
      )
      .run(sessionId, sessionId);
  }
  events(sessionId: string): AgentActivity[] {
    return this.repo.db
      .prepare(
        'SELECT eventId AS id,type,at,detail FROM agent_events WHERE sessionId=? ORDER BY at DESC LIMIT 50',
      )
      .all(sessionId) as AgentActivity[];
  }
  messages(session: AgentSession) {
    return this.repo.chat(session.chatId).messages;
  }
}
