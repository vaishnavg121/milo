import { randomUUID } from 'node:crypto';
import type { Repository } from './database';
import { HandoffService, estimateTokens } from './handoffService';
import type { CodingRuntime } from '../shared/antigravity';
import {
  DEFAULT_SIDE_CONFIG,
  SIDE_RUNTIMES,
  SIDE_RUNTIME_REASON,
  type SideChatConfig,
  type SideChatSummary,
  type SideContextMode,
  type SideContextPreview,
  type SideRuntime,
} from '../shared/sideChat';
import type { HandoffLayer } from '../shared/handoff';

type Deps = {
  handoffs: Pick<HandoffService, 'sideContext'>;
  runtimeOf: (chatId: string) => CodingRuntime;
  /** Why the main conversation's agent is busy (it may still be writing), or null. */
  busy: (chatId: string) => string | null;
  /** The context window the side runtime reported for the side conversation's model. */
  window: (chatId: string, runtime: CodingRuntime) => { tokens: number; source: string } | null;
  /** v0.10.6: documents attached in the main conversation (their content, not just their names). */
  documents?: (messages: { contextRefs?: unknown }[]) => Promise<{ block: string; files: string[] }>;
  /** The main conversation's reply so far, while its agent is still writing it. */
  live?: (chatId: string) => { runtime: string; text: string; doing: string | null } | null;
  /** Writes the main conversation's full record, which the side agent may read. */
  writeRecord?: (file: string, text: string) => Promise<void>;
};

/** How much of an unfinished reply goes with a side question (its end is the news). */
const LIVE_LIMIT = 24_000;
const LABEL: Record<string, string> = { codex: 'Codex', 'claude-code': 'Claude Code', cursor: 'Cursor', opencode: 'OpenCode', antigravity: 'Antigravity' };

/**
 * Side conversations linked to a main conversation. Each one is an ordinary conversation (its own
 * id, native sessions, model, draft and history) that the sidebar does not list, pinned to Chat
 * mode (the runtime's own read-only mode: it can read the project, never change it). Before each question the main
 * conversation's context is queued for it through the same path handoffs use.
 */
export class SideChatService {
  constructor(private repo: Repository, private deps: Deps) {}

  static isSide(repo: Repository, chatId: string) {
    return Boolean(repo.setting<string | null>(`sidechat.parent/${chatId}`, null));
  }

  parentOf(id: string) {
    const parent = this.repo.setting<string | null>(`sidechat.parent/${id}`, null);
    if (!parent) throw Error('This is not a side conversation.');
    return parent;
  }

  private config(id: string): SideChatConfig {
    return { ...DEFAULT_SIDE_CONFIG, ...this.repo.setting<Partial<SideChatConfig>>(`sidechat.config/${id}`, {}) };
  }
  private saveConfig(id: string, c: SideChatConfig) {
    this.repo.saveSetting(`sidechat.config/${id}`, c);
  }

  private summary(id: string): SideChatSummary {
    const detail = this.repo.chat(id);
    const c = this.config(id);
    const runtime = this.deps.runtimeOf(id);
    return {
      id,
      parentId: this.parentOf(id),
      // Until the user names it, it is called after the agent that answers now.
      title: /^Side chat · (Codex|Claude Code|Cursor)$/.test(detail.chat.title) && LABEL[runtime] ? `Side chat · ${LABEL[runtime]}` : detail.chat.title,
      runtime,
      mode: c.mode,
      syncedAt: c.syncedAt,
      updatedAt: detail.chat.updatedAt,
      messageCount: detail.messages.length,
    };
  }

