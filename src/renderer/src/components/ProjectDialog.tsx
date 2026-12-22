import { useState, type FormEvent } from 'react';
import { FolderOpen, FolderPlus, LoaderCircle } from 'lucide-react';
import type { Project } from '../../../shared/contracts';
import { request, useMilo } from '../state';
import { Button, Dialog } from './ui';
export type ProjectDraft = { project?: Project; chosen?: { token: string; path: string } };
export function ProjectDialog({
  draft,
  close,
  saved,
}: {
  draft: ProjectDraft;
  close: () => void;
  saved: (project: Project) => void;
}) {
  const { refresh, notify } = useMilo();
  const [name, setName] = useState(
    draft.project?.name || draft.chosen?.path.split(/[\\/]/).filter(Boolean).at(-1) || '',
  );
  const [description, setDescription] = useState(draft.project?.description || '');
  const [chosen, setChosen] = useState(draft.chosen),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function choose() {
    try {
      const result = await request('directory.choose', undefined);
      if (result) setChosen(result);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const value = { name, description, directoryToken: chosen?.token };
      const project = draft.project
        ? await request('project.update', { id: draft.project.id, ...value })
        : await request('project.create', value);
      await refresh();
      notify(draft.project ? 'Project updated.' : 'Your project is ready.');
      saved(project);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={draft.project ? 'Edit project' : 'A new place for your ideas'} close={close}>
      <form className="dialog-form" onSubmit={submit}>
        <label>
          Project name
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            placeholder="What are you working on?"
            required
          />
        </label>
        <label>
          Description <span>optional</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="A little context goes a long way."
            maxLength={4000}
            rows={3}
          />
        </label>
        <div className="directory-field">
          <div>
            <FolderOpen size={18} />
            <span>
              <strong>Local directory</strong>
              <small>
                {chosen?.path ||
                  draft.project?.directory ||
                  'Optional. Your files stay exactly where they are.'}
              </small>
            </span>
          </div>
          <Button type="button" onClick={() => void choose()} disabled={busy}>
            Choose folder
          </Button>
        </div>
        <p className="form-note">
          Milo saves a reference to this folder. It won’t move, edit, or delete its files.
        </p>
        {error && (
          <p role="alert" className="inline-error">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <Button type="button" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy || !name.trim()}>
            {busy ? <LoaderCircle size={15} className="spin" /> : <FolderPlus size={15} />}
            {draft.project ? 'Save project' : 'Create project'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
