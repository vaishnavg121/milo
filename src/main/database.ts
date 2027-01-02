import type { ChatFolder } from '../shared/folders';
import { conversationTitle } from '../shared/conversationTitle';
import { HANDOFF_MARKER, withoutContext } from '../shared/handoff';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { CliRoute } from '../shared/runtimes';
import type {
  Activity,
  Chat,
  ChatDetail,
  Message,
  Preferences,
  Project,
  SearchResult,
  Snapshot,
  SavedRoute,
} from '../shared/contracts';

export const defaults: Preferences = {
  theme: 'obsidian',
  motion: 'system',
  sidebarCollapsed: false,
  sendWithEnter: true,
};
/** The newest form of the database that this Milo knows. */
export const NEWEST = 9;
export const migration1 = `
  CREATE TABLE projects(id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', directory TEXT, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL);
  CREATE TABLE chats(id TEXT PRIMARY KEY, title TEXT NOT NULL, projectId TEXT REFERENCES projects(id) ON DELETE SET NULL, pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)), createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL);
  CREATE TABLE messages(id TEXT PRIMARY KEY, chatId TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE, content TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('user','assistant','system','tool')), agentId TEXT, modelId TEXT, accountId TEXT, state TEXT NOT NULL DEFAULT 'complete', toolEvents TEXT NOT NULL DEFAULT '[]', contextRefs TEXT NOT NULL DEFAULT '[]', createdAt TEXT NOT NULL);
  CREATE INDEX messages_chat ON messages(chatId, createdAt);
  CREATE INDEX chats_project ON chats(projectId);
  CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE activity(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, itemId TEXT NOT NULL, label TEXT NOT NULL, projectId TEXT, at TEXT NOT NULL);
`;
export const migration2 = `
  CREATE TABLE agent_sessions(id TEXT PRIMARY KEY, chatId TEXT NOT NULL UNIQUE REFERENCES chats(id) ON DELETE CASCADE, projectId TEXT REFERENCES projects(id) ON DELETE SET NULL, workspaceId TEXT NOT NULL, directory TEXT NOT NULL, providerId TEXT NOT NULL, modelId TEXT NOT NULL, agentId TEXT NOT NULL, remoteId TEXT NOT NULL UNIQUE, title TEXT NOT NULL, state TEXT NOT NULL, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL, lastEventId TEXT, usage TEXT, error TEXT NOT NULL DEFAULT '');
  CREATE INDEX agent_sessions_workspace ON agent_sessions(workspaceId,updatedAt);
  CREATE TABLE agent_events(sessionId TEXT NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE, eventId TEXT NOT NULL, type TEXT NOT NULL, at INTEGER NOT NULL, detail TEXT NOT NULL, PRIMARY KEY(sessionId,eventId));
`;

export const migration3 = `
  ALTER TABLE agent_sessions ADD COLUMN variantId TEXT;
  ALTER TABLE messages ADD COLUMN execution TEXT;
  CREATE TABLE agent_submissions(sessionId TEXT NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,remoteMessageId TEXT NOT NULL,configuration TEXT NOT NULL,PRIMARY KEY(sessionId,remoteMessageId));
`;
/**
 * v0.8.0: provider sessions for CLI runtimes (Codex, Claude Code), kept apart from OpenCode's
 * agent_sessions and Antigravity's settings entries. Forward-only; existing rows are untouched.
 */
export const migration4 = `
  CREATE TABLE runtime_sessions(
    chatId TEXT PRIMARY KEY REFERENCES chats(id) ON DELETE CASCADE,
    runtime TEXT NOT NULL CHECK(runtime IN ('codex','claude-code')),
    route TEXT NOT NULL CHECK(route IN ('subscription','api-key')),
    nativeId TEXT,
    workspaceId TEXT,
    directory TEXT,
    model TEXT,
    effort TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );
`;
/**
 * v0.9.0: Cursor joins the CLI runtimes. SQLite cannot change a CHECK constraint, so the table is
 * rebuilt with the same columns and every row copied unchanged (inside the migration transaction).
 */
export const migration5 = `
  CREATE TABLE runtime_sessions_v5(
    chatId TEXT PRIMARY KEY REFERENCES chats(id) ON DELETE CASCADE,
    runtime TEXT NOT NULL CHECK(runtime IN ('codex','claude-code','cursor')),
    route TEXT NOT NULL CHECK(route IN ('subscription','api-key')),
    nativeId TEXT,
    workspaceId TEXT,
    directory TEXT,
    model TEXT,
    effort TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );
  INSERT INTO runtime_sessions_v5(chatId,runtime,route,nativeId,workspaceId,directory,model,effort,createdAt,updatedAt)
    SELECT chatId,runtime,route,nativeId,workspaceId,directory,model,effort,createdAt,updatedAt FROM runtime_sessions;
  DROP TABLE runtime_sessions;
  ALTER TABLE runtime_sessions_v5 RENAME TO runtime_sessions;
`;
/**
 * v0.9.1: one Milo conversation can use several runtimes, each keeping its own native session.
 * The key becomes (chatId, runtime), and `syncedAt` marks the last point of the conversation that
 * native session has seen (for incremental context when returning to it). Rows are copied unchanged;
 * `syncedAt` starts unknown (NULL) rather than invented.
 */