  list(parentId: string): SideChatSummary[] {
    this.repo.chat(parentId);
    const ids = this.repo.setting<string[]>(`sidechat.children/${parentId}`, []);
    const live: SideChatSummary[] = [];
    for (const id of ids)
      try {
        live.push(this.summary(id));
      } catch {}
    return live.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  create(parentId: string, runtime: SideRuntime) {
    const parent = this.repo.chat(parentId).chat;
    if (SideChatService.isSide(this.repo, parentId)) throw Error('A side conversation cannot have its own side conversations.');
    if (!SIDE_RUNTIMES.includes(runtime)) throw Error('Side Chat runs on Codex, Claude Code or Cursor.');
    // Same project as its parent: a side conversation never reaches into another project.
    const chat = this.repo.createChat(`Side chat · ${LABEL[runtime]}`, parent.projectId);
    this.repo.saveSetting(`chat.autoTitle/${chat.id}`, false);
    this.repo.saveSetting(`sidechat.parent/${chat.id}`, parentId);
    this.repo.saveSetting(`sidechat.children/${parentId}`, [...this.repo.setting<string[]>(`sidechat.children/${parentId}`, []), chat.id]);
    this.repo.saveSetting('sidechat.all', [...this.repo.setting<string[]>('sidechat.all', []), chat.id]);
    this.repo.saveSetting(`chat.runtime/${chat.id}`, runtime);
    this.repo.saveSetting(`chat.activeRuntime/${chat.id}`, runtime);
    this.repo.saveSetting(`chat.mode/${chat.id}`, 'chat');
    this.saveConfig(chat.id, { ...DEFAULT_SIDE_CONFIG });
    return this.summary(chat.id);
  }

  /** Change how the side conversation sees the main one. Snapshot and Custom freeze a package now. */
  async configure(id: string, change: { mode?: SideContextMode; strategy?: 'maximum' | 'smart'; custom?: { messageIds: string[]; layers: HandoffLayer[] } }, workspaceId?: string) {
    const parent = this.parentOf(id);
    const c = this.config(id);
    const next: SideChatConfig = { ...c, ...('strategy' in change && change.strategy ? { strategy: change.strategy } : {}) };
    if (change.mode) next.mode = change.mode;
    if (change.custom) next.custom = { messageIds: change.custom.messageIds.slice(0, 500), layers: change.custom.layers };
    if (change.mode === 'snapshot' || change.mode === 'custom' || (change.custom && next.mode === 'custom')) {
      const pkg = await this.build(id, parent, next, workspaceId, false);
      await this.store(pkg);
      next.frozen = { text: pkg.text, at: new Date().toISOString(), sent: false };
    }
    if (change.mode === 'follow' && c.mode !== 'follow') {
      // Following again: the next question brings everything since the last delivered sync.
      next.frozen = null;
    }
    if (change.mode === 'independent') next.frozen = null;
    this.saveConfig(id, next);
    return this.summary(id);
  }

  private async build(id: string, parent: string, c: SideChatConfig, workspaceId: string | undefined, followUp: boolean) {
    const runtime = this.deps.runtimeOf(id);
    const all = this.finished(parent);
    const window = this.deps.window(id, runtime);
    const side = { record: { chatId: id, name: 'main-conversation' }, live: c.mode === 'custom' ? undefined : this.liveNote(parent) || undefined };
    let pkg: Awaited<ReturnType<Deps['handoffs']['sideContext']>>;
    let used = all;
    if (c.mode === 'custom' && c.custom) {
      pkg = await this.deps.handoffs.sideContext(parent, workspaceId, runtime, window, { strategy: 'custom', messageIds: c.custom.messageIds, layers: c.custom.layers }, side);
      used = c.custom.layers.includes('attachments') ? all.filter((m) => c.custom!.messageIds.includes(m.id)) : [];
    } else if (followUp) {
      const from = c.syncedMessageId ? all.findIndex((m) => m.id === c.syncedMessageId) : -1;
      used = all.slice(from + 1);
      pkg = await this.deps.handoffs.sideContext(parent, workspaceId, runtime, window, {
        strategy: 'custom',
        messageIds: used.map((m) => m.id),
        layers: ['history', 'checkpoint', 'project', 'evidence'],
        followUp: true,
      }, side);
    } else pkg = await this.deps.handoffs.sideContext(parent, workspaceId, runtime, window, { strategy: c.strategy }, side);
    // The documents themselves (text, and read-only copies of PDFs and images), not only their names.
    const docs = used.length && this.deps.documents ? await this.deps.documents(used).catch(() => null) : null;
    HandoffService.readable(this.repo, id, [...(docs?.files || []), ...(pkg.record && this.deps.writeRecord ? [pkg.record.file] : [])]);
    if (!docs?.block) return pkg;
    const text = `${pkg.text}\n\n${docs.block}`;
    return { ...pkg, text, tokens: estimateTokens(text) };
  }

  /** The main conversation's finished messages. One still being written is not counted as seen: it goes as the live note now, and whole once it is done. */
  private finished(parent: string) {
    return this.repo.chat(parent).messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && m.state !== 'streaming');
  }

