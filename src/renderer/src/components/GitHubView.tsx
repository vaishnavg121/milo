import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CircleDot, ExternalLink, GitBranch, GitCommitHorizontal, Github, GitPullRequest, Globe, Lock, MessageSquare, RefreshCw, Search, Star } from 'lucide-react';
import { request } from '../state';
import type { GitHubItem, GitHubPart, GitHubRepo, GitHubRow } from '../../../shared/github';
import { GitHubSignIn, signOutOfGitHub, useGitHubAccount } from './GitHubSignIn';
import { Button, IconButton } from './ui';

const LazyMarkdown = lazy(() => import('./Markdown').then((m) => ({ default: m.Markdown })));
const Markdown = ({ content }: { content: string }) => <Suspense fallback={null}><LazyMarkdown content={content} /></Suspense>;
type Part = 'about' | GitHubPart;
const PARTS: [Part, string][] = [['about', 'About'], ['commits', 'Commits'], ['branches', 'Branches'], ['pulls', 'Pull requests'], ['issues', 'Issues']];
const ICON = { commits: GitCommitHorizontal, branches: GitBranch, pulls: GitPullRequest, issues: CircleDot };
const STATE = { open: 'Open', closed: 'Closed', merged: 'Merged', draft: 'Draft' };
const NONE = { commits: 'No commits yet.', branches: 'No branches yet.', pulls: 'No pull requests here.', issues: 'No issues here.' };
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const outside = (url: string) => void request('link.open', { url, external: true }).catch(() => {});

/** A README is written for GitHub's page: its HTML, badges and links to other files would not work here. */
const readable = (text: string, repo: GitHubRepo) =>
  text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, i) => (i % 2 ? part : part.replace(/<!--[\s\S]*?-->/g, '').replace(/<\/?[a-z][a-z0-9-]*(\s[^<>]*)?\/?>/gi, '').replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)|!\[[^\]]*\]\([^)]*\)/g, '').replace(/\]\((?!https?:|#|mailto:)\/?(?:\.\/)?([^)\s]+)\)/g, `](https://github.com/${repo.full}/blob/${repo.branch}/$1)`)))
    .join('');

/** Loads something again whenever `key` changes; an answer that comes too late is dropped. */
function useLoaded<T>(key: string, get: () => Promise<T>) {
  const [state, setState] = useState<{ key: string; value: T | null; error: string }>({ key: '', value: null, error: '' });
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let live = true;
    void get().then((value) => live && setState({ key, value, error: '' }), (e: Error) => live && setState({ key, value: null, error: e.message }));
    return () => void (live = false);
  }, [key, again]);
  const fits = state.key === key;
  return { value: fits ? state.value : null, error: fits ? state.error : '', set: (value: T) => setState({ key, value, error: '' }), reload: () => (setState({ key: '', value: null, error: '' }), setAgain((n) => n + 1)) };
}
function Waiting({ error, retry }: { error: string; retry: () => void }) {
  return error ? <div className="github-empty"><p className="inline-error" role="alert">{error}</p><Button type="button" onClick={retry}>Try again</Button></div> : <p className="muted github-empty">Loading…</p>;
}

/** Everything the user has on GitHub, to look at. Milo changes nothing there from this page. */
export function GitHubView({ repo }: { /** Opens at this repository; `at` tells a new wish from an old one. */ repo?: { full: string; at: number } | null }) {
  const account = useGitHubAccount();
  const [open, setOpen] = useState<string | null>(repo?.full || null);
  useEffect(() => {
    if (repo) setOpen(repo.full);
  }, [repo?.at]);
  if (!account) return <div className="github-view"><p className="muted github-empty">Looking for your sign-in…</p></div>;
  if (!account.signedIn)
    return (
      <div className="github-view">
        <div className="github-welcome">
          <Github size={34} aria-hidden="true" />
          <h2>Your GitHub, inside Milo</h2>
          <GitHubSignIn note={account.note}><p>See your repositories, commits, branches, pull requests and issues. Milo puts something there only when you say so.</p></GitHubSignIn>
        </div>
      </div>
    );
  return (
    <div className="github-view">
      <header className="github-head">
        {open ? <Button type="button" variant="ghost" onClick={() => setOpen(null)}><ArrowLeft size={16} aria-hidden="true" /> All repositories</Button> : <h2>Repositories</h2>}
        <span className="muted">{account.login}</span>
        <Button type="button" variant="ghost" onClick={() => void signOutOfGitHub()}>Sign out</Button>
      </header>
      {account.note && <p className="inline-error">{account.note}</p>}
      {open ? <Repo key={open} full={open} /> : <Repos open={setOpen} />}
    </div>
  );
}

