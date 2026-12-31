import { randomUUID } from 'node:crypto';
import { MOST_FOLDERS, type ChatFolder } from '../shared/folders';
import type { Repository } from './database';

const FOLDERS = 'ui.folders';
const PLACES = 'ui.folderOf';

/** The folders of the sidebar, and which conversation is in which. */
export class ChatFolders {
  constructor(private repo: Pick<Repository, 'setting' | 'saveSetting' | 'chat'>) {}
  list = () => this.repo.setting<ChatFolder[]>(FOLDERS, []);
  private places = () => this.repo.setting<Record<string, string>>(PLACES, {});
  private need(id: string) {
    const folder = this.list().find((f) => f.id === id);
    if (!folder) throw Error('This folder does not exist any more.');
    return folder;
  }
  private change(id: string, to: Partial<ChatFolder>) {
    this.need(id);
    this.repo.saveSetting(FOLDERS, this.list().map((f) => (f.id === id ? { ...f, ...to } : f)));
    return this.need(id);
  }
  save({ id, name, chatId }: { id?: string; name: string; chatId?: string }): ChatFolder {
    const all = this.list();
    if (all.some((f) => f.id !== id && f.name.toLowerCase() === name.toLowerCase())) throw Error(`There is a folder “${name}” already.`);
    if (id) return this.change(id, { name });
    if (all.length >= MOST_FOLDERS) throw Error(`Milo keeps up to ${MOST_FOLDERS} folders.`);
    if (chatId) this.repo.chat(chatId);
    const made = { id: randomUUID(), name, pinned: false };
    this.repo.saveSetting(FOLDERS, [...all, made]);
    if (chatId) this.move(chatId, made.id);
    return made;
  }
  pin(id: string, pinned: boolean) {
    this.change(id, { pinned });
    return true;
  }
  move(chatId: string, folder: string | null) {
    this.repo.chat(chatId);
    if (folder) this.need(folder);
    const { [chatId]: _old, ...places } = this.places();
    this.repo.saveSetting(PLACES, folder ? { ...places, [chatId]: folder } : places);
    return true;
  }
  remove(id: string) {
    this.repo.saveSetting(FOLDERS, this.list().filter((f) => f.id !== id));
    this.repo.saveSetting(PLACES, Object.fromEntries(Object.entries(this.places()).filter(([, f]) => f !== id)));
    return true;
  }
  /** The conversation is gone. */
  forget(chatId: string) {
    const { [chatId]: gone, ...places } = this.places();
    if (gone) this.repo.saveSetting(PLACES, places);
  }
}
