import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Github, Globe, Lock } from 'lucide-react';
import { request, useMilo } from '../state';
import { repoName, type GitHubProject, type GitHubPush, type GitHubTarget, type GitHubVisibility } from '../../../shared/github';
import { GitHubSignIn, useGitHubAccount } from './GitHubSignIn';
import { Button, Dialog } from './ui';

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/** Saving, putting on GitHub and pushing, for one project. Nothing here happens without a click. */
export function GitHubBar({ target, revision = 0, changed, openRepo }: { target: GitHubTarget; revision?: number; /** Git was changed here. */ changed?: () => void; openRepo?: (repo: string) => void }) {
  const { notify } = useMilo();
  const account = useGitHubAccount();
  const [project, setProject] = useState<GitHubProject | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState<'publish' | 'signin' | null>(null);
  const [private_, setPrivate] = useState<string[] | null>(null);
  const key = JSON.stringify(target);
  const now = useRef(key);
  now.current = key;
  const load = async () => {
    try {
      const next = await request('github.project', target);
      if (now.current === key) (setProject(next), setError(''));
    } catch (e) {
      if (now.current === key) (setProject(null), setError((e as Error).message));
    }
  };
  useEffect(() => {
    setProject(null);
    setMessage('');
  }, [key]);
  useEffect(() => void load(), [key, revision]);
  async function act(name: string, work: () => Promise<void>) {
    setBusy(name);
    setError('');
    try {
      await work();
      await load();
    } catch (e) {
      await load();
      setError((e as Error).message);
    } finally {
      setBusy('');
      changed?.();
    }
  }
  const save = () =>
    act('save', async () => {
      await request('github.save', { ...target, message: message.trim() || 'Save the current state' });
      setMessage('');
      notify('Saved in Git on this computer.');
    });
  const push = (anyway = false) =>
    act('push', async () => {
      const result = await request('github.push', { ...target, anyway });
      if (result.status === 'check') return setPrivate(result.files);
      setPrivate(null);
      notify(`${result.branch} is on GitHub.`);
    });
  if (!project) return error ? <p className="github-bar inline-error" role="alert">{error}</p> : null;
  const { full, waiting, changes, commits } = project;
  const toPush = commits > 0 && waiting !== 0;
  return (
    <section className="github-bar" aria-label="GitHub">
      <div className="github-line">
        <Github size={18} aria-hidden="true" />
        {full ? (
          <span>
            {openRepo ? <button type="button" className="hub-link" onClick={() => openRepo(full)}>{full}</button> : <strong>{full}</strong>}
            <small className="muted">{!commits ? 'Nothing is saved in Git yet' : waiting === null ? `The branch ${project.branch} is not on GitHub yet` : waiting ? `${many(waiting, 'commit')} not on GitHub yet` : 'Everything saved is on GitHub'}</small>
          </span>
        ) : (
          <span>
            <strong>Only on this computer</strong>
            <small className="muted">{project.problem || 'Put it on GitHub to keep a copy there or share it.'}</small>
          </span>
        )}
        {!project.problem && (full ? (
          <Button type="button" variant={toPush ? 'primary' : 'secondary'} disabled={Boolean(busy) || !toPush} onClick={() => (account?.signedIn ? void push() : setDialog('signin'))}>
            {toPush ? <ArrowUp size={15} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />} {busy === 'push' ? 'Pushing…' : toPush ? 'Push' : 'Pushed'}
          </Button>
        ) : (
          <Button type="button" variant="primary" disabled={Boolean(busy)} onClick={() => setDialog('publish')}>Put on GitHub</Button>
        ))}
      </div>
      {full && project.problem && <p className="muted">{project.problem}</p>}
      {project.repository && !project.problem && changes > 0 && (
        <form
          className="github-save"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <input aria-label="What changed" placeholder="What changed?" maxLength={200} value={message} onChange={(e) => setMessage(e.target.value)} />
          <Button type="submit" disabled={Boolean(busy)}>{busy === 'save' ? 'Saving…' : `Save ${many(changes, 'file')}`}</Button>
        </form>
      )}
      {error && <p className="inline-error" role="alert">{error}</p>}
      {dialog === 'signin' && (
        <Dialog title="Sign in to GitHub" close={() => setDialog(null)}>
          {account?.signedIn ? (
            <div className="github-signin">
              <p>You are signed in as <strong>{account.login}</strong>.</p>
              <Button type="button" variant="primary" onClick={() => (setDialog(null), void push())}>Push now</Button>
            </div>
          ) : <GitHubSignIn note={account?.note} />}
        </Dialog>
      )}
      {private_ && (
        <Dialog title="These files look private" close={() => setPrivate(null)}>
          <PrivateFiles files={private_} />
          <div className="dialog-actions">
            <Button type="button" onClick={() => setPrivate(null)}>Don’t push</Button>
            <Button type="button" variant="danger" disabled={Boolean(busy)} onClick={() => void push(true)}>Push anyway</Button>
          </div>
        </Dialog>
      )}
      {dialog === 'publish' && (
        <Publish
          project={project}
          target={target}
          close={() => {
            setDialog(null);
            void load();
            changed?.();
          }}
        />
      )}
    </section>
  );
}