export const migration6 = `
  CREATE TABLE runtime_sessions_v6(
    chatId TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    runtime TEXT NOT NULL CHECK(runtime IN ('codex','claude-code','cursor')),
    route TEXT NOT NULL CHECK(route IN ('subscription','api-key')),
    nativeId TEXT,
    workspaceId TEXT,
    directory TEXT,
    model TEXT,
    effort TEXT,
    syncedAt TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    PRIMARY KEY(chatId, runtime)
  );
  INSERT INTO runtime_sessions_v6(chatId,runtime,route,nativeId,workspaceId,directory,model,effort,syncedAt,createdAt,updatedAt)
    SELECT chatId,runtime,route,nativeId,workspaceId,directory,model,effort,NULL,createdAt,updatedAt FROM runtime_sessions;
  DROP TABLE runtime_sessions;
  ALTER TABLE runtime_sessions_v6 RENAME TO runtime_sessions;
`;
/** v0.10.0: Jev evaluation journal (no state content unless the user saved it). */
export const migration7 = `
  CREATE TABLE jev_journal(
    id TEXT PRIMARY KEY,
    at TEXT NOT NULL,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    decisionType TEXT NOT NULL,
    templateId TEXT,
    templateVersion INTEGER,
    stateRef TEXT NOT NULL,
    questions TEXT NOT NULL,
    answers TEXT,
    usage TEXT,
    cost TEXT,
    latencyMs INTEGER,
    valid INTEGER NOT NULL DEFAULT 0,
    error TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX jev_journal_at ON jev_journal(at);
`;
/**
 * v0.10.3: local execution telemetry, handoff metrics, the multi-agent execution event log,
 * project profiles and workspace execution leases. No prompt, reply, source or credential text.
 */
export const migration8 = `
  CREATE TABLE executions(
    id TEXT PRIMARY KEY,
    chatId TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    workspaceId TEXT,
    runtime TEXT NOT NULL,
    model TEXT,
    startedAt TEXT NOT NULL,
    outcome TEXT NOT NULL,
    record TEXT NOT NULL
  );
  CREATE INDEX executions_started ON executions(startedAt);
  CREATE INDEX executions_workspace ON executions(workspaceId, startedAt);
  CREATE TABLE handoff_metrics(
    id TEXT PRIMARY KEY,
    chatId TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    at TEXT NOT NULL,
    record TEXT NOT NULL
  );
  CREATE TABLE execution_events(
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    executionId TEXT,
    chatId TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    workspaceId TEXT,
    at TEXT NOT NULL,
    actor TEXT NOT NULL,
    type TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '{}'
  );
  CREATE INDEX execution_events_chat ON execution_events(chatId, seq);
  CREATE INDEX execution_events_at ON execution_events(at);
  CREATE TABLE project_profiles(
    workspaceKey TEXT PRIMARY KEY,
    generatedAt TEXT NOT NULL,
    profile TEXT NOT NULL
  );
  CREATE TABLE execution_leases(
    workspaceKey TEXT PRIMARY KEY,
    chatId TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    runtime TEXT NOT NULL,
    acquiredAt TEXT NOT NULL,
    heartbeatAt TEXT NOT NULL,
    processId INTEGER NOT NULL,
    instanceId TEXT NOT NULL
  );
`;
/**
 * v0.11.0-stage-a.9: a conversation can use one of several Codex or Claude Code accounts, so `route` may
 * also name an account. SQLite cannot change a CHECK constraint: the table is rebuilt and every row copied unchanged.
 */
export const migration9 = `
  CREATE TABLE runtime_sessions_v9(
    chatId TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    runtime TEXT NOT NULL CHECK(runtime IN ('codex','claude-code','cursor')),
    route TEXT NOT NULL CHECK(route IN ('subscription','api-key') OR (runtime IN ('codex','claude-code') AND route GLOB 'account-*')),
    nativeId TEXT,
    workspaceId TEXT,
    directory TEXT,
    model TEXT,
    effort TEXT,
    syncedAt TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    PRIMARY KEY(chatId, runtime)
  );
  INSERT INTO runtime_sessions_v9(chatId,runtime,route,nativeId,workspaceId,directory,model,effort,syncedAt,createdAt,updatedAt)
    SELECT chatId,runtime,route,nativeId,workspaceId,directory,model,effort,syncedAt,createdAt,updatedAt FROM runtime_sessions;
  DROP TABLE runtime_sessions;
  ALTER TABLE runtime_sessions_v9 RENAME TO runtime_sessions;
`;
export type RuntimeSessionRow = {
  chatId: string;
  runtime: 'codex' | 'claude-code' | 'cursor';
  route: CliRoute;
  nativeId: string | null;
  workspaceId: string | null;
  directory: string | null;
  model: string | null;
  effort: string | null;
  /** Last conversation time this native session has seen; null when unknown. */
  syncedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};