function Repos({ open }: { open: (full: string) => void }) {
  const [find, setFind] = useState('');
  const [busy, setBusy] = useState(false);
  const page = useRef(1);
  const list = useLoaded('repos', () => request('github.repos', { page: (page.current = 1) }));
  if (!list.value) return <Waiting error={list.error} retry={list.reload} />;
  const { repos, more } = list.value;
  const shown = repos.filter((r) => `${r.full} ${r.about} ${r.language}`.toLowerCase().includes(find.trim().toLowerCase()));
  const next = async () => {
    setBusy(true);
    try {
      const got = await request('github.repos', { page: page.current + 1 });
      page.current++;
      list.set({ repos: [...repos, ...got.repos.filter((r) => !repos.some((x) => x.full === r.full))], more: got.more });
    } catch {
      /* The button stays, so it can be tried again. */
    }
    setBusy(false);
  };
  return (
    <>
      <div className="github-tools">
        <label className="plugins-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Find a repository" placeholder="Find a repository" value={find} onChange={(e) => setFind(e.target.value)} /></label>
        <IconButton type="button" label="Refresh" onClick={list.reload}><RefreshCw size={16} aria-hidden="true" /></IconButton>
      </div>
      {shown.length ? (
        <ul className="github-list" aria-label="Repositories">
          {shown.map((r) => (
            <li key={r.full}>
              <button type="button" className="github-row" onClick={() => open(r.full)}>
                {r.private ? <Lock size={16} aria-label="Private" /> : <Globe size={16} aria-label="Public" />}
                <span><strong>{r.name}</strong>{r.about && <small>{r.about}</small>}<small className="muted">{[r.owner, r.language, r.archived && 'Archived', r.fork && 'Fork', r.pushedAt && `changed ${day(r.pushedAt)}`].filter(Boolean).join(' · ')}</small></span>
                {r.stars > 0 && <small className="muted"><Star size={13} aria-hidden="true" /> {r.stars}</small>}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="muted github-empty">{find ? 'No repository fits.' : 'You have no repositories yet. Put a project there from the Git tool.'}</p>}
      {more && <Button type="button" disabled={busy} onClick={() => void next()}>{busy ? 'Loading…' : 'Show more'}</Button>}
    </>
  );
}

function Repo({ full }: { full: string }) {
  const repo = useLoaded(full, () => request('github.repo', { repo: full }));
  const [part, setPart] = useState<Part>('about');
  const [branch, setBranch] = useState('');
  const [item, setItem] = useState<{ part: 'commits' | 'pulls' | 'issues'; id: string } | null>(null);
  if (!repo.value) return <Waiting error={repo.error} retry={repo.reload} />;
  const r: GitHubRepo & { readme: string } = repo.value;
  const show = (next: Part) => (setPart(next), setItem(null), setBranch(''));
  return (
    <>
      <div className="github-title">
        <h2>{r.private ? <Lock size={18} aria-label="Private" /> : <Globe size={18} aria-label="Public" />} {r.full}</h2>
        <Button type="button" onClick={() => outside(`https://github.com/${r.full}`)}><ExternalLink size={15} aria-hidden="true" /> Open on GitHub</Button>
      </div>
      {r.about && <p className="github-about">{r.about}</p>}
      <nav className="plugins-tabs" role="tablist" aria-label={`Parts of ${r.name}`}>
        {PARTS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={part === id} onClick={() => show(id)}>{label}</button>)}
      </nav>
      {part === 'about' ? (
        r.readme ? <div className="github-text"><Markdown content={readable(r.readme, r)} /></div> : <p className="muted github-empty">This repository has no README.</p>
      ) : item ? (
        <Item full={full} {...item} back={() => setItem(null)} />
      ) : (
        <Rows
          key={`${part}/${branch}`}
          full={full}
          part={part}
          branch={part === 'commits' ? branch || r.branch : ''}
          open={(row) => (part === 'branches' ? (setBranch(row.id), setPart('commits')) : setItem({ part, id: row.id }))}
        />
      )}
    </>
  );
}

function Rows({ full, part, branch, open }: { full: string; part: GitHubPart; branch: string; open: (row: GitHubRow) => void }) {
  const [closed, setClosed] = useState(false);
  const [busy, setBusy] = useState(false);
  const page = useRef(1);
  const ask = (n: number) => request('github.list', { repo: full, part, page: n, ...(branch ? { branch } : {}), ...(closed ? { closed } : {}) });
  const list = useLoaded(`${full}/${part}/${branch}/${closed}`, () => ask((page.current = 1)));
  const Icon = ICON[part];
  const next = async () => {
    setBusy(true);
    try {
      const got = await ask(page.current + 1);
      page.current++;
      list.set({ rows: [...list.value!.rows, ...got.rows.filter((r) => !list.value!.rows.some((x) => x.id === r.id))], more: got.more });
    } catch {
      /* The button stays, so it can be tried again. */
    }
    setBusy(false);
  };
  return (
    <>
      <div className="github-tools">
        {part === 'commits' && <span className="muted"><GitBranch size={14} aria-hidden="true" /> {branch}</span>}
        {(part === 'pulls' || part === 'issues') && (
          <div className="github-filter" role="group" aria-label="Which ones">
            {[false, true].map((c) => <Button key={String(c)} type="button" aria-pressed={closed === c} onClick={() => setClosed(c)}>{c ? 'Closed' : 'Open'}</Button>)}
          </div>
        )}
        <IconButton type="button" label="Refresh" onClick={list.reload}><RefreshCw size={16} aria-hidden="true" /></IconButton>
      </div>
      {!list.value ? <Waiting error={list.error} retry={list.reload} /> : !list.value.rows.length && !list.value.more ? <p className="muted github-empty">{NONE[part]}</p> : (
        <ul className="github-list" aria-label={PARTS.find(([id]) => id === part)![1]}>
          {list.value.rows.map((r) => (
            <li key={r.id}>
              <button type="button" className="github-row" onClick={() => open(r)}>
                <Icon size={16} aria-hidden="true" />
                <span><strong>{r.title}</strong><small className="muted">{[r.note, r.state && r.state !== 'open' && STATE[r.state], r.by, day(r.at), ...r.labels].filter(Boolean).join(' · ')}</small></span>
                {r.comments > 0 && <small className="muted"><MessageSquare size={13} aria-hidden="true" /> {r.comments}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {list.value?.more && <Button type="button" disabled={busy} onClick={() => void next()}>{busy ? 'Loading…' : 'Show more'}</Button>}
    </>
  );
}

function Item({ full, part, id, back }: { full: string; part: 'commits' | 'pulls' | 'issues'; id: string; back: () => void }) {
  const loaded = useLoaded(`${full}/${part}/${id}`, () => request('github.item', { repo: full, part, id }));
  const label = PARTS.find(([p]) => p === part)![1];
  const item: GitHubItem | null = loaded.value;
  return (
    <article className="github-item">
      <div className="github-title">
        <Button type="button" variant="ghost" onClick={back}><ArrowLeft size={16} aria-hidden="true" /> {label}</Button>
        {item && <Button type="button" onClick={() => outside(item.url)}><ExternalLink size={15} aria-hidden="true" /> Open on GitHub</Button>}
      </div>
      {!item ? <Waiting error={loaded.error} retry={loaded.reload} /> : (
        <>
          <h3>{item.title}</h3>
          <p className="muted">{[part === 'commits' ? id.slice(0, 7) : `#${id}`, item.state && STATE[item.state], item.by, day(item.at)].filter(Boolean).join(' · ')}</p>
          {item.text && <div className="github-text">{part === 'commits' ? <p className="github-plain">{item.text}</p> : <Markdown content={item.text} />}</div>}
          {item.comments.map((c, i) => (
            <section key={i} className="github-comment" aria-label={`Comment by ${c.by || 'someone'}`}>
              <small className="muted">{[c.by, day(c.at)].filter(Boolean).join(' · ')}</small>
              <Markdown content={c.text} />
            </section>
          ))}
          {item.files.length > 0 && <h4>{item.files.length === 1 ? '1 file changed' : `${item.files.length} files changed`}</h4>}
          {item.files.map((f) => (
            <details key={f.path} className="github-file">
              <summary><code>{f.path}</code> <small className="muted">+{f.added} −{f.removed}</small></summary>
              <pre>{f.diff || 'GitHub shows no text for this file.'}</pre>
            </details>
          ))}
        </>
      )}
    </article>
  );
}
