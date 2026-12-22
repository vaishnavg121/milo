import { useState } from 'react';
import type { Route } from '../state';
import { Button } from '../components/ui';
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
  saveNote: (text: string, projectId?: string) => Promise<void>;
}) {
  const [text, setText] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <div className="home-page clean-home">
      <section>
        <h1>What are we working on?</h1>
        <p>Start a conversation, or open a project to work with your files.</p>
        <div className="home-actions">
          <Button variant="primary" onClick={newChat}>
            New conversation
          </Button>
          <Button aria-label="Open a local project" onClick={openProject}>
            Open project
          </Button>
          <Button onClick={() => navigate({ page: 'workspace' })}>Open workspace</Button>
        </div>
        <button className="arrow-link" onClick={newProject}>
          Create a project
        </button>
        <details className="home-note">
          <summary>Keep a local note</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              setBusy(true);
              void saveNote(text)
                .catch((e) => setError(e.message))
                .finally(() => setBusy(false));
            }}
          >
            <textarea
              aria-label="Start with a local note"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="A thought worth keeping…"
              rows={3}
            />
            <Button disabled={busy || !text.trim()}>Save note</Button>
          </form>
        </details>
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}
