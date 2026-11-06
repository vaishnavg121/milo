import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock3,
  Folder,
  LoaderCircle,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Trash2,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import type { ChatDetail } from '../../../shared/contracts';
import { Button, Dialog, Empty, IconButton } from '../components/ui';
const LazyMarkdown = lazy(() =>
  import('../components/Markdown').then((module) => ({ default: module.Markdown })),
);
function Markdown({ content }: { content: string }) {
  return (
    <Suspense fallback={<p className="markdown">{content}</p>}>
      <LazyMarkdown content={content} />
    </Suspense>
  );
}
import { fullDate, request, useMilo } from '../state';

export function ChatView({
  id,
  removed,
  opened,
}: {
  id: string;
  removed: () => void;
  opened: (id: string) => void;
}) {
  const { data, attempt, refresh, notify } = useMilo();
  const [detail, setDetail] = useState<ChatDetail | null>(null),
    [error, setError] = useState('');
  const [content, setContent] = useState(''),
    [busy, setBusy] = useState(false),
    [renaming, setRenaming] = useState(false),
    [title, setTitle] = useState('');
  const [menu, setMenu] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    let live = true;
    setDetail(null);
    setError('');
    request('chat.get', { id })
      .then((d) => {
        if (live) setDetail(d);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [id]);
  useEffect(() => {
    end.current?.scrollIntoView({
      behavior:
        document.documentElement.dataset.motion === 'off' ||
        data.preferences.motion === 'reduced' ||
        matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
    });
  }, [detail?.messages.length, data.preferences.motion]);
  async function update(input: { title?: string; pinned?: boolean; projectId?: string | null }) {
    await request('chat.update', { id, ...input });
    setDetail(await request('chat.get', { id }));
    await refresh();
  }
  async function save(e?: FormEvent) {
    e?.preventDefault();
    if (!content.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await request('message.save', { chatId: id, content });
      setDetail(await request('chat.get', { id }));
      await refresh();
      setContent('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      composer.current?.focus();
    }
  }
  if (!detail)
    return (
      <div className="view-loading">
        {error ? (
          <Empty icon={<MessageCircle />} title="This conversation is unavailable">
            {error}
          </Empty>
        ) : (
          <>
            <span className="skeleton skeleton-title" />
            <span className="skeleton" />
            <span className="skeleton skeleton-short" />
          </>
        )}
      </div>
    );
  const { chat, messages } = detail;
  return (
    <div
      className={`chat-layout ${data.preferences.chatHistoryCollapsed ? 'history-collapsed' : ''}`}
    >
      <aside className="chat-history" aria-label="Chat history">
        <header>
          <span>YOUR CONVERSATIONS</span>
          <IconButton
            label={
              data.preferences.chatHistoryCollapsed
                ? 'Expand chat history'
                : 'Collapse chat history'
            }
            onClick={() =>
              void attempt(async () => {
                await request('preferences.update', {
                  chatHistoryCollapsed: !data.preferences.chatHistoryCollapsed,
                });
                await refresh();
              })
            }
          >
            {data.preferences.chatHistoryCollapsed ? (
              <PanelLeftOpen size={15} />
            ) : (
              <PanelLeftClose size={15} />
            )}
          </IconButton>
        </header>
        <div className="history-items">
          {data.chats.map((item) => (
            <button
              key={item.id}
              title={item.title}
              className={item.id === id ? 'selected' : ''}
              onClick={() => opened(item.id)}
            >
              <MessageCircle size={14} />
              <span>
                {item.title}
                <small>
                  {item.messageCount} saved {item.messageCount === 1 ? 'note' : 'notes'}
                </small>
              </span>
              {item.pinned && <Pin size={10} />}
            </button>
          ))}
        </div>
        <p>
          Local conversations.
          <br />
          Always yours.
        </p>
      </aside>
      <div className="chat-view page-enter">
        <header className="chat-header">
          <div>
            <span className="eyebrow">LOCAL CONVERSATION</span>
            <h1 title={chat.title}>{chat.title}</h1>
            <span
              className="chat-dates"
              title={`Created ${fullDate(chat.createdAt)}\nUpdated ${fullDate(chat.updatedAt)}`}
            >
              <Clock3 size={11} />
              Created {fullDate(chat.createdAt)} <span>·</span> {messages.length} saved{' '}
              {messages.length === 1 ? 'note' : 'notes'}
            </span>
          </div>
          <div className="chat-header-actions">
            <IconButton
              label={chat.pinned ? 'Unpin chat' : 'Pin chat'}
              onClick={() =>
                void attempt(async () => {
                  await update({ pinned: !chat.pinned });
                })
              }
            >
              {chat.pinned ? <PinOff size={16} /> : <Pin size={16} />}
            </IconButton>
            <div className="menu-container">
              <IconButton label="Chat actions" aria-expanded={menu} onClick={() => setMenu(!menu)}>
                <MoreHorizontal size={19} />
              </IconButton>
              {menu && (
                <>
                  <div className="menu-dismiss" onClick={() => setMenu(false)} />
                  <div className="dropdown-menu" role="menu">
                    <button
                      role="menuitem"
                      onClick={() => {
                        setTitle(chat.title);
                        setRenaming(true);
                        setMenu(false);
                      }}
                    >
                      <Pencil size={14} />
                      Rename chat
                    </button>
                    <button
                      role="menuitem"
                      className="danger-text"
                      onClick={() => {
                        setMenu(false);
                        void attempt(async () => {
                          if (await request('chat.remove', { id })) {
                            await refresh();
                            notify('Chat deleted.');
                            removed();
                          }
                        });
                      }}
                    >
                      <Trash2 size={14} />
                      Delete chat
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
        <div className="chat-context">
          <Folder size={13} />
          <label htmlFor="chat-project">Project</label>
          <select
            id="chat-project"
            value={chat.projectId || ''}
            onChange={(e) =>
              void attempt(async () => {
                await update({ projectId: e.target.value || null });
              })
            }
          >
            <option value="">Personal space</option>
            {data.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <span className="context-label">Notes stay on this device</span>
        </div>
        <div className="provider-status">
          <span className="neutral-badge">Local notes</span>
          <span>
            Agent <strong>Not connected</strong>
          </span>
          <span>
            Model <strong>Unavailable</strong>
          </span>
          <span>
            Account <strong>Not connected</strong>
          </span>
        </div>
        <div className="message-scroll">
          {messages.length === 0 ? (
            <div className="conversation-empty">
              <span className="conversation-glyph">
                <MessageCircle size={30} />
              </span>
              <h2>A little space to think out loud.</h2>
              <p>
                Save a note, draft a prompt, or work through an idea.
                <br />
                No AI agent is connected yet. This conversation is yours to shape.
              </p>
              <div className="prompt-hints">
                <button
                  onClick={() => {
                    setContent('## What I want to build\n\n');
                    composer.current?.focus();
                  }}
                >
                  Shape an idea
                </button>
                <button
                  onClick={() => {
                    setContent('## Things to explore\n\n- ');
                    composer.current?.focus();
                  }}
                >
                  Start a list
                </button>
                <button
                  onClick={() => {
                    setContent('## Project context\n\n');
                    composer.current?.focus();
                  }}
                >
                  Capture context
                </button>
              </div>
            </div>
          ) : (
            <div className="messages">
              {messages.map((message) => (
                <article className="message" key={message.id} id={`message-${message.id}`}>
                  <div className="note-avatar">M</div>
                  <div className="message-body">
                    <div className="message-meta">
                      <strong>You</strong>
                      <span>Local note</span>
                      <time title={fullDate(message.createdAt)}>
                        {new Date(message.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </time>
                    </div>
                    <Markdown content={message.content} />
                    <div className="message-detail">
                      <Check size={10} />
                      Saved {fullDate(message.createdAt)}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
          <div ref={end} />
        </div>
        <div className="composer-area">
          {error && (
            <p role="alert" className="inline-error">
              {error}
            </p>
          )}
          <form className="chat-composer" onSubmit={save}>
            <label className="sr-only" htmlFor="message-content">
              Write a local note
            </label>
            <textarea
              ref={composer}
              id="message-content"
              value={content}
              disabled={busy}
              onChange={(e) => setContent(e.target.value)}
              placeholder="A thought worth keeping…"
              maxLength={100000}
              rows={3}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  !e.nativeEvent.isComposing &&
                  (e.ctrlKey || e.metaKey || (data.preferences.sendWithEnter && !e.shiftKey))
                ) {
                  e.preventDefault();
                  void save();
                }
              }}
            />
            <div className="composer-toolbar">
              <span className="note-mode">
                <span />
                Local note <small>Markdown supported</small>
              </span>
              <button
                className="send-note"
                aria-label="Save local note"
                title="Save local note"
                disabled={busy || !content.trim()}
              >
                {busy ? <LoaderCircle size={17} className="spin" /> : <ArrowUp size={18} />}
              </button>
            </div>
          </form>
          <div className="composer-disclosure">
            <span>Save notes now. Connect an agent in a later milestone to use AI.</span>
            <span>
              {data.preferences.sendWithEnter
                ? 'Enter to save · Shift Enter for a new line'
                : 'Ctrl Enter to save'}
            </span>
          </div>
        </div>
        {renaming && (
          <Dialog title="Rename conversation" close={() => setRenaming(false)}>
            <form
              className="dialog-form"
              onSubmit={(e) => {
                e.preventDefault();
                void attempt(async () => {
                  await update({ title });
                  setRenaming(false);
                  notify('Conversation renamed.');
                });
              }}
            >
              <label>
                Chat title
                <input
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={100}
                  required
                />
              </label>
              <div className="dialog-actions">
                <Button type="button" onClick={() => setRenaming(false)}>
                  Cancel
                </Button>
                <Button variant="primary" disabled={!title.trim()}>
                  Save title
                </Button>
              </div>
            </form>
          </Dialog>
        )}
      </div>
    </div>
  );
}
