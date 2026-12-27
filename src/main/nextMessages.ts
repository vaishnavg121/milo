import { randomUUID } from 'node:crypto';
import type { Attachment } from '../shared/attachments';
import { MOST_NEXT, type NextMessage, type NextView } from '../shared/nextMessages';
import type { AttachmentService } from './attachments';
import type { Repository } from './database';

type Stored = NextMessage & { workspaceId?: string };
type Saved = { items: Stored[]; held: string };

/**
 * Messages the user writes while an agent still works. They are kept in the database and sent from here, one after
 * the other, so it does not matter whether the window is open. They go by themselves only after an answer that came to
 * its end: after Stop, a failure or a restart the user decides.
 */
export class NextMessages {
  private sending = new Map<string, string>();

  constructor(
    private repo: Repository,
    private deps: {
      /** Whether an agent works in this conversation. */
      busy: (chatId: string) => boolean;
      /** Sends it as if the user pressed Send. Throws when nothing was sent. */
      send: (chatId: string, message: { text: string; workspaceId?: string; attachments: string[] }) => Promise<void>;
      attachments: Pick<AttachmentService, 'setAside' | 'putBack'>;
      changed: (chatId: string, sent: boolean) => void;
      /** It could not be sent, and nobody may be looking. */
      failed: (chatId: string, why: string) => void;
    },
  ) {
    // Milo was closed while they waited: nothing goes by itself after a restart.
    for (const [chatId, saved] of repo.settingsOf<Saved | null>('chat.next'))
      if (saved?.items.length && !saved.held) repo.saveSetting(this.key(chatId), { ...saved, held: 'Milo was closed before this could go.' });
  }

  private key = (chatId: string) => `chat.next/${chatId}`;
  private read = (chatId: string) => this.repo.setting<Saved | null>(this.key(chatId), null) || { items: [], held: '' };
  private save(chatId: string, next: Saved, sent = false) {
    this.repo.saveSetting(this.key(chatId), next.items.length ? next : null);
    this.deps.changed(chatId, sent);
  }

  view(chatId: string): NextView {
    const { items, held } = this.read(chatId);
    return { items: items.map(({ workspaceId: _workspaceId, ...item }) => item), held, sending: this.sending.get(chatId) || null };
  }

  /** Whether one goes as soon as the agent has finished. */
  waits(chatId: string) {
    const { items, held } = this.read(chatId);
    return items.length > 0 && !held;
  }

  add(chatId: string, text: string, workspaceId?: string, attachments: string[] = []): NextView {
    this.repo.chat(chatId);
    const now = this.read(chatId);
    if (!text.trim()) throw Error('Write a message first.');
    if (now.items.length >= MOST_NEXT) throw Error(`At most ${MOST_NEXT} messages can wait. Let the agent catch up first.`);
    const files: Attachment[] = attachments.length ? this.deps.attachments.setAside(chatId, attachments) : [];
    this.save(chatId, { items: [...now.items, { id: randomUUID(), text, at: new Date().toISOString(), attachments: files, ...(workspaceId ? { workspaceId } : {}) }], held: '' });
    // The agent may have finished while this was on its way here.
    if (!this.deps.busy(chatId)) void this.next(chatId);
    return this.view(chatId);
  }

  take(chatId: string, id: string, edit: boolean) {
    if (this.sending.get(chatId) === id) throw Error('This message is already on its way.');
    const now = this.read(chatId);
    const item = now.items.find((i) => i.id === id);
    if (!item) throw Error('This message is no longer waiting.');
    if (edit) this.deps.attachments.putBack(chatId, item.attachments);
    this.save(chatId, { ...now, items: now.items.filter((i) => i.id !== id) });
    return { text: item.text, view: this.view(chatId) };
  }

  async send(chatId: string) {
    if (this.deps.busy(chatId)) throw Error('The agent is still working. The message goes when it has finished.');
    const now = this.read(chatId);
    if (now.held) this.save(chatId, { ...now, held: '' });
    await this.next(chatId);
    return this.view(chatId);
  }

  /** The agent's turn ended. */
  async ended(chatId: string, how: 'finished' | 'stopped' | 'failed') {
    if (how === 'finished') return this.next(chatId);
    const now = this.read(chatId);
    if (now.items.length && !this.sending.has(chatId)) this.save(chatId, { ...now, held: how === 'stopped' ? 'You stopped the agent.' : 'The agent stopped with a problem.' });
  }

  private async next(chatId: string) {
    const { items, held } = this.read(chatId);
    const item = items[0];
    if (!item || held || this.sending.has(chatId) || this.deps.busy(chatId)) return;
    this.sending.set(chatId, item.id);
    this.deps.changed(chatId, false);
    try {
      if (item.attachments.length) this.deps.attachments.putBack(chatId, item.attachments);
      await this.deps.send(chatId, { text: item.text, workspaceId: item.workspaceId, attachments: item.attachments.map((a) => a.id) });
      this.sending.delete(chatId);
      const now = this.read(chatId);
      this.save(chatId, { ...now, items: now.items.filter((i) => i.id !== item.id) }, true);
    } catch (e) {
      this.sending.delete(chatId);
      if (item.attachments.length) this.deps.attachments.setAside(chatId, item.attachments.map((a) => a.id));
      const why = (e as Error).message;
      this.save(chatId, { ...this.read(chatId), held: why });
      this.deps.failed(chatId, why);
    }
  }

  forget(chatId: string) {
    this.repo.saveSetting(this.key(chatId), null);
  }
}