function PrivateFiles({ files }: { files: string[] }) {
  return (
    <div className="github-private" role="alert">
      <p>Nothing was sent. The project, or an earlier state in its Git history, holds what looks like keys or passwords:</p>
      <ul>{files.slice(0, 12).map((f) => <li key={f}><code>{f}</code></li>)}</ul>
      {files.length > 12 && <p className="muted">and {files.length - 12} more</p>}
    </div>
  );
}

/** Makes a repository for a project. Private unless the user picks public, each time anew. */
function Publish({ project, target, close }: { project: GitHubProject; target: GitHubTarget; close: () => void }) {
  const { notify } = useMilo();
  const account = useGitHubAccount();
  const [name, setName] = useState(() => repoName(project.name));
  const [about, setAbout] = useState('');
  const [visibility, setVisibility] = useState<GitHubVisibility>('private');
  const [include, setInclude] = useState(true);
  const [found, setFound] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fresh = !project.commits;
  async function go(anyway = false) {
    setBusy(true);
    setError('');
    try {
      const result: GitHubPush = await request('github.publish', { ...target, name, about, visibility, include: fresh || include, anyway });
      if (result.status === 'check') return setFound(result.files);
      notify(`Your project is on GitHub: ${result.full}`);
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const real = repoName(name);
  return (
    <Dialog title={found ? 'These files look private' : 'Put this project on GitHub'} close={close}>
      {!account ? <p className="muted">Looking for your sign-in…</p> : !account.signedIn ? <GitHubSignIn note={account.note}><p>Sign in once, then choose a name.</p></GitHubSignIn> : found ? (
        <>
          <PrivateFiles files={found} />
          {error && <p className="inline-error" role="alert">{error}</p>}
          <div className="dialog-actions">
            <Button type="button" disabled={busy} onClick={() => setFound(null)}>Go back</Button>
            <Button type="button" variant="danger" disabled={busy} onClick={() => void go(true)}>{busy ? 'Sending…' : `Send them to a ${visibility} repository`}</Button>
          </div>
        </>
      ) : (
        <form
          className="github-publish"
          onSubmit={(e) => {
            e.preventDefault();
            void go();
          }}
        >
          <label>
            Name
            <input autoFocus maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
            <small className="muted">{real ? `${account.login}/${real}` : 'Use letters or digits.'}</small>
          </label>
          <label>
            Description
            <input maxLength={350} placeholder="Optional" value={about} onChange={(e) => setAbout(e.target.value)} />
          </label>
          <fieldset className="github-visibility">
            <legend>Who can see it</legend>
            {([['private', Lock, 'Private', 'Only you, and people you invite on GitHub.'], ['public', Globe, 'Public', 'Everyone: the code, its history and the email address in your commits.']] as const).map(([id, Icon, title, text]) => (
              <label key={id} className={visibility === id ? 'is-chosen' : ''}>
                <input type="radio" name="github-visibility" checked={visibility === id} onChange={() => setVisibility(id)} aria-label={title} />
                <Icon size={18} aria-hidden="true" />
                <strong>{title}</strong>
                <span>{text}</span>
              </label>
            ))}
          </fieldset>
          {!fresh && project.changes > 0 && (
            <label className="check-row">
              <input type="checkbox" checked={include} onChange={(e) => setInclude(e.target.checked)} />
              <span>Save and send the {many(project.changes, 'changed file')} too</span>
            </label>
          )}
          <p className="muted">Files that hold keys or passwords, such as .env, and installed packages stay on this computer.</p>
          {(error || account.note) && <p className="inline-error" role="alert">{error || account.note}</p>}
          <div className="dialog-actions">
            <Button type="button" onClick={close}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy || !real}>{busy ? 'Sending…' : `Make a ${visibility} repository`}</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
