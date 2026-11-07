import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Folder,
  FolderOpen,
  FolderPlus,
  MessageCircle,
  MessageSquarePlus,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { ArrowLink, Brand, SectionHeading } from '../components/ui';
import { date, useMilo, type Route } from '../state';

export function Home({
  navigate,
  newChat,
  newProject,
  openProject,
  saveNote,
}: {
  navigate: (route: Route) => void;
  newChat: () => void;
  newProject: () => void;
  openProject: () => void;
  saveNote: (content: string, projectId?: string) => Promise<void>;
}) {
  const { data, studio } = useMilo();
  const [content, setContent] = useState(''),
    [projectId, setProjectId] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!content.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await saveNote(content, projectId || undefined);
      setContent('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="home-page page-enter">
      <div className="home-topline">
        <span className="eyebrow">YOUR SPACE, AT YOUR PACE</span>
        <span className="edition-label">
          <span className="local-dot" /> LOCAL FIRST
        </span>
      </div>
      <div className="home-layout">
        <div className="home-primary">
          <section className="welcome-hero">
            <div className="hero-brand">
              <Brand size={51} />
              <span className="hero-wordmark">
                milo<span>.</span>
              </span>
            </div>
            <span className="eyebrow welcome-kicker">A THOUGHTFUL PLACE TO BEGIN</span>
            <h1>
              Big ideas start
              <br /> with a little space.
            </h1>
            <p>
              Gather your thoughts. Find your focus.
              <br />
              Make room for what comes next.
            </p>
          </section>
          <form className="home-composer" onSubmit={submit}>
            <label htmlFor="home-note" className="sr-only">
              Start with a local note
            </label>
            <textarea
              id="home-note"
              placeholder="What’s on your mind?"
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={100000}
              disabled={busy}
            />
            <div className="home-composer-tools">
              <span className="note-mode">
                <span />
                Local note
              </span>
              <select
                aria-label="Note project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
              >
                <option value="">Personal space</option>
                {data.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                className="send-note"
                aria-label="Create chat with note"
                title="Create chat with note"
                disabled={!content.trim() || busy}
              >
                <ArrowUp size={17} />
              </button>
            </div>
            <p className="home-composer-disclosure">
              Saved on this device. OpenCode sessions are available in Working Mode.
            </p>
          </form>
          {error && (
            <p role="alert" className="inline-error">
              {error}
            </p>
          )}
          <div className="quick-actions">
            <button className="quick-action quick-primary" onClick={newChat}>
              <MessageSquarePlus size={16} />
              <span>
                <strong>Start a conversation</strong>
              </span>
              <ArrowUpRight size={13} />
            </button>
            <button className="quick-action" onClick={newProject}>
              <FolderPlus size={16} />
              <strong>New project</strong>
              <ArrowUpRight size={13} />
            </button>
            <button className="quick-action" onClick={openProject}>
              <FolderOpen size={16} />
              <strong>Open a local project</strong>
              <ArrowUpRight size={13} />
            </button>
          </div>
          <div className="home-recents">
            <section>
              <SectionHeading title="Recent projects">
                <ArrowLink onClick={() => navigate({ page: 'projects' })}>All projects</ArrowLink>
              </SectionHeading>
              {data.projects.length ? (
                <div className="home-list">
                  {data.projects.slice(0, 3).map((project) => (
                    <button
                      className="home-list-row"
                      key={project.id}
                      onClick={() => navigate({ page: 'project', id: project.id })}
                    >
                      <span className="recent-symbol sage">
                        <Folder size={16} />
                      </span>
                      <span>
                        <strong>{project.name}</strong>
                        <small>{project.description || 'A space for your work'}</small>
                      </span>
                      <ArrowUpRight size={13} />
                    </button>
                  ))}
                </div>
              ) : (
                <button className="quiet-empty" onClick={newProject}>
                  <Folder size={21} />
                  <span>
                    <strong>A home for something good.</strong>
                    <small>Create a project to keep context together.</small>
                  </span>
                  <ArrowRight size={14} />
                </button>
              )}
            </section>
            <section>
              <SectionHeading title="Recent conversations">
                <ArrowLink onClick={() => navigate({ page: 'chats' })}>All chats</ArrowLink>
              </SectionHeading>
              {data.chats.length ? (
                <div className="home-list">
                  {data.chats.slice(0, 3).map((chat) => (
                    <button
                      className="home-list-row"
                      key={chat.id}
                      onClick={() => navigate({ page: 'chat', id: chat.id })}
                    >
                      <span className="recent-symbol">
                        <MessageCircle size={16} />
                      </span>
                      <span>
                        <strong>{chat.title}</strong>
                        <small>
                          {chat.messageCount} saved {chat.messageCount === 1 ? 'note' : 'notes'}
                        </small>
                      </span>
                      <time>{date(chat.updatedAt)}</time>
                    </button>
                  ))}
                </div>
              ) : (
                <button className="quiet-empty" onClick={newChat}>
                  <MessageCircle size={21} />
                  <span>
                    <strong>The first page is yours.</strong>
                    <small>Capture an idea, a plan, a possibility.</small>
                  </span>
                  <ArrowRight size={14} />
                </button>
              )}
            </section>
          </div>
        </div>
        <aside className="home-context" aria-label="Workspace context">
          <div className="context-heading">
            <span className="eyebrow">AT A GLANCE</span>
            <Sparkles size={14} />
          </div>
          <section className="context-card">
            <span className="context-card-icon">
              <ShieldCheck size={21} />
            </span>
            <h2>A quieter kind of workspace.</h2>
            <p>
              Local notes stay on this machine. OpenCode sends the requests you explicitly start,
              with provider approvals for tools.
            </p>
            <span className="availability">
              <span />
              Local storage ready
            </span>
          </section>
          <section className="context-card connection-context">
            <div className="context-section-heading">
              <h3>Connections</h3>
              <span className="neutral-badge">OpenCode</span>
            </div>
            <p>Connect OpenCode and choose a discovered model in your opened workspace.</p>
            <button className="arrow-link" onClick={() => navigate({ page: 'agents' })}>
              Open agent controls <ArrowUpRight size={12} />
            </button>
          </section>
          <button className="theme-invitation" onClick={() => navigate({ page: 'settings' })}>
            <SlidersHorizontal size={17} />
            <span>
              <strong>Make it feel like you.</strong>
              <small>
                {studio.palette.charAt(0).toUpperCase() + studio.palette.slice(1)} · Theme Studio
              </small>
            </span>
            <ArrowUpRight size={13} />
          </button>
          <div className="context-footnote">
            <span className="local-dot" />
            Manual mode · You’re in control.
          </div>
        </aside>
      </div>
      <footer className="home-footer">
        <span>MILO / A LITTLE MORE POSSIBILITY.</span>
        <span>
          {data.chats.length} conversations <i>·</i> {data.projects.length} projects
        </span>
      </footer>
    </div>
  );
}