  /** What the main agent has said and is doing in the turn it has not finished. */
  private liveNote(parent: string) {
    const live = this.deps.live?.(parent);
    if (!live || (!live.text.trim() && !live.doing)) return null;
    const text = live.text.trim();
    const start = Math.max(0, text.length - LIVE_LIMIT);
    return [
      `## What ${LABEL[live.runtime] || live.runtime} is doing right now in the main conversation (unfinished: it may still change)`,
      ...(live.doing ? [live.doing] : []),
      ...(text ? [`Its reply so far${start ? ' (the last part)' : ''}:`, text.slice(start)] : ['It has not written any of its reply yet.']),
    ].join('\n');
  }

  /** Everything the side agent needs again, when its own earlier session could not be reopened. */
  async again(id: string, workspaceId?: string) {
    const c = this.config(id);
    if (c.mode === 'independent') return null;
    if (c.mode !== 'follow') return c.frozen?.text || null;
    const pkg = await this.build(id, this.parentOf(id), c, workspaceId, false);
    await this.store(pkg);
    return pkg.text;
  }

  private async store(pkg: { record: { file: string; text: string } | null }) {
    if (pkg.record) await this.deps.writeRecord?.(pkg.record.file, pkg.record.text);
  }

  /** What the next question would carry, without queuing it. */
  inspect(id: string, workspaceId?: string) {
    return this.preview(id, workspaceId, false);
  }

  /** Queue the context for the side conversation's next question (delivered when the runtime accepts it). */
  prepare(id: string, workspaceId?: string) {
    return this.preview(id, workspaceId, true);
  }