export class Repository {
  readonly db: DatabaseSync;
  // Bounded temporary composers, outside the chats table and history.
  private drafts = new Map<string, Chat>();
  private readDrafts() {
    if (!this.drafts.size)
      for (const c of this.setting<Chat[]>('chat.unsent', []).slice(0, 32)) {
        if (!this.get('SELECT id FROM chats WHERE id=?', c.id)) this.drafts.set(c.id, c);
      }
  }
  /** An empty conversation is used again, unless it was begun in another folder of the sidebar. */
  beginChat(projectId: string | null = null, fresh = false, folder: string | null = null): Chat {
    this.readDrafts();
    if (projectId) this.project(projectId);
    const preferences = this.preferences();
    const secret = this.incognitoId();
    const places = this.setting<Record<string, string>>('ui.folderOf', {});
    const existing = [...this.drafts.values()].reverse().find((c) => c.projectId === projectId && c.id !== secret && (places[c.id] || null) === folder);
    if (
      existing &&
      !(
        fresh &&
        (this.setting<string>(`chat.draft/${existing.id}`, '').trim() ||
          this.setting<unknown[]>(`attachments.draft/${existing.id}`, []).length ||
          this.setting<string>(`chat.mode/${existing.id}`, 'chat') !== (preferences.defaultChatMode || 'chat') ||
          this.setting(`antigravity.session/${existing.id}`, null))
      )
    )
      return existing;
    if (this.drafts.size >= 32)
      throw Error('Submit an existing draft before opening another project draft.');
    const at = new Date().toISOString();
    const chat = {
      id: randomUUID(),
      title: 'Untitled chat',
      projectId,
      pinned: false,
      createdAt: at,
      updatedAt: at,
      messageCount: 0,
    };
    this.drafts.set(chat.id, chat);
    this.saveSetting('chat.unsent', [...this.drafts.values()]);
    if (preferences.defaultChatMode === 'work') this.saveSetting(`chat.mode/${chat.id}`, 'work');
    if (preferences.automaticChatNames === false) this.saveSetting(`chat.autoTitle/${chat.id}`, false);
    return chat;
  }
  /** The one incognito conversation there is, if it is open. */
  incognitoId() {
    const id = this.setting<string | null>('incognito.chat', null);
    // Right after a start the unsent conversations are not read yet.
    if (id && !this.drafts.has(id)) this.readDrafts();
    return id;
  }
  /** Whether a conversation, or the one that a side conversation or an agent's copy belongs to, is incognito. */
  isIncognito(chatId: string) {
    const secret = this.incognitoId();
    return Boolean(secret) && (chatId === secret || ['sidechat', 'team', 'auto'].some((k) => this.setting<string | null>(`${k}.parent/${chatId}`, null) === secret));
  }
  incognitoChildren(id: string) {
    return ['sidechat', 'team', 'auto'].flatMap((k) => [...this.settingsOf<string | null>(`${k}.parent`)].filter(([, parent]) => parent === id).map(([child]) => child));
  }
  openCodeSessions(chatId: string) {
    return this.all<{ remoteId: string }>('SELECT remoteId FROM agent_sessions WHERE chatId=?', chatId).map((s) => s.remoteId);
  }
  beginIncognito(): Chat {
    this.readDrafts();
    const at = new Date().toISOString();
    const chat = { id: randomUUID(), title: 'Incognito chat', projectId: null, pinned: false, createdAt: at, updatedAt: at, messageCount: 0 };
    this.saveSetting('incognito.chat', chat.id);
    this.drafts.set(chat.id, chat);
    this.saveSetting('chat.unsent', [...this.drafts.values()]);
    // Its name says nothing about what is in it, wherever a name is shown.
    this.saveSetting(`chat.autoTitle/${chat.id}`, false);
    return chat;
  }
  /** Settings and news that hold on to a deleted incognito conversation, and what the database file still has of it. */
  forgetIncognito(ids: string[]) {
    this.transaction(() => {
      for (const id of ids) {
        this.drafts.delete(id);
        this.run("DELETE FROM settings WHERE substr(key, -length(?1)-1) = '/' || ?1", id);
        this.run('DELETE FROM activity WHERE itemId=?', id);
      }
      this.saveSetting('chat.unsent', [...this.drafts.values()]);
      const last = this.setting<string | null>('ui.lastConversation', null);
      if (last && ids.includes(last)) this.saveSetting('ui.lastConversation', null);
      const news = this.setting<{ chatId?: string }[]>('tells.phone', []);
      if (news.some((n) => n.chatId && ids.includes(n.chatId))) this.saveSetting('tells.phone', news.filter((n) => !n.chatId || !ids.includes(n.chatId)));
      this.saveSetting('incognito.chat', null);
      this.saveSetting('incognito.sessions', []);
    });
    try {
      this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    } catch {}
  }
  retainDraft(id:string) {
    const draft=this.drafts.get(id);if(!draft)return;
    this.run('INSERT INTO chats VALUES(?,?,?,?,?,?)',draft.id,draft.title,draft.projectId,Number(draft.pinned),draft.createdAt,new Date().toISOString());
    this.drafts.delete(id);this.saveSetting('chat.unsent',[...this.drafts.values()]);
  }
  submitDraft(
    id: string,
    text: string,
    agent = false,
    configuration?: NonNullable<ChatDetail['pendingConfiguration']>,
  ) {
    if (!text.trim()) throw Error('Write a message first.');
    const draft = this.drafts.get(id);
    if (!draft) return;
    this.transaction(() => {
      if (draft.projectId) this.project(draft.projectId);
      this.run(
        'INSERT INTO chats VALUES(?,?,?,?,?,?)',
        id,
        this.setting(`chat.autoTitle/${id}`, true) ? conversationTitle(text) : draft.title,
        draft.projectId,
        Number(draft.pinned),
        draft.createdAt,
        new Date().toISOString(),
      );
      const messageId = randomUUID();
      this.run(
        'INSERT INTO messages(id,chatId,content,role,createdAt) VALUES(?,?,?,?,?)',
        messageId,
        id,
        text,
        'user',
        new Date().toISOString(),
      );
      if (agent) {
        this.saveSetting(`chat.pendingFirst/${id}`, messageId);
        if (configuration) this.saveSetting(`chat.pendingChoice/${id}`, configuration);
      }
      this.activity('chat.created', id, `Created ${conversationTitle(text)}`, draft.projectId);
    });
    this.drafts.delete(id);
    this.saveSetting('chat.unsent', [...this.drafts.values()]);
  }
  pendingFirst(id: string) {
    return this.setting<string | null>(`chat.pendingFirst/${id}`, null);
  }
  autoTitle(id: string, text: string) {
    if (!this.setting(`chat.autoTitle/${id}`, false)) return;
    this.run('UPDATE chats SET title=? WHERE id=?', conversationTitle(text), id);
    this.saveSetting(`chat.autoTitle/${id}`, false);
  }
  constructor(filename: string) {
    this.db = new DatabaseSync(filename);
    this.db.exec('PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA busy_timeout=2000; PRAGMA journal_mode=WAL;');
    const version = Number(this.get<{ user_version: number }>('PRAGMA user_version')?.user_version);
    if (version > NEWEST) {
      this.db.close();
      throw new Error('This Milo database requires a newer application version.');
    }
    if (version < 1)
      this.transaction(() => {
        this.db.exec(migration1);
        this.db.exec('PRAGMA user_version=1');
      });
    if (version < 2)
      this.transaction(() => {
        this.db.exec(migration2);
        this.db.exec('PRAGMA user_version=2');
      });
    if (version < 3)
      this.transaction(() => {
        this.db.exec(migration3);
        this.db.exec('PRAGMA user_version=3');
      });
    if (version < 4)
      this.transaction(() => {
        this.db.exec(migration4);
        this.db.exec('PRAGMA user_version=4');
      });
    if (version < 5)
      this.transaction(() => {
        this.db.exec(migration5);
        this.db.exec('PRAGMA user_version=5');
      });
    if (version < 6)
      this.transaction(() => {
        this.db.exec(migration6);
        this.db.exec('PRAGMA user_version=6');
      });
    if (version < 7)
      this.transaction(() => {
        this.db.exec(migration7);
        this.db.exec('PRAGMA user_version=7');
      });
    if (version < 8)
      this.transaction(() => {
        this.db.exec(migration8);
        this.db.exec('PRAGMA user_version=8');
      });
    if (version < 9)
      this.transaction(() => {
        this.db.exec(migration9);
        this.db.exec('PRAGMA user_version=9');
      });
    this.ownWords();
  }
  /** Until a.44, the user's messages to OpenCode were kept with the notes that Milo had put before them. Only their own words stay. */
  private ownWords() {
    const all = this.all<{ id: string; chatId: string; content: string; title: string }>("SELECT m.id,m.chatId,m.content,c.title FROM messages m JOIN chats c ON c.id=m.chatId WHERE m.role='user' AND instr(m.content,?)>0 AND m.chatId IN (SELECT chatId FROM agent_sessions)", HANDOFF_MARKER);
    if (!all.length) return;
    this.transaction(() => {
      for (const m of all) {
        const { message, hadContext } = withoutContext(m.content);
        if (!hadContext) continue;
        this.run('UPDATE messages SET content=? WHERE id=?', message, m.id);
        // The title was made of the notes, too.
        if (m.title === conversationTitle(m.content)) this.run('UPDATE chats SET title=? WHERE id=?', conversationTitle(message), m.chatId);
        // Milo's own copy of the first message stayed beside it, because the two did not look the same.
        const pending = this.pendingFirst(m.chatId);
        if (pending && pending !== m.id && this.get<{ content: string }>('SELECT content FROM messages WHERE id=?', pending)?.content === message) {
          this.run('DELETE FROM messages WHERE id=?', pending);
          this.saveSetting(`chat.pendingFirst/${m.chatId}`, null);
        }
      }
    });
  }
  close() {
    this.db.close();
  }
  private get<T>(sql: string, ...params: SQLInputValue[]): T | undefined {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }
  private all<T>(sql: string, ...params: SQLInputValue[]): T[] {
    return this.db.prepare(sql).all(...params) as T[];
  }
  private run(sql: string, ...params: SQLInputValue[]) {
    return this.db.prepare(sql).run(...params);
  }
  transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const value = work();
      this.db.exec('COMMIT');
      return value;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  private activity(kind: string, itemId: string, label: string, projectId: string | null) {
    if (this.isIncognito(itemId)) return;
    this.run(
      'INSERT INTO activity(kind,itemId,label,projectId,at) VALUES(?,?,?,?,?)',
      kind,
      itemId,
      label,
      projectId,
      new Date().toISOString(),
    );
    this.run(
      'DELETE FROM activity WHERE id NOT IN (SELECT id FROM activity ORDER BY id DESC LIMIT 500)',
    );
  }
  project(id: string): Project {
    const project = this.get<Project>('SELECT * FROM projects WHERE id=?', id);
    if (!project) throw new Error('Project no longer exists.');
    return project;
  }
  /** Only names and folders: cheap enough to ask for each project. */
  projectFolders() {
    return this.all<{ name: string; directory: string }>('SELECT name,directory FROM projects WHERE directory IS NOT NULL ORDER BY updatedAt DESC, rowid DESC');
  }
  createProject(name: string, description: string, directory: string | null): Project {
    return this.transaction(() => {
      const id = randomUUID(),
        at = new Date().toISOString();
      this.run(
        'INSERT INTO projects VALUES(?,?,?,?,?,?)',
        id,
        name,
        description,
        directory,
        at,
        at,
      );
      this.activity('project.created', id, `Created ${name}`, id);
      return this.project(id);
    });
  }
  updateProject(id: string, name: string, description: string, directory?: string): Project {
    return this.transaction(() => {
      const old = this.project(id);
      this.run(
        'UPDATE projects SET name=?,description=?,directory=?,updatedAt=? WHERE id=?',
        name,
        description,
        directory ?? old.directory,
        new Date().toISOString(),
        id,
      );
      this.activity('project.updated', id, `Updated ${name}`, id);
      return this.project(id);
    });
  }
  removeProject(id: string) {
    return this.transaction(() => {
      const old = this.project(id);
      this.run('DELETE FROM projects WHERE id=?', id);
      this.run('DELETE FROM activity WHERE projectId=?', id);
      this.activity('project.removed', id, `Removed ${old.name} from Milo`, null);
      return true;
    });
  }
  private chatRow(id: string): Chat {
    if (this.drafts.has(id)) return this.drafts.get(id)!;
    const chat = this.get<Chat>(
      'SELECT c.*, (SELECT count(*) FROM messages m WHERE m.chatId=c.id) AS messageCount, (SELECT id FROM agent_sessions a WHERE a.chatId=c.id) AS agentSessionId FROM chats c WHERE id=?',
      id,
    );
    if (!chat) throw new Error('Chat no longer exists.');
    return { ...chat, pinned: Boolean(chat.pinned) };
  }
  createChat(initialTitle?: string, projectId: string | null = null): Chat {
    const title = initialTitle ?? 'Untitled chat';
    return this.transaction(() => {
      if (projectId) this.project(projectId);
      const id = randomUUID(),
        at = new Date().toISOString();
      this.run('INSERT INTO chats VALUES(?,?,?,?,?,?)', id, title, projectId, 0, at, at);
      if (initialTitle === undefined) this.saveSetting(`chat.autoTitle/${id}`, true);
      this.activity('chat.created', id, `Created ${title}`, projectId);
      return this.chatRow(id);
    });
  }
  updateChat(input: {
    id: string;
    title?: string;
    pinned?: boolean;
    projectId?: string | null;
  }): Chat {
    return this.transaction(() => {
      const old = this.chatRow(input.id);
      if (input.title !== undefined) this.saveSetting(`chat.autoTitle/${input.id}`, false);
      if (this.drafts.has(input.id)) {
        if (input.projectId) this.project(input.projectId);
        const next = { ...old, ...input };
        this.drafts.set(input.id, next);
        this.saveSetting('chat.unsent', [...this.drafts.values()]);
        return next;
      }
      if (old.agentSessionId && input.projectId !== undefined && input.projectId !== old.projectId)
        throw new Error(
          'An OpenCode chat retains its original project mapping. Create a new session to change projects.',
        );
      if (input.projectId) this.project(input.projectId);
      this.run(
        'UPDATE chats SET title=?,pinned=?,projectId=?,updatedAt=? WHERE id=?',
        input.title ?? old.title,
        Number(input.pinned ?? old.pinned),
        input.projectId === undefined ? old.projectId : input.projectId,
        // Pinning says nothing about when the conversation went on.
        input.title === undefined && input.projectId === undefined ? old.updatedAt : new Date().toISOString(),
        input.id,
      );
      this.activity(
        'chat.updated',
        input.id,
        `Updated ${input.title ?? old.title}`,
        input.projectId === undefined ? old.projectId : input.projectId,
      );
      return this.chatRow(input.id);
    });
  }
  removeChat(id: string) {
    return this.transaction(() => {
      this.chatRow(id);
      this.run('DELETE FROM chats WHERE id=?', id);
      this.run('DELETE FROM activity WHERE itemId=?', id);
      return true;
    });
  }
  chat(id: string): ChatDetail {
    const chat = this.chatRow(id);
    const messages = this.all<Message & { toolEvents: string; contextRefs: string }>(
      'SELECT * FROM messages WHERE chatId=? ORDER BY createdAt,rowid',
      id,
    ).map((m) => ({
      ...m,
      toolEvents: JSON.parse(m.toolEvents),
      contextRefs: JSON.parse(m.contextRefs),
      execution: typeof m.execution === 'string' ? JSON.parse(m.execution) : null,
    }));
    return {
      chat,
      messages,
      runtime: this.setting<ChatDetail['runtime'] | null>(`chat.activeRuntime/${id}`, null) || (chat.agentSessionId ? 'opencode' : this.setting(`chat.runtime/${id}`, 'opencode')),
      antigravitySessionId: this.setting<{remoteId: string} | null>(`antigravity.session/${id}`, null)?.remoteId || null,
      pendingAgent: Boolean(this.pendingFirst(id)),
      pendingConfiguration: this.setting<ChatDetail['pendingConfiguration']>(
        `chat.pendingChoice/${id}`,
        null,
      ),
      draft: this.setting<string>(`chat.draft/${id}`, ''),
      interfaceMode: this.setting<'chat' | 'work'>(
        `chat.mode/${id}`,
        chat.agentSessionId ? 'work' : 'chat',
      ),
    };
  }
  saveMessage(chatId: string, content: string): Message {
    if (this.chatRow(chatId).agentSessionId || this.setting(`antigravity.session/${chatId}`, null) || this.runtimeSession(chatId))
      throw new Error(
        'Send this message through the connected OpenCode session. Local notes cannot impersonate provider history.',
      );
    return this.transaction(() => {
      const chat = this.chatRow(chatId),
        id = randomUUID(),
        at = new Date().toISOString();
      this.run(
        'INSERT INTO messages(id,chatId,content,role,createdAt) VALUES(?,?,?,?,?)',
        id,
        chatId,
        content,
        'user',
        at,
      );
      if (!chat.messageCount) this.autoTitle(chatId, content);
      const title = this.chatRow(chatId).title;
      this.run('UPDATE chats SET title=?,updatedAt=? WHERE id=?', title, at, chatId);
      if (chat.projectId)
        this.run('UPDATE projects SET updatedAt=? WHERE id=?', at, chat.projectId);
      this.activity('message.saved', chatId, `Saved a note in ${title}`, chat.projectId);
      return this.chat(chatId).messages.find((m) => m.id === id)!;
    });
  }
  /** The native session of one runtime in a conversation (or, without a runtime, the most recent one). */
  runtimeSession(chatId: string, runtime?: RuntimeSessionRow['runtime']): RuntimeSessionRow | null {
    return (
      (runtime
        ? this.get<RuntimeSessionRow>('SELECT * FROM runtime_sessions WHERE chatId=? AND runtime=?', chatId, runtime)
        : this.get<RuntimeSessionRow>('SELECT * FROM runtime_sessions WHERE chatId=? ORDER BY updatedAt DESC LIMIT 1', chatId)) || null
    );
  }
  /** Every native session this conversation has used, oldest first. */
  runtimeSessions(chatId: string): RuntimeSessionRow[] {
    return this.all<RuntimeSessionRow>('SELECT * FROM runtime_sessions WHERE chatId=? ORDER BY createdAt', chatId);
  }
  /** Forget this conversation's native sessions (its project changed: the next turn starts new ones). */
  forgetRuntimeSessions(chatId: string, runtime?: RuntimeSessionRow['runtime']) {
    if (runtime) this.run('DELETE FROM runtime_sessions WHERE chatId=? AND runtime=?', chatId, runtime);
    else this.run('DELETE FROM runtime_sessions WHERE chatId=?', chatId);
  }
  saveRuntimeSession(row: Omit<RuntimeSessionRow, 'createdAt' | 'updatedAt'>) {
    const at = new Date().toISOString();
    if (row.nativeId && this.isIncognito(row.chatId)) {
      // Also those that the conversation leaves behind when its project or agent changes.
      const known = this.setting<{ nativeId: string | null }[]>('incognito.sessions', []);
      if (!known.some((s) => s.nativeId === row.nativeId)) this.saveSetting('incognito.sessions', [...known, { runtime: row.runtime, route: row.route, nativeId: row.nativeId }]);
    }
    this.run(
      `INSERT INTO runtime_sessions(chatId,runtime,route,nativeId,workspaceId,directory,model,effort,syncedAt,createdAt,updatedAt)
       VALUES(?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(chatId,runtime) DO UPDATE SET route=excluded.route, nativeId=excluded.nativeId, workspaceId=excluded.workspaceId,
         directory=excluded.directory, model=excluded.model, effort=excluded.effort,
         syncedAt=CASE WHEN runtime_sessions.nativeId=excluded.nativeId AND runtime_sessions.route=excluded.route
           AND runtime_sessions.directory=excluded.directory AND runtime_sessions.workspaceId IS excluded.workspaceId
           THEN coalesce(excluded.syncedAt, runtime_sessions.syncedAt) ELSE excluded.syncedAt END,
         updatedAt=excluded.updatedAt`,
      row.chatId, row.runtime, row.route, row.nativeId, row.workspaceId, row.directory, row.model, row.effort, row.syncedAt ?? null, at, at,
    );
  }
  /** A compact, attributed event in the conversation: "Switched from Codex to Claude Code". */
  addHandoffEvent(chatId: string, content: string, detail: Record<string, unknown>) {
    const at = new Date().toISOString();
    this.run(
      'INSERT INTO messages(id,chatId,content,role,agentId,modelId,state,toolEvents,createdAt) VALUES(?,?,?,?,?,?,?,?,?)',
      randomUUID(), chatId, content, 'system', 'milo:handoff', null, 'complete', JSON.stringify([{ id: String(detail.id || ''), name: 'handoff', status: String(detail.status || ''), target: '', detail: JSON.stringify(detail).slice(0, 20000) }]), at,
    );
    this.run('UPDATE chats SET updatedAt=? WHERE id=?', at, chatId);
  }
  /** Mark a handoff event as delivered (its context went with a message). */
  markHandoffDelivered(chatId: string, handoffId: string) {
    this.markHandoffStatus(chatId, handoffId, 'delivered');
  }

