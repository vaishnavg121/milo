import { useState } from 'react';
import {
  ArrowUpRight,
  Clock3,
  Copy,
  Folder,
  FolderOpen,
  MessageCircle,
  MessageSquarePlus,
  Pencil,
  TerminalSquare,
  Trash2,
  Users,
} from 'lucide-react';
import type { Project } from '../../../shared/contracts';
import { ChatKindIcon, KIND } from '../components/ChatKind';
import { ShareDialog } from '../components/Sharing';
import { Button, Empty, IconButton, SectionHeading } from '../components/ui';
import { date, fullDate, request, useMilo, type Route } from '../state';
export function ProjectView({
  project,
  navigate,
  newChat,
  edit,
  removed,
}: {
  project: Project;
  navigate: (route: Route) => void;
  newChat: () => void;
  edit: () => void;
  removed: () => void;
}) {
  const { data, attempt, refresh, notify } = useMilo();
  const [sharing, setSharing] = useState(false);
  const chats = data.chats.filter((c) => c.projectId === project.id);
  const activity = data.activity.filter((a) => a.projectId === project.id).slice(0, 7);
  return (
    <div className="project-page page-enter">
      <Button
        onClick={() =>
          void request('project.pin', { id: project.id, pinned: !project.pinned }).then(() =>
            refresh(),
          )
        }
      >
        {project.pinned ? 'Unpin project' : 'Pin project'}
      </Button>
      <header className="project-heading">
        <span className="project-symbol large">
          <Folder size={29} />
        </span>
        <div>
          <span className="eyebrow">PROJECT OVERVIEW</span>
          <h1>{project.name}</h1>
          <p>
            {project.description || 'A dedicated space for your ideas, context, and conversations.'}
          </p>
        </div>
        <IconButton label="Edit project" onClick={edit}>
          <Pencil size={16} />
        </IconButton>
      </header>
      <div className="project-actions">
        <Button variant="primary" onClick={newChat}>
          <MessageSquarePlus size={15} />
          New project chat
        </Button>
        <Button onClick={() => setSharing(true)}>
          <Users size={15} aria-hidden="true" /> Collaborators
        </Button>
        {sharing && <ShareDialog chat={{ id: project.id, title: project.name }} group="project" close={() => setSharing(false)} />}
        <span className="project-created" title={fullDate(project.createdAt)}>
          <Clock3 size={12} />
          Created {date(project.createdAt)}
        </span>
      </div>
      <div className="project-detail-grid">
        <section>
          <SectionHeading title="Conversations">
            <span className="count-badge">{chats.length}</span>
          </SectionHeading>
          {chats.length ? (
            <div className="home-list">
              {chats.map((c) => (
                <button
                  className="home-list-row"
                  key={c.id}
                  title={KIND[c.kind].name}
                  onClick={() => navigate({ page: 'chat', id: c.id })}
                >
                  <ChatKindIcon kind={c.kind} size={17} />
                  <span>
                    <strong>{c.title}</strong>
                    <small>
                      {c.messageCount} notes · Updated {date(c.updatedAt)}
                    </small>
                  </span>
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
          ) : (
            <Empty
              icon={<MessageCircle size={24} />}
              title="A conversation can start anything"
              action={<Button onClick={newChat}>Start a project chat</Button>}
            >
              Keep decisions, plans, and project context together.
            </Empty>
          )}
          <div className="activity-section">
            <SectionHeading title="Recent activity" />
            <div className="activity-list">
              {activity.map((a) => (
                <div key={a.id}>
                  <span />
                  <p>
                    {a.label}
                    <time title={fullDate(a.at)}>{fullDate(a.at)}</time>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <aside className="project-inspector">
          <div className="directory-card">
            <FolderOpen size={20} />
            <h3>Local directory</h3>
            <p className="directory-path">{project.directory || 'Not linked yet'}</p>
            {project.directory ? (
              <Button
                variant="ghost"
                onClick={() =>
                  void attempt(async () => {
                    await request('clipboard.write', { text: project.directory! });
                    notify('Directory path copied.');
                  })
                }
              >
                <Copy size={12} />
                Copy path
              </Button>
            ) : (
              <Button onClick={edit}>Link a directory</Button>
            )}
            <small>
              A reference, not a move.
              <br />
              Your project files stay untouched.
            </small>
          </div>
          <button className="workspace-preview" onClick={() => navigate({ page: 'workspace' })}>
            <span>
              <TerminalSquare size={19} />
              <small>LOCAL</small>
            </span>
            <h3>The working space</h3>
            <p>
              Files, editor, terminal, Git.
              <br />
              Open a folder to begin.
            </p>
            <span className="preview-link">
              Open Working Mode <ArrowUpRight size={13} />
            </span>
          </button>
          <button
            className="remove-project"
            onClick={() =>
              void attempt(async () => {
                if (await request('project.remove', { id: project.id })) {
                  await refresh();
                  notify('Project removed. Your files and chats were preserved.');
                  removed();
                }
              })
            }
          >
            <Trash2 size={13} />
            Remove project from Milo
          </button>
        </aside>
      </div>
    </div>
  );
}
