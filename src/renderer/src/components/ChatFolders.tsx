import { ChevronDown, ChevronRight, Folder, FolderMinus, FolderOpen, FolderPlus, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { ListedChat, Snapshot } from '../../../shared/contracts';
import type { ChatFolder } from '../../../shared/folders';
import { request, useMilo } from '../state';
import { Button, Dialog } from './ui';

const OPEN = 'milo.folders.open';
const read = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(OPEN) || '[]');
  } catch {
    return [];
  }
};
/** Which folders are open is a matter of this screen; what is in them is the same everywhere. */
export function useOpenFolders() {
  const [open, setOpen] = useState(read);
  const set = (id: string, to: boolean) => {
    const next = [...open.filter((x) => x !== id), ...(to ? [id] : [])];
    localStorage.setItem(OPEN, JSON.stringify(next));
    setOpen(next);
  };
  // The folder whose name was clicked last shows its pill. That is not kept.
  const [named, setNamed] = useState<string | null>(null);
  const click = (id: string) => {
    // One that is open already shows its pill first, and is closed by the next click.
    const closes = open.includes(id) && named === id;
    setNamed(closes ? null : id);
    if (closes || !open.includes(id)) set(id, !closes);
  };
  return { isOpen: (id: string) => open.includes(id), set, click, pill: (id: string) => named === id && open.includes(id) };
}

const byTime = (a: ListedChat, b: ListedChat) => b.updatedAt.localeCompare(a.updatedAt);
/** What stands where in the sidebar. A pinned conversation is above, and in its folder too. */
export function sorted(shown: ListedChat[], data: Pick<Snapshot, 'folders'>) {
  const folders = [...(data.folders || [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  const inside = new Map(folders.map((f) => [f.id, shown.filter((c) => c.folder === f.id).sort(byTime)]));
  return {
    pinned: shown.filter((c) => c.pinned).sort(byTime),
    pinnedFolders: folders.filter((f) => f.pinned),
    folders: folders.filter((f) => !f.pinned),
    inside: (f: ChatFolder) => inside.get(f.id) || [],
    recent: shown.filter((c) => !c.pinned && !(c.folder && inside.has(c.folder))).sort(byTime),
  };
}

export function FolderRow({ folder, shared, here, chats, open, toggle, pill, row }: { folder: ChatFolder; shared?: boolean; /** Its home page is open, or the open chat is inside and the folder is shut. */ here?: boolean; chats: ListedChat[]; open: boolean; toggle: () => void; /** The ways of this folder, beside its name. */ pill?: ReactNode; row: (chat: ListedChat) => ReactNode }) {
  return (
    <>
      <button type="button" className={`recent-item folder-item${here ? ' selected' : ''}`} aria-current={here ? 'page' : undefined} aria-expanded={open} title={folder.name} onClick={toggle}>
        {open ? <FolderOpen size={15} aria-hidden="true" /> : <Folder size={15} aria-hidden="true" />}
        <span>{folder.name}</span>
        {shared && <Users size={13} className="folder-shared" aria-label="Shared" />}
        <em aria-label={`${chats.length} ${chats.length === 1 ? 'chat' : 'chats'}`}>{chats.length}</em>
        {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
      </button>
      {pill}
      {open && <div className="folder-inside">{chats.length ? chats.map(row) : <p className="sidebar-hint">No chats in it yet.</p>}</div>}
    </>
  );
}

/** A new folder, or another name for one. `chat`: goes into the new one at once. */
export function FolderName({ folder, chat, close, made }: { folder?: ChatFolder; chat?: ListedChat; close: () => void; made?: (id: string) => void }) {
  const { refresh, attempt } = useMilo();
  const [name, setName] = useState(folder?.name || '');
  return (
    <Dialog title={folder ? 'Rename folder' : 'New folder'} close={close}>
      <form
        className="dialog-form"
        onSubmit={(e) => {
          e.preventDefault();
          void attempt(async () => {
            const saved = await request('folder.save', { id: folder?.id, name: name.trim(), chatId: chat?.id });
            await refresh();
            made?.(saved.id);
            close();
          });
        }}
      >
        <label>
          Name
          <input autoFocus value={name} maxLength={60} required placeholder="University" onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="dialog-actions">
          <Button type="button" onClick={close}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim()}>{folder ? 'Save name' : 'Create folder'}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function MoveToFolder({ chat, close, made }: { chat: ListedChat; close: () => void; made?: (id: string) => void }) {
  const { data, refresh, attempt } = useMilo();
  const [fresh, setFresh] = useState(false);
  const move = (folder: string | null) =>
    void attempt(async () => {
      await request('folder.move', { chatId: chat.id, folder });
      await refresh();
      if (folder) made?.(folder);
      close();
    });
  if (fresh) return <FolderName chat={chat} close={close} made={made} />;
  const { folders, pinnedFolders } = sorted([], data);
  return (
    <Dialog title="Move to folder" close={close}>
      <div className="folder-choice">
        {[...pinnedFolders, ...folders].map((f) => (
          <button key={f.id} type="button" aria-pressed={chat.folder === f.id} onClick={() => move(f.id)}>
            <Folder size={17} aria-hidden="true" /> <span>{f.name}</span> {chat.folder === f.id && <small>It is here</small>}
          </button>
        ))}
        <button type="button" onClick={() => setFresh(true)}><FolderPlus size={17} aria-hidden="true" /> <span>New folder</span></button>
        {chat.folder && <button type="button" onClick={() => move(null)}><FolderMinus size={17} aria-hidden="true" /> <span>Take out of its folder</span></button>}
      </div>
    </Dialog>
  );
}