  markHandoffStatus(chatId: string, handoffId: string, status: 'delivered' | 'discarded') {
    for (const row of this.all<{ id: string; toolEvents: string }>("SELECT id, toolEvents FROM messages WHERE chatId=? AND agentId='milo:handoff'", chatId)) {
      const events = JSON.parse(row.toolEvents) as { id?: string; status?: string; detail?: string }[];
      if (events[0]?.id !== handoffId) continue;
      const detail = JSON.parse(events[0].detail || '{}');
      events[0] = { ...events[0], status, detail: JSON.stringify({ ...detail, status }) };
      this.run('UPDATE messages SET toolEvents=? WHERE id=?', JSON.stringify(events), row.id);
    }
  }
  /** This native session has now seen the conversation up to `at`. */
  markRuntimeSynced(chatId: string, runtime: RuntimeSessionRow['runtime'], at = new Date().toISOString()) {
    this.run('UPDATE runtime_sessions SET syncedAt=? WHERE chatId=? AND runtime=?', at, chatId, runtime);
  }
  /**
   * Record a CLI-runtime message. A draft conversation is created by its first user message,
   * exactly as for local notes; provider history itself stays in the CLI's own session.
   */
  addRuntimeMessage(
    chatId: string,
    role: 'user' | 'assistant',
    content: string,
    extra: { runtime?: 'codex' | 'claude-code' | 'cursor' | 'opencode' | 'milo:auto' | 'milo:team'; modelId?: string | null; toolEvents?: unknown[]; state?: 'complete' | 'error' } = {},
  ): Message {
    if (role === 'user' && this.drafts.has(chatId)) {
      this.submitDraft(chatId, content);
      const first = this.chat(chatId).messages.at(-1)!;
      if (extra.runtime) this.run('UPDATE messages SET agentId=? WHERE id=?', extra.runtime, first.id);
      return { ...first, agentId: extra.runtime ?? null };
    }
    return this.transaction(() => {
      const chat = this.chatRow(chatId),
        id = randomUUID(),
        at = new Date().toISOString();
      this.run(
        'INSERT INTO messages(id,chatId,content,role,agentId,modelId,state,toolEvents,createdAt) VALUES(?,?,?,?,?,?,?,?,?)',
        id, chatId, content, role, extra.runtime ?? null, extra.modelId ?? null, extra.state || 'complete',
        JSON.stringify((extra.toolEvents || []).slice(0, 200)), at,
      );
      if (role === 'user' && !chat.messageCount) this.autoTitle(chatId, content);
      this.run('UPDATE chats SET title=?,updatedAt=? WHERE id=?', this.chatRow(chatId).title, at, chatId);
      return this.chat(chatId).messages.find((m) => m.id === id)!;
    });
  }
  setting<T>(key: string, fallback: T): T {
    const row = this.get<{ value: string }>('SELECT value FROM settings WHERE key=?', key);
    if (!row) return fallback;
    try {
      return JSON.parse(row.value) as T;
    } catch {
      return fallback;
    }
  }
  saveSetting(key: string, value: unknown) {
    this.run(
      'INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
      key,
      JSON.stringify(value),
    );
  }
  dropSetting(key: string) {
    this.run('DELETE FROM settings WHERE key=?', key);
  }
  preferences(): Preferences {
    return { ...defaults, ...this.setting<Partial<Preferences>>('preferences', {}) };
  }
  updatePreferences(value: Partial<Preferences>): Preferences {
    return this.transaction(() => {
      const next = { ...this.preferences(), ...value };
      if (value.sidebarMode !== undefined) next.sidebarCollapsed = value.sidebarMode !== 'expanded';
      else if (value.sidebarCollapsed !== undefined && next.sidebarMode !== undefined)
        next.sidebarMode = value.sidebarCollapsed ? 'collapsed' : 'expanded';
      this.saveSetting('preferences', next);
      return next;
    });
  }
  /** Every setting whose key is the name, a slash and an id, by id. */
  settingsOf<T>(name: string) {
    const found = new Map<string, T>();
    // '0' is the character after '/'.
    for (const row of this.all<{ key: string; value: string }>('SELECT key,value FROM settings WHERE key>=? AND key<?', `${name}/`, `${name}0`))
      try {
        found.set(row.key.slice(name.length + 1), JSON.parse(row.value) as T);
      } catch {} // As in setting(): a damaged one counts as not set.
    return found;
  }
  snapshot(): Snapshot {
    const modes = this.settingsOf<'chat' | 'work'>('chat.mode');
    const open = this.settingsOf<boolean>('auto.open');
    // A conversation with a Milo project stays one, whatever mode it is looked at in.
    const projects = new Set(this.setting<string[]>('auto.runs', []));
    const side = new Set([...this.setting<string[]>('sidechat.all', []), ...this.setting<string[]>('auto.all', [])]);
    const secret = this.incognitoId();
    const folders = this.setting<ChatFolder[]>('ui.folders', []);
    const places = this.setting<Record<string, string>>('ui.folderOf', {});
    const known = new Set(folders.map((f) => f.id));
    const hidden = secret ? (({ id, updatedAt, agentSessionId, messageCount }: Chat) => ({ id, updatedAt, agentSessionId, messageCount, kind: modes.get(id) || ('chat' as const) }))(this.chatRow(secret)) : null;
    let route = this.setting<SavedRoute>('ui.route', { page: 'home' });
    if (
      (route.page === 'chat' && !this.get('SELECT id FROM chats WHERE id=?', route.id)) ||
      (route.page === 'project' && !this.get('SELECT id FROM projects WHERE id=?', route.id)) ||
      (route.page === 'folder' && !known.has(route.id))
    )
      route = { page: 'home' };
    return {
      route,
      lastConversationId: (() => {
        const id = this.setting<string | null>('ui.lastConversation', null);
        return id && this.get('SELECT id FROM chats WHERE id=?', id) ? id : null;
      })(),
      projects: this.all<Project>('SELECT * FROM projects ORDER BY updatedAt DESC, rowid DESC').map(
        (p) => ({ ...p, pinned: this.setting<string[]>('ui.pinnedProjects', []).includes(p.id) }),
      ),
      // Side conversations (v0.10.4) and Auto Mode's agents belong to their main conversation, not the sidebar.
      chats: this.all<Chat>(
        'SELECT c.*, (SELECT count(*) FROM messages m WHERE m.chatId=c.id) AS messageCount, (SELECT id FROM agent_sessions a WHERE a.chatId=c.id) AS agentSessionId FROM chats c ORDER BY pinned DESC,updatedAt DESC,c.rowid DESC',
      )
        .filter((c) => !side.has(c.id) && c.id !== secret)
        .map((c) => ({ ...c, pinned: Boolean(c.pinned), kind: projects.has(c.id) || open.get(c.id) ? 'milo' : modes.get(c.id) || (c.agentSessionId ? 'work' : 'chat'), folder: known.has(places[c.id]) ? places[c.id] : null })),
      folders,
      incognito: hidden,
      activity: this.all<Activity>('SELECT * FROM activity ORDER BY id DESC LIMIT 30'),
      preferences: this.preferences(),
    };
  }
  /** What a folder of the sidebar or a project holds, as the sidebar shows it. Null: it is gone. */
  chatsIn(kind: 'folder' | 'project', id: string): { name: string; chats: string[] } | null {
    const side = new Set([...this.setting<string[]>('sidechat.all', []), ...this.setting<string[]>('auto.all', [])]);
    const secret = this.incognitoId();
    const places = this.setting<Record<string, string>>('ui.folderOf', {});
    const name = kind === 'folder' ? this.setting<ChatFolder[]>('ui.folders', []).find((f) => f.id === id)?.name : this.get<{ name: string }>('SELECT name FROM projects WHERE id=?', id)?.name;
    if (name === undefined) return null;
    const chats = kind === 'folder' ? this.all<{ id: string }>('SELECT id FROM chats ORDER BY createdAt').filter((c) => places[c.id] === id) : this.all<{ id: string }>('SELECT id FROM chats WHERE projectId=? ORDER BY createdAt', id);
    return { name, chats: chats.map((c) => c.id).filter((c) => !side.has(c) && c !== secret) };
  }
  search(query: string): SearchResult[] {
    if (!query) return [];
    const pattern = `%${query.replace(/[!%_]/g, '!$&')}%`;
    const projects = this.all<Project>(
      "SELECT * FROM projects WHERE name LIKE ? ESCAPE '!' OR description LIKE ? ESCAPE '!' ORDER BY updatedAt DESC LIMIT 12",
      pattern,
      pattern,
    );
    // Side conversations are found through their main conversation, not in search. An incognito one is never found.
    const side = new Set([...this.setting<string[]>('sidechat.all', []), ...this.setting<string[]>('auto.all', []), this.incognitoId()]);
    const chats = this.all<Chat>(
      "SELECT * FROM chats WHERE title LIKE ? ESCAPE '!' ORDER BY updatedAt DESC LIMIT 24",
      pattern,
    ).filter((c) => !side.has(c.id)).slice(0, 12);
    const messages = this.all<{ id: string; chatId: string; title: string; content: string }>(
      "SELECT m.id,m.chatId,c.title,m.content FROM messages m JOIN chats c ON c.id=m.chatId WHERE m.content LIKE ? ESCAPE '!' ORDER BY m.createdAt DESC LIMIT 40",
      pattern,
    ).filter((m) => !side.has(m.chatId)).slice(0, 20);
    return [
      ...projects.map((p) => ({
        kind: 'project' as const,
        id: p.id,
        title: p.name,
        excerpt: p.description.slice(0, 180),
        projectId: p.id,
      })),
      ...chats.map((c) => ({
        kind: 'chat' as const,
        id: c.id,
        title: c.title,
        excerpt: 'Conversation title',
        chatId: c.id,
      })),
      ...messages.map((m) => {
        const offset = Math.max(0, m.content.toLowerCase().indexOf(query.toLowerCase()) - 55);
        return {
          kind: 'message' as const,
          id: m.id,
          chatId: m.chatId,
          title: m.title,
          excerpt: `${offset ? '…' : ''}${m.content.slice(offset, offset + 180)}`,
        };
      }),
    ];
  }
}
