import { useState } from 'react';
import {
  ArrowUpRight,
  Folder,
  FolderOpen,
  MessageCircle,
  MessageSquarePlus,
  Pin,
  Plus,
  Search,
} from 'lucide-react';
import { ChatKindIcon, ChatKindSelect, KIND, ofKind, type ChatFilter } from '../components/ChatKind';
import { Button, Empty, PageHeader } from '../components/ui';
import { date, fullDate, useMilo, type Route } from '../state';
export function Library({
  kind,
  navigate,
  create,
  openProject,
}: {
  kind: 'chats' | 'projects';
  navigate: (route: Route) => void;
  create: () => void;
  openProject: () => void;
}) {
  const { data } = useMilo();
  const [filter, setFilter] = useState(''),
    [pinned, setPinned] = useState(false),
    [only, setOnly] = useState<ChatFilter>('all');
  const chats = data.chats.filter(
    (c) => c.title.toLowerCase().includes(filter.toLowerCase()) && (!pinned || c.pinned) && ofKind(only)(c),
  );
  const projects = data.projects.filter((p) =>
    `${p.name} ${p.description}`.toLowerCase().includes(filter.toLowerCase()),
  );
  const isChat = kind === 'chats';
  return (
    <div className="library-page page-enter">
      <PageHeader
        title={isChat ? 'Conversations' : 'Projects'}
        description={
          isChat
            ? 'A history of ideas, plans, and things worth keeping.'
            : 'Bring context and conversations together. Keep your files where they belong.'
        }
        action={
          <div className="heading-actions">
            {!isChat && (
              <Button onClick={openProject}>
                <FolderOpen size={15} />
                Open project
              </Button>
            )}
            <Button variant="primary" onClick={create}>
              {isChat ? <MessageSquarePlus size={15} /> : <Plus size={15} />}
              {isChat ? 'New chat' : 'New project'}
            </Button>
          </div>
        }
      />
      <div className="library-toolbar">
        <label className="filter-field">
          <Search size={15} />
          <input
            aria-label={isChat ? 'Filter conversations' : 'Filter projects'}
            placeholder={isChat ? 'Filter conversations…' : 'Filter projects…'}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
        {isChat && <ChatKindSelect chats={data.chats} value={only} change={setOnly} />}
        {isChat && (
          <div className="segmented">
            <button className={!pinned ? 'selected' : ''} onClick={() => setPinned(false)}>
              All
            </button>
            <button className={pinned ? 'selected' : ''} onClick={() => setPinned(true)}>
              <Pin size={12} />
              Pinned
            </button>
          </div>
        )}
        <span>
          {isChat ? chats.length : projects.length} {isChat ? 'conversations' : 'projects'}
        </span>
      </div>
      {isChat ? (
        chats.length ? (
          <div className="chat-library-list">
            {chats.map((c) => (
              <button
                className="chat-library-row"
                key={c.id}
                onClick={() => navigate({ page: 'chat', id: c.id })}
              >
                <span className="list-symbol" title={KIND[c.kind].name}>
                  <ChatKindIcon kind={c.kind} size={19} />
                </span>
                <span>
                  <strong>
                    {c.title}
                    {c.pinned && <Pin size={11} />}
                  </strong>
                  <small>
                    {data.projects.find((p) => p.id === c.projectId)?.name || 'Personal space'}{' '}
                    <i>·</i> {c.messageCount} saved {c.messageCount === 1 ? 'note' : 'notes'}
                  </small>
                </span>
                <time title={fullDate(c.updatedAt)}>{date(c.updatedAt)}</time>
                <ArrowUpRight size={15} />
              </button>
            ))}
          </div>
        ) : (
          <Empty
            icon={<MessageCircle size={29} />}
            title={
              filter
                ? 'No conversations match'
                : only !== 'all'
                  ? 'None of this kind here'
                : pinned
                  ? 'A place for your go-to thoughts'
                  : 'Your first conversation awaits'
            }
            action={<Button onClick={create}>New chat</Button>}
          >
            {filter
              ? 'Try a different filter, or use global search to find saved message content.'
              : only !== 'all'
                ? KIND[only].none
              : 'Create a local conversation and keep your ideas close.'}
          </Empty>
        )
      ) : projects.length ? (
        <div className="project-grid">
          {projects.map((p) => (
            <button
              className="project-card"
              key={p.id}
              onClick={() => navigate({ page: 'project', id: p.id })}
            >
              <div>
                <span className="project-symbol">
                  <Folder size={22} />
                </span>
                <ArrowUpRight size={16} />
              </div>
              <h2>{p.name}</h2>
              <p>{p.description || 'An open space for your next idea.'}</p>
              <footer>
                <span>{((n) => `${n} conversation${n === 1 ? '' : 's'}`)(data.chats.filter((c) => c.projectId === p.id).length)}</span>
                <span title={p.directory || 'No linked directory'}>
                  {p.directory ? (
                    <>
                      <span className="local-dot" />
                      Linked locally
                    </>
                  ) : (
                    'Notes & context'
                  )}
                </span>
              </footer>
            </button>
          ))}
        </div>
      ) : (
        <Empty
          icon={<Folder size={29} />}
          title={filter ? 'No projects match' : 'Make space for something good'}
          action={
            <Button variant="primary" onClick={create}>
              <Plus size={14} />
              Create a project
            </Button>
          }
        >
          {filter
            ? 'Try another project name or description.'
            : 'Start a project or open an existing directory. Milo keeps the context without changing your files.'}
        </Empty>
      )}
    </div>
  );
}
