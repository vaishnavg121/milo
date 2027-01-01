import { ArrowUpRight, FolderOpen, MessageSquarePlus, MoreHorizontal, Pin, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAtWork } from '../atWork';
import { ChatKindIcon, KIND } from '../components/ChatKind';
import { sorted } from '../components/ChatFolders';
import { useShares } from '../components/Sharing';
import { Button, Empty, IconButton } from '../components/ui';
import { date, fullDate, useMilo } from '../state';

/** The home page of a folder of the sidebar: every chat in it, the newest first, and everything that can be done with it. */
export function FolderPage({ id, open, newChat, menu, gone, back }: { id: string; open: (chatId: string) => void; newChat: () => void; menu?: (at: { x: number; y: number }) => void; gone: () => void; /** Stands before the name. */ back?: ReactNode }) {
  const { data } = useMilo();
  const atWork = useAtWork();
  const [shares] = useShares();
  const folder = data.folders?.find((f) => f.id === id);
  if (!folder)
    return (
      <div className="view-loading">
        <h2>This folder is not there any more.</h2>
        <p>Its chats are still in the sidebar.</p>
        <Button onClick={gone}>Back to your chats</Button>
      </div>
    );
  const chats = sorted(data.chats, data).inside(folder);
  const shared = shares?.mine.some((m) => m.group && m.chatId === id && !m.ending);
  return (
    <div className="library-page folder-page page-enter">
      <header className="folder-top">
        {back}
        <span className="folder-mark"><FolderOpen size={24} aria-hidden="true" /></span>
        <div>
          <h1>{folder.name}</h1>
          <p>
            {chats.length} {chats.length === 1 ? 'chat' : 'chats'}
            {folder.pinned && <><i>·</i> <Pin size={12} aria-hidden="true" /> Pinned</>}
            {shared && <><i>·</i> <Users size={12} aria-hidden="true" /> Shared</>}
          </p>
        </div>
        <Button variant="primary" onClick={newChat}><MessageSquarePlus size={16} aria-hidden="true" /> New chat</Button>
        {menu && (
          <IconButton label={`Actions for the folder ${folder.name}`} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); menu({ x: r.left, y: r.bottom }); }}>
            <MoreHorizontal size={18} aria-hidden="true" />
          </IconButton>
        )}
      </header>
      {chats.length ? (
        <div className="chat-library-list">
          {chats.map((c) => (
            <button type="button" className="chat-library-row" key={c.id} onClick={() => open(c.id)}>
              <span className="list-symbol" title={KIND[c.kind].name}><ChatKindIcon kind={c.kind} size={19} /></span>
              <span>
                <strong>{c.title}{c.pinned && <Pin size={11} aria-label="Pinned" />}</strong>
                <small>
                  {KIND[c.kind].name} <i>·</i> {c.messageCount} {c.messageCount === 1 ? 'message' : 'messages'}
                  {atWork[c.id] && <> <i>·</i> <b>{atWork[c.id] === 'asks' ? 'Waits for you' : 'At work'}</b></>}
                </small>
              </span>
              <time dateTime={c.updatedAt} title={fullDate(c.updatedAt)}>{date(c.updatedAt)}</time>
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : (
        <Empty icon={<FolderOpen size={29} />} title="Nothing in it yet" action={<Button variant="primary" onClick={newChat}>Start the first chat</Button>}>
          A chat that you start here stays in this folder. You can also move your other chats into it.
        </Empty>
      )}
    </div>
  );
}
