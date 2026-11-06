import {
  ArrowUpRight,
  BookOpen,
  Folder,
  FolderOpen,
  FolderPlus,
  MessageCircle,
  MessageSquarePlus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ArrowLink, Brand, SectionHeading } from '../components/ui';
import { date, useMilo, type Route } from '../state';

export function Home({
  navigate,
  newChat,
  newProject,
  openProject,
}: {
  navigate: (route: Route) => void;
  newChat: () => void;
  newProject: () => void;
  openProject: () => void;
}) {
  const { data } = useMilo();
  return (
    <div className="home-page page-enter">
      <div className="home-topline">
        <span className="eyebrow">
          <span className="tiny-diamond" /> A SPACE TO THINK. A PLACE TO BUILD.
        </span>
        <span className="edition-label">DESKTOP / 001</span>
      </div>
      <section className="welcome-hero">
        <div className="hero-ambient" />
        <div className="hero-brand">
          <Brand size={82} className="hero-mark" />
          <span className="hero-wordmark">
            milo<span>.</span>
          </span>
          <span className="hero-version">A LITTLE MORE POSSIBILITY.</span>
        </div>
        <h1>
          Big ideas start
          <br /> with a little space.
        </h1>
        <p>
          Your conversations, projects, and next great thing.
          <br />
          Thoughtfully connected. Entirely on your machine.
        </p>
        <div className="hero-caption">
          <span />
          Your space is ready.
        </div>
      </section>
      <div className="quick-actions">
        <button className="quick-action quick-primary" onClick={newChat}>
          <span className="quick-icon">
            <MessageSquarePlus size={21} />
          </span>
          <span>
            <strong>Start a conversation</strong>
            <small>A thought, a plan, a blank page.</small>
          </span>
          <ArrowUpRight size={17} />
        </button>
        <button className="quick-action" onClick={newProject}>
          <span className="quick-icon">
            <FolderPlus size={21} />
          </span>
          <span>
            <strong>New project</strong>
            <small>Give your ideas a home.</small>
          </span>
          <ArrowUpRight size={17} />
        </button>
        <button className="quick-action" onClick={openProject}>
          <span className="quick-icon">
            <FolderOpen size={21} />
          </span>
          <span>
            <strong>Open a local project</strong>
            <small>Pick up where you left off.</small>
          </span>
          <ArrowUpRight size={17} />
        </button>
      </div>
      <div className="home-recents">
        <section>
          <SectionHeading title="Recent conversations">
            <ArrowLink onClick={() => navigate({ page: 'chats' })}>View all</ArrowLink>
          </SectionHeading>
          {data.chats.length ? (
            <div className="home-list">
              {data.chats.slice(0, 3).map((chat) => (
                <button
                  className="home-list-row"
                  key={chat.id}
                  onClick={() => navigate({ page: 'chat', id: chat.id })}
                >
                  <MessageCircle size={16} />
                  <span>
                    <strong>{chat.title}</strong>
                    <small>
                      {chat.messageCount} saved {chat.messageCount === 1 ? 'note' : 'notes'}
                    </small>
                  </span>
                  <time>{date(chat.updatedAt)}</time>
                  <ArrowUpRight size={13} />
                </button>
              ))}
            </div>
          ) : (
            <div className="home-empty">
              <BookOpen size={24} />
              <h3>The first page is yours.</h3>
              <p>
                Save a thought. Shape a plan.
                <br />
                Your conversations will find a home here.
              </p>
              <ArrowLink onClick={newChat}>Begin a conversation</ArrowLink>
            </div>
          )}
        </section>
        <section>
          <SectionHeading title="Your projects">
            <ArrowLink onClick={() => navigate({ page: 'projects' })}>View all</ArrowLink>
          </SectionHeading>
          {data.projects.length ? (
            <div className="home-list">
              {data.projects.slice(0, 3).map((p) => (
                <button
                  className="home-list-row"
                  key={p.id}
                  onClick={() => navigate({ page: 'project', id: p.id })}
                >
                  <Folder size={17} />
                  <span>
                    <strong>{p.name}</strong>
                    <small>{p.description || 'A space for your work'}</small>
                  </span>
                  <ArrowUpRight size={13} />
                </button>
              ))}
            </div>
          ) : (
            <div className="home-empty project-empty">
              <Folder size={24} />
              <h3>Something worth making.</h3>
              <p>
                Bring notes and conversations together.
                <br />
                Link a local directory when you’re ready.
              </p>
              <ArrowLink onClick={newProject}>Create your first project</ArrowLink>
            </div>
          )}
        </section>
      </div>
      <div className="connection-strip">
        <div>
          <span className="integration-symbol">
            <Sparkles size={18} />
          </span>
          <p>
            <strong>A foundation for what’s next.</strong>
            <span>No agent is connected. Local notes and projects are ready to use.</span>
          </p>
        </div>
        <button onClick={() => navigate({ page: 'agents' })}>
          Integration roadmap <ArrowUpRight size={13} />
        </button>
      </div>
      <footer className="home-footer">
        <span>
          <ShieldCheck size={12} />
          LOCAL FIRST. YOURS ALWAYS.
        </span>
        <span>
          Milo M1A <i>·</i> Built for a thoughtful workflow.
        </span>
      </footer>
    </div>
  );
}