  private async preview(id: string, workspaceId: string | undefined, queue: boolean): Promise<SideContextPreview> {
    const parent = this.parentOf(id);
    const runtime = this.deps.runtimeOf(id);
    if (!SIDE_RUNTIMES.includes(runtime as SideRuntime)) throw Error(SIDE_RUNTIME_REASON[runtime as 'opencode' | 'antigravity'] || 'Side Chat runs on Codex, Claude Code or Cursor.');
    let c = this.config(id);
    const key = `chat.pendingContext/${id}/${runtime}`;
    const pending = this.repo.setting<{ handoffId: string } | null>(key, null);
    // A queued package that was delivered since: its sync point is now the side agent's.
    if (!pending && c.pendingSyncTo) {
      c = { ...c, syncedMessageId: c.pendingSyncTo.messageId, syncedAt: c.pendingSyncTo.at, pendingSyncTo: null };
      if (c.frozen && !c.frozen.sent) c = { ...c, frozen: { ...c.frozen, sent: true } };
      this.saveConfig(id, c);
    }
    const all = this.finished(parent);
    const last = all.at(-1) || null;
    const mainBusy = this.deps.busy(parent);
    const result = (text: string | null, summary: string, extra: Partial<SideContextPreview> = {}): SideContextPreview => ({
      mode: c.mode,
      text,
      tokens: text ? estimateTokens(text) : 0,
      budgetTokens: 0,
      summary,
      newMessages: 0,
      mainBusy,
      warnings: [],
      ...extra,
    });
    if (c.mode === 'independent') {
      if (queue && pending) this.repo.saveSetting(key, null);
      return result(null, 'Independent: this side conversation does not read the main conversation.');
    }
    if (c.mode === 'snapshot' || c.mode === 'custom') {
      if (!c.frozen) return result(null, 'Nothing frozen yet: choose Snapshot or Custom again.');
      if (c.frozen.sent) return result(null, `${c.mode === 'snapshot' ? 'Snapshot' : 'Custom context'} from ${new Date(c.frozen.at).toLocaleString()} was already sent; later main-conversation activity is not included.`);
      if (queue) {
        this.repo.saveSetting(key, { handoffId: `side:${randomUUID()}`, text: c.frozen.text, createdAt: new Date().toISOString() });
        this.saveConfig(id, { ...c, pendingSyncTo: { messageId: last?.id || null, at: new Date().toISOString() } });
      }
      return result(c.frozen.text, `${c.mode === 'snapshot' ? 'Snapshot' : 'Custom context'} from ${new Date(c.frozen.at).toLocaleString()}, sent with your next question.`, { tokens: estimateTokens(c.frozen.text) });
    }
    // Follow: everything the first time; afterwards only what is new (undelivered packages are rebuilt, never lost).
    const followUp = Boolean(c.syncedMessageId);
    const fresh = followUp ? all.length - 1 - all.findIndex((m) => m.id === c.syncedMessageId) : all.length;
    if (followUp && fresh <= 0) {
      const live = this.liveNote(parent);
      if (live) {
        const text = `[Milo Side Chat update: the main conversation has no finished messages since your last question.]\n\n${live}`;
        if (queue) this.repo.saveSetting(key, { handoffId: `side:${randomUUID()}`, text, createdAt: new Date().toISOString() });
        return result(text, 'The main agent is still working: its reply so far is included.');
      }
      if (queue && pending) this.repo.saveSetting(key, null);
      return result(null, `No new messages in the main conversation since ${c.syncedAt ? new Date(c.syncedAt).toLocaleString() : 'the last question'}.${mainBusy ? ' Its agent is still working and has not written anything yet.' : ''}`);
    }
    const pkg = await this.build(id, parent, c, workspaceId, followUp);
    if (queue) {
      await this.store(pkg);
      this.repo.saveSetting(key, { handoffId: `side:${randomUUID()}`, text: pkg.text, createdAt: new Date().toISOString() });
      this.saveConfig(id, { ...c, pendingSyncTo: { messageId: last?.id || null, at: new Date().toISOString() } });
    }
    return result(
      pkg.text,
      followUp
        ? `${fresh} new main-conversation message${fresh === 1 ? '' : 's'} since your last question, with the current project state${pkg.checkpoint.live ? ' and the reply being written now' : ''}.`
        : `The main conversation (${c.strategy === 'smart' ? 'Smart' : 'Maximum'} context: ${pkg.checkpoint.recent.length} message${pkg.checkpoint.recent.length === 1 ? '' : 's'}${pkg.checkpoint.projectProfile ? ', project profile' : ''}${pkg.checkpoint.git ? ', Git state' : ''}${pkg.checkpoint.live ? ', the reply being written now' : ''}).`,
      { tokens: pkg.tokens, budgetTokens: pkg.budget.tokens, newMessages: fresh, warnings: [...pkg.checkpoint.warnings, ...pkg.omitted].slice(0, 8) },
    );
  }

  /** Make the side conversation an ordinary conversation in the sidebar (its history and sessions are kept). */
  promote(id: string) {
    const parent = this.parentOf(id);
    this.repo.saveSetting(`sidechat.parent/${id}`, null);
    this.repo.saveSetting(`sidechat.children/${parent}`, this.repo.setting<string[]>(`sidechat.children/${parent}`, []).filter((x) => x !== id));
    this.repo.saveSetting('sidechat.all', this.repo.setting<string[]>('sidechat.all', []).filter((x) => x !== id));
    this.repo.saveSetting(`chat.pendingContext/${id}/${this.deps.runtimeOf(id)}`, null);
    return { id };
  }

  /** A deleted conversation's side conversations: removed with it (returns their ids). */
  childrenOf(parentId: string) {
    return this.repo.setting<string[]>(`sidechat.children/${parentId}`, []);
  }
  forget(id: string) {
    const parent = this.repo.setting<string | null>(`sidechat.parent/${id}`, null);
    if (parent) this.repo.saveSetting(`sidechat.children/${parent}`, this.repo.setting<string[]>(`sidechat.children/${parent}`, []).filter((x) => x !== id));
    this.repo.saveSetting('sidechat.all', this.repo.setting<string[]>('sidechat.all', []).filter((x) => x !== id));
    this.repo.saveSetting(`sidechat.parent/${id}`, null);
  }
}
