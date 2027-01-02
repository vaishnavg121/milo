import { sure } from '../components/Asks';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, ExternalLink, FileJson, NotebookText, Play, Plug, RefreshCw, Search, ShieldCheck, Square, Trash2, TriangleAlert } from 'lucide-react';
import { request, useMilo } from '../state';
import { useAgent } from '../agentState';
import { Button, Dialog } from '../components/ui';
import { GitHubView } from '../components/GitHubView';
import { PLUGIN_CATALOG, catalogCategoryLabel, pinnedVersion, type CatalogCategory, type CatalogEntry } from '../../../shared/pluginCatalog';
import {
  PLUGIN_RUNTIMES,
  WRITE_CAPABILITIES,
  capabilityLabel,
  pluginRuntimeLabel,
  sideChatTools,
  stateLabel,
  type ExternalServer,
  type PluginCare,
  type PluginDraft,
  type PluginOperations,
  type PluginDependency,
  dependencyFor,
  type PluginLogLine,
  type PluginRecord,
  type PluginRuntime,
  type PluginToolCall,
  type RuntimeSupport,
  reaches,
  type PluginFindings,
} from '../../../shared/plugins';
import { isNewer, pluginGroup, readsOnly } from '../../../shared/miloPlugins';
import { ConnectObsidian } from '../components/ConnectObsidian';
import { Packages } from './PluginPackages';

export type PluginsTab = 'discover' | 'packages' | 'github' | 'installed' | 'updates' | 'custom' | 'runtimes' | 'diagnostics';
const TABS: [PluginsTab, string][] = [
  ['discover', 'Discover'],
  ['packages', 'Packages'],
  ['github', 'GitHub'],
  ['installed', 'Installed'],
  ['updates', 'Updates'],
  ['custom', 'Custom'],
  ['runtimes', 'Runtimes'],
  ['diagnostics', 'Diagnostics'],
];
const trustLabel = { official: 'Official', reference: 'MCP reference', 'third-party': 'Third party', community: 'Community (not reviewed)', custom: 'Added by you' } as const;
const authLabel = { none: 'No account', 'api-key': 'API key', token: 'Access token', oauth: 'Sign in (OAuth)', 'cli-login': 'Its own CLI sign-in' } as const;

function Badge({ tone = 'neutral', children }: { tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'official'; children: ReactNode }) {
  return <span className={`plugin-badge is-${tone}`}>{children}</span>;
}
const stateTone = (s: PluginRecord['health']['state']) => (s === 'ready' ? 'good' : s === 'auth-required' || s === 'restart-required' || s === 'connecting' ? 'warn' : s === 'installed' || s === 'disabled' ? 'neutral' : 'bad');

/** The plugin directory: discover, install once, choose per agent, check and diagnose. */
export function PluginsView({ initialTab, focus }: { initialTab?: PluginsTab; focus?: string }) {
  const { notify } = useMilo();
  const { workspace } = useAgent();
  const [tab, setTab] = useState<PluginsTab>(initialTab || 'discover');
  const [plugins, setPlugins] = useState<PluginRecord[] | null>(null);
  const [support, setSupport] = useState<RuntimeSupport[]>([]);
  const [adding, setAdding] = useState<{ entry: CatalogEntry | null; draft: PluginDraft } | null>(null);
  const [care, setCare] = useState<PluginCare | null>(null);
  // Newer versions are looked for once a day, when somebody opens this page.
  useEffect(() => void request('plugins.look', { now: false }).then(setCare).catch(() => {}), []);
  const load = async () => {
    const r = await request('plugins.list', undefined);
    setPlugins(r.plugins);
    setSupport(r.support);
  };
  useEffect(() => {
    void load().catch((e) => notify((e as Error).message, true));
  }, []);
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  const installedIds = new Set((plugins || []).map((p) => p.catalogId).filter(Boolean));
  const attention = (plugins || []).filter((p) => p.enabled && !['ready', 'installed'].includes(p.health.state)).length;
  return (
    <div className="plugins-view">
      <header className="plugins-head">
        <div>
          <h1>
            <Plug size={20} /> Plugins
          </h1>
          <p className="muted">Tools for your coding agents, installed once in Milo. You choose which agents may use each one; every tool call that changes something asks you first.</p>
        </div>
      </header>
      <nav className="plugins-tabs" role="tablist" aria-label="Plugin views">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
            {id === 'installed' && plugins?.length ? <span className="hub-count">{plugins.length}</span> : null}
            {id === 'updates' && care?.news.some((n) => n.state === 'waiting') ? <span className="hub-attention" aria-label="Newer versions wait for your yes" /> : null}
            {id === 'diagnostics' && attention ? <span className="hub-attention" aria-label={`${attention} need attention`} /> : null}
          </button>
        ))}
      </nav>
      <div className="plugins-body" role="tabpanel" aria-label={TABS.find(([id]) => id === tab)?.[1]}>
        {tab === 'discover' && <Obsidian />}
        {tab === 'discover' && <Discover installed={installedIds} add={(entry) => setAdding({ entry, draft: draftFrom(entry, workspace) })} />}
        {tab === 'packages' && <Packages installed={installedIds} add={(entry) => setAdding({ entry, draft: draftFrom(entry, workspace) })} />}
        {tab === 'github' && <GitHubView />}
        {tab === 'installed' && <QuickWeb />}
        {tab === 'installed' && <Installed plugins={plugins} support={support} reload={load} focus={focus} care={care} />}
        {tab === 'updates' && <Updates plugins={plugins} care={care} setCare={setCare} reload={load} />}
        {tab === 'custom' && <Custom open={(draft) => setAdding({ entry: null, draft })} />}
        {tab === 'runtimes' && <Runtimes support={support} reload={load} />}
        {tab === 'diagnostics' && <Diagnostics plugins={plugins} reload={load} />}
      </div>
      {adding && (
        <SetupDialog
          entry={adding.entry}
          draft={adding.draft}
          support={support}
          close={() => setAdding(null)}
          done={async (p) => {
            setAdding(null);
            await load();
            setTab('installed');
            notify(p.health.state === 'ready' ? `${p.name} is connected: ${p.discovery?.tools.length || 0} tools.` : `${p.name} was added: ${stateLabel[p.health.state]}${p.health.error ? ` (${p.health.error})` : ''}.`, p.health.state !== 'ready');
          }}
        />
      )}
    </div>
  );
}

export function draftFrom(entry: CatalogEntry, workspace: { id: string; name: string } | null): PluginDraft {
  return {
    name: entry.name,
    transport: entry.install.transport,
    command: entry.install.command || null,
    args: entry.install.args || [],
    url: entry.install.url || null,
    env: (entry.install.env || []).map((s) => ({ name: s.name, secret: s.secret })),
    headers: (entry.install.headers || []).map((s) => ({ name: s.name, secret: s.secret })),
    capabilities: entry.capabilities,
    catalogId: entry.id,
    scope: workspace && entry.install.transport !== 'milo' && entry.capabilities.some((c) => c === 'read-files' || c === 'modify-files') ? { kind: 'project', workspaceId: workspace.id, name: workspace.name } : { kind: 'global' },
  };
}

/** Obsidian is no tool for agents but the user's own notes, so it stands above the list with steps of its own. */
function Obsidian() {
  const [vault, setVault] = useState<string | null>();
  const [open, setOpen] = useState(false);
  const read = () => void request('vault.view', undefined).then((v) => setVault(v.folder)).catch(() => {});
  useEffect(read, []);
  if (vault === undefined) return null;
  return (
    <section className="obsidian-entry" aria-label="Obsidian">
      <NotebookText size={22} aria-hidden="true" />
      <div>
        <strong>Obsidian</strong>
        <p className="muted">{vault ? `Connected: ${vault.split(/[\\/]/).at(-1)}` : 'Your notes as a moving picture in Milo. They stay on this computer.'}</p>
      </div>
      <Button variant={vault ? undefined : 'primary'} onClick={() => setOpen(true)}>{vault ? 'Change' : 'Connect'}</Button>
      {open && <ConnectObsidian from={vault ? 'folders' : 'start'} close={() => (setOpen(false), read())} />}
    </section>
  );
}

// ---------------------------------------------------------------- Discover

function Discover({ installed, add }: { installed: Set<string | null>; add: (e: CatalogEntry) => void }) {
  const [source, setSource] = useState<'reviewed' | 'registry'>('reviewed');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CatalogCategory | 'all'>('all');
  const [noAccount, setNoAccount] = useState(false);
  const [onlyInstalled, setOnlyInstalled] = useState(false);
  const [registry, setRegistry] = useState<PluginOperations['plugins.registry']['output'] | null>(null);
  const [loading, setLoading] = useState(false);
  const asked = useRef(0);
  const needle = query.trim().toLowerCase();
  // The registry is searched live (debounced); an answer for an older search is ignored.
  useEffect(() => {
    if (source !== 'registry') return;
    const n = ++asked.current;
    setLoading(true);
    const t = setTimeout(() => {
      void request('plugins.registry', { query: query.trim() })
        .then((r) => n === asked.current && setRegistry(r))
        .catch((e) => n === asked.current && setRegistry({ entries: [], next: null, at: '', stale: true, error: (e as Error).message, skipped: 0 }))
        .finally(() => n === asked.current && setLoading(false));
    }, 350);
    return () => clearTimeout(t);
  }, [source, query]);
  const more = () => {
    if (!registry?.next) return;
    const n = ++asked.current;
    setLoading(true);
    void request('plugins.registry', { query: query.trim(), cursor: registry.next })
      .then((r) => n === asked.current && setRegistry((prev) => ({ ...r, entries: [...(prev?.entries || []), ...r.entries.filter((e) => !prev?.entries.some((p) => p.id === e.id))] })))
      .finally(() => n === asked.current && setLoading(false));
  };
  const pool = source === 'reviewed' ? PLUGIN_CATALOG : registry?.entries || [];
  const list = pool.filter(
    (e) =>
      (category === 'all' || e.category === category) &&
      (!noAccount || e.auth === 'none') &&
      (!onlyInstalled || installed.has(e.id)) &&
      (source === 'registry' || !needle || `${e.name} ${e.publisher} ${e.description} ${catalogCategoryLabel[e.category]}`.toLowerCase().includes(needle)),
  );
  const categories = (Object.keys(catalogCategoryLabel) as CatalogCategory[]).filter((c) => pool.some((e) => e.category === c));
  return (
    <section aria-label="Plugin catalog" className="plugins-section">
      <div className="plugins-toolbar">
        <div className="font-filters" role="group" aria-label="Plugin source">
          <button type="button" aria-pressed={source === 'reviewed'} onClick={() => setSource('reviewed')} title="Plugins Milo checked before listing">
            Reviewed by Milo
          </button>
          <button type="button" aria-pressed={source === 'registry'} onClick={() => setSource('registry')} title="Live from the official MCP Registry; not reviewed by Milo">
            MCP Registry
          </button>
        </div>
        <label className="plugins-search">
          <Search size={14} aria-hidden="true" />
          <input type="search" aria-label="Search plugins" placeholder={source === 'registry' ? 'Search the MCP Registry…' : 'Search plugins…'} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <select aria-label="Plugin category" value={category} onChange={(e) => setCategory(e.target.value as CatalogCategory | 'all')}>
          <option value="all">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{catalogCategoryLabel[c]}</option>)}
        </select>
        <div className="font-filters" role="group" aria-label="Plugin filters">
          <button type="button" aria-pressed={noAccount} onClick={() => setNoAccount(!noAccount)}>
            No account needed
          </button>
          <button type="button" aria-pressed={onlyInstalled} onClick={() => setOnlyInstalled(!onlyInstalled)}>
            Installed
          </button>
        </div>
      </div>
      {source === 'reviewed' ? (
        <details className="muted plugins-note">
          <summary>How Milo chose these</summary>
          Milo checked each entry before listing it (a live connection, its sign-in challenge, or its npm or PyPI package; the date is on each). “Official” means published by the service itself; “MCP reference” are the protocol project’s own servers; “Third party” are community projects Milo checked. Listing is not installing: nothing runs until you add it.
        </details>
      ) : (
        <p className="muted plugins-note" role="status" aria-label="Registry status">
          {registry?.stale
            ? `${registry.error} ${registry.entries.length ? `Showing the last list from ${new Date(registry.at).toLocaleString()}.` : 'Try again later, or use the reviewed catalog.'}`
            : registry
              ? `Live from the official MCP Registry (${new Date(registry.at).toLocaleTimeString()}). Community listings are not reviewed by Milo: check the publisher before adding one. Milo builds each launch itself from the listed package and version and shows it before anything runs.`
              : 'Searching the MCP Registry…'}
        </p>
      )}
      <ul className="plugin-list" aria-label="Catalog" aria-busy={loading}>
        {list.map((e) => (
          <li key={e.id} className={`plugin-row${e.availability === 'unavailable' ? ' is-unavailable' : ''}`} aria-label={e.name}>
            <div className="plugin-row-main">
              <div className="plugin-row-title">
                <strong>{e.name}</strong>
                <Badge tone={e.trust === 'official' ? 'official' : e.trust === 'community' ? 'warn' : 'neutral'}>{trustLabel[e.trust]}</Badge>
                <span className="muted">{e.publisher}</span>
              </div>
              <p>{e.description}</p>
              {e.note && <small className="plugin-warn">{e.note}</small>}
              <details className="plugin-more">
                <summary>Details</summary>
                <small className="muted">
                  {catalogCategoryLabel[e.category]} · {e.install.transport === 'http' ? 'Remote' : e.install.transport === 'milo' ? 'Part of Milo' : 'Local'} · {authLabel[e.auth]}
                  {e.requires ? ` · Needs ${e.requires}` : ''}
                  {e.license ? ` · ${e.license}` : ''}
                </small>
                <small className="muted plugin-verified" title={e.verified.how}>
                  <ShieldCheck size={12} /> {e.verified.how}
                  {e.trust !== 'community' && e.verified.at ? ` (${e.verified.at})` : ''}
                </small>
              </details>
            </div>
            <div className="plugin-row-actions">
              {e.availability === 'unavailable' ? (
                <Badge tone="bad">{e.trust === 'community' ? 'Manual setup' : 'Not available'}</Badge>
              ) : installed.has(e.id) ? (
                <Badge tone="good">Installed</Badge>
              ) : (
                <Button onClick={() => add(e)} aria-label={`Add ${e.name}`}>
                  Add
                </Button>
              )}
              <a className="plugin-link" href={e.homepage} target="_blank" rel="noreferrer" aria-label={`${e.name} documentation`}>
                <ExternalLink size={13} />
              </a>
            </div>
          </li>
        ))}
      </ul>
      {source === 'registry' && registry?.next && !registry.stale && (
        <Button disabled={loading} onClick={more}>
          {loading ? 'Loading…' : 'Load more'}
        </Button>
      )}
      {!list.length && !loading && <p className="muted">{source === 'registry' && !registry?.stale ? 'Nothing in the registry matches.' : 'No plugin matches.'} Try the other source, or add any MCP server under Custom.</p>}
    </section>
  );
}

// ---------------------------------------------------------------- Setup (preview, secrets, runtimes, confirm)

/**
 * The program a local server needs (Node.js for npx, uv for uvx, Docker…): found or not, and how to
 * get it. Node.js and uv can be installed with winget after you confirm; nothing installs by itself.
 */
function DependencyCheck({ command }: { command: string | null | undefined }) {
  const needed = dependencyFor(command);
  const [deps, setDeps] = useState<PluginDependency[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const check = () =>
    void request('plugins.dependencies', undefined)
      .then(setDeps)
      .catch(() => setDeps([]));
  useEffect(() => {
    if (needed) check();
  }, [needed]);
  if (!needed || !deps) return null;
  const dep = deps.find((d) => d.id === needed);
  if (!dep) return null;
  return (
    <section aria-label="Required program" className="plugin-preview">
      <h3>Needs {dep.label}</h3>
      {dep.found ? (
        <p className="muted">
          <CheckCircle2 size={13} /> {dep.label} is installed{dep.version ? ` (version ${dep.version})` : ''}.
        </p>
      ) : (
        <>
          <p className="plugin-warn">
            <TriangleAlert size={13} /> {dep.label} was not found on this computer, so this server cannot start yet.
          </p>
          <div className="settings-actions">
            {dep.winget && (dep.id === 'node' || dep.id === 'uv') ? (
              <Button
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void request('plugins.installDependency', { id: dep.id as 'node' | 'uv' })
                    .then((r) => setNote(r.status === 'started' ? 'Installing in a terminal tab. When it finishes, choose Check again.' : r.status === 'present' ? '' : 'Not installed.'))
                    .catch((e) => setNote((e as Error).message))
                    .finally(() => setBusy(false));
                }}
              >
                Install {dep.label}…
              </Button>
            ) : null}
            <a className="button button-secondary" href={dep.url} target="_blank" rel="noreferrer">
              Official download page
            </a>
            <Button variant="ghost" onClick={check}>
              Check again
            </Button>
          </div>
          {note && <p className="muted" role="status">{note}</p>}
        </>
      )}
    </section>
  );
}

export function SetupDialog({ entry, draft: initial, support, close, done }: { entry: CatalogEntry | null; draft: PluginDraft; support: RuntimeSupport[]; close: () => void; done: (p: PluginRecord) => void }) {
  const { workspace } = useAgent();
  const [draft, setDraft] = useState<PluginDraft>({ ...initial, runtimes: initial.runtimes || { 'claude-code': true, codex: true } });
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<{ problems: string[]; launch: string; warnings: string[] } | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  // One that Milo has not reviewed is looked up first.
  const [looked, setLooked] = useState<PluginFindings | 'looking' | null>(entry?.trust === 'community' ? 'looking' : null);
  useEffect(() => {
    let live = true;
    if (entry?.trust === 'community') void request('plugins.check', { id: entry.id }).then((f) => live && setLooked(f)).catch((e) => live && setLooked({ bad: [], unsure: [(e as Error).message], good: [] }));
    return () => void (live = false);
  }, [entry?.id]);
  useEffect(() => {
    let live = true;
    void request('plugins.preview', { draft }).then((p) => live && setPreview(p)).catch((e) => live && setError((e as Error).message));
    return () => void (live = false);
  }, [JSON.stringify(draft)]);
  const settings = [...(draft.env || []).map((s) => ({ ...s, key: `env:${s.name}` })), ...(draft.headers || []).map((s) => ({ ...s, key: `header:${s.name}` }))];
  const described = [...(entry?.install.env || []), ...(entry?.install.headers || [])];
  const missingRequired = settings.filter((s) => s.secret && described.find((d) => d.name === s.name)?.required && !secrets[s.key]);
  const confirm = async () => {
    setBusy('Adding…');
    setError('');
    try {
      const p = await request('plugins.install', { draft, secrets });
      setBusy('Connecting and listing tools…');
      done(await request('plugins.test', { id: p.id }));
    } catch (e) {
      setError((e as Error).message);
      setBusy('');
    }
  };
  return (
    <Dialog title={`Add ${draft.name}`} close={close} wide>
      <div className="plugin-setup">
        {entry && (
          <p className="muted">
            {entry.description} <Badge tone={entry.trust === 'official' ? 'official' : 'neutral'}>{trustLabel[entry.trust]}</Badge> {entry.publisher}
          </p>
        )}
        <section aria-label="What Milo will run" className="plugin-preview">
          <h3>What this adds</h3>
          <code className="plugin-launch">{preview?.launch || '…'}</code>
          {draft.transport === 'stdio' && (
            <label className="plugin-field">
              Arguments (one per line)
              <textarea aria-label="Arguments" rows={Math.min(6, (draft.args || []).length + 1)} value={(draft.args || []).join('\n')} onChange={(e) => setDraft({ ...draft, args: e.target.value.split('\n').filter((a) => a.length) })} />
            </label>
          )}
          {preview?.warnings.map((w) => (
            <p key={w} className="plugin-warn">
              <TriangleAlert size={13} /> {w}
            </p>
          ))}
          {preview?.problems.map((w) => (
            <p key={w} className="inline-error" role="alert">
              {w}
            </p>
          ))}
        </section>
        {looked && (
          <section aria-label="What Milo checked" className="plugin-preview" aria-busy={looked === 'looking'}>
            <h3>What Milo checked</h3>
            {looked === 'looking' ? (
              <p className="muted" role="status">Looking at its maker, its address and its package…</p>
            ) : (
              <>
                {looked.bad.map((w) => <p key={w} className="inline-error" role="alert">{w}</p>)}
                {looked.unsure.map((w) => <p key={w} className="plugin-warn"><TriangleAlert size={13} /> {w}</p>)}
                {looked.good.map((w) => <p key={w} className="muted"><ShieldCheck size={13} /> {w}</p>)}
                {looked.bad.length > 0 && <p className="muted">Milo does not add it.</p>}
              </>
            )}
          </section>
        )}
        {draft.transport === 'stdio' && <DependencyCheck command={draft.command} />}
        {settings.length > 0 && (
          <section aria-label="Keys and settings" className="plugin-preview">
            <h3>{entry ? authLabel[entry.auth] : 'Settings'}</h3>
            {entry?.authNote && <p className="muted">{entry.authNote}</p>}
            {entry?.keyUrl && (
              <p className="muted">
                Get it here:{' '}
                <a href={entry.keyUrl} target="_blank" rel="noreferrer">
                  {(() => {
                    try {
                      return new URL(entry.keyUrl).host;
                    } catch {
                      return entry.keyUrl;
                    }
                  })()}
                </a>{' '}
                (opens in your browser). Give it only the access agents need.
              </p>
            )}
            {settings.map((s) => {
              const d = described.find((x) => x.name === s.name);
              return (
                <label key={s.key} className="plugin-field">
                  {s.name} {d?.required ? '' : <span className="muted">(optional)</span>}
                  <input type={s.secret ? 'password' : 'text'} aria-label={`${s.name} value`} autoComplete="off" value={secrets[s.key] || ''} placeholder={d?.description || ''} onChange={(e) => setSecrets({ ...secrets, [s.key]: e.target.value })} />
                </label>
              );
            })}
            <p className="muted">Kept with Windows encryption for your user. Sent only to this server, never shown again, never logged.</p>
          </section>
        )}
        {entry?.auth === 'oauth' && (
          <p className="plugin-warn">
            <TriangleAlert size={13} /> This service signs in through OAuth. Milo will ask the service for a sign-in when you test the connection; if the service does not allow Milo, the plugin stays “Authentication required”.
          </p>
        )}
        <section aria-label="Agents" className="plugin-preview">
          <h3>Agents that may use it</h3>
          <div className="plugin-runtimes">
            {support.map((r) => (
              <label key={r.runtime} className="check-row" title={r.status === 'unsupported' ? r.applies : r.mechanism}>
                <input type="checkbox" aria-label={`Allow ${pluginRuntimeLabel[r.runtime]}`} disabled={r.status === 'unsupported' || !reaches(r.transports, draft.transport)} checked={Boolean(draft.runtimes?.[r.runtime]) && r.status !== 'unsupported'} onChange={(e) => setDraft({ ...draft, runtimes: { ...draft.runtimes, [r.runtime]: e.target.checked } })} />
                <span>
                  {pluginRuntimeLabel[r.runtime]}
                  {r.status === 'experimental' ? <small className="muted"> · experimental</small> : null}
                  {r.status === 'unsupported' ? <small className="muted"> · not in this release</small> : null}
                  {r.status !== 'unsupported' && !reaches(r.transports, draft.transport) ? <small className="muted"> · local servers only</small> : null}
                </span>
              </label>
            ))}
          </div>
          <label className="plugin-field">
            Where
            <select aria-label="Plugin scope" value={draft.scope?.kind || 'global'} onChange={(e) => setDraft({ ...draft, scope: e.target.value === 'project' && workspace ? { kind: 'project', workspaceId: workspace.id, name: workspace.name } : { kind: 'global' } })}>
              <option value="global">Every project</option>
              {workspace && <option value="project">Only {workspace.name}</option>}
            </select>
          </label>
          {draft.capabilities?.length ? (
            <p className="muted">
              Can: {draft.capabilities.map((c) => capabilityLabel[c]).join(', ')}.{draft.capabilities.some((c) => WRITE_CAPABILITIES.has(c)) ? ' Agents ask you before each tool that changes something; Side Chat never gets these.' : ''}
            </p>
          ) : null}
        </section>
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <Button type="button" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" disabled={Boolean(busy) || looked === 'looking' || Boolean(looked?.bad.length) || !preview || preview.problems.length > 0 || missingRequired.length > 0} onClick={() => void confirm()}>
            {busy || 'Add and test'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Installed

/** A quick project has no plan to approve, so what its agents may use is decided here. */
function QuickWeb() {
  const { notify } = useMilo();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => void request('plugins.quickWeb', {}).then(setOn).catch(() => {}), []);
  if (on === null) return null;
  return (
    <label className="check-row plugin-quick-web">
      <input type="checkbox" checked={on} onChange={(e) => void request('plugins.quickWeb', { on: e.target.checked }).then(setOn).catch((x) => notify((x as Error).message, true))} />
      <span>
        Web search and plugins that only read, in quick projects of Milo mode <small className="muted">· discussed projects ask you with the plan</small>
      </span>
    </label>
  );
}

function Installed({ plugins, support, reload, focus, care }: { plugins: PluginRecord[] | null; support: RuntimeSupport[]; reload: () => Promise<void>; focus?: string; care: PluginCare | null }) {
  if (!plugins) return <p className="muted">Loading…</p>;
  if (!plugins.length) return <p className="muted plugins-empty">No plugins yet. Add one from Discover, or any MCP server under Custom.</p>;
  return (
    <ul className="plugin-cards" aria-label="Installed plugins">
      {plugins.map((p) => (
        <PluginCard key={p.id} p={p} support={support} reload={reload} care={care} open={focus === p.id || (p.transport !== 'milo' && plugins.filter((x) => x.transport !== 'milo').length === 1)} />
      ))}
    </ul>
  );
}

function PluginCard({ p, support, reload, open, care }: { p: PluginRecord; support: RuntimeSupport[]; reload: () => Promise<void>; open: boolean; care: PluginCare | null }) {
  const helped = care?.helped[p.id];
  const idle = p.enabled ? care?.unused.find((u) => u.id === p.id) : null;
  const { notify, attempt } = useMilo();
  const [busy, setBusy] = useState('');
  const [expanded, setExpanded] = useState(open);
  const [secret, setSecret] = useState<Record<string, string>>({});
  const [tool, setTool] = useState('');
  const [args, setArgs] = useState('{}');
  const [result, setResult] = useState<{ content: unknown[]; isError: boolean; structured: unknown; durationMs: number } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  // Tool lists change from the latest local value, not the last render, so quick successive
  // ticks never lose one; the stored value is adopted only when no save of ours is pending.
  const lists = useRef({ readOnlyTools: p.readOnlyTools, disabledTools: p.disabledTools });
  const pendingLists = useRef(0);
  const [, rerender] = useState(0);
  useEffect(() => {
    if (!pendingLists.current) lists.current = { readOnlyTools: p.readOnlyTools, disabledTools: p.disabledTools };
  }, [JSON.stringify([p.readOnlyTools, p.disabledTools])]);
  const toggle = (key: 'readOnlyTools' | 'disabledTools', name: string, on: boolean) => {
    const current = lists.current[key];
    lists.current = { ...lists.current, [key]: on ? [...current.filter((x) => x !== name), name] : current.filter((x) => x !== name) };
    rerender((n) => n + 1);
    pendingLists.current++;
    void attempt(async () => {
      try {
        await request('plugins.update', { id: p.id, change: { [key]: lists.current[key] } });
      } finally {
        pendingLists.current--;
      }
      if (!pendingLists.current) await reload();
    });
  };
  // Switches show your choice at once; the saved value is adopted when none of ours is pending.
  const [over, setOver] = useState<{ enabled?: boolean; sideChat?: boolean; runtimes?: Partial<Record<PluginRuntime, boolean>> }>({});
  const pendingOver = useRef(0);
  useEffect(() => {
    if (!pendingOver.current) setOver({});
  }, [p.updatedAt]);
  const view = { enabled: over.enabled ?? p.enabled, sideChat: over.sideChat ?? p.sideChat, runtimes: { ...p.runtimes, ...(over.runtimes || {}) } };
  const change = (c: Parameters<typeof request<'plugins.update'>>[1]['change'], s?: Record<string, string>) => {
    if (c.enabled !== undefined || c.sideChat !== undefined || c.runtimes)
      setOver((o) => ({ ...o, ...(c.enabled !== undefined ? { enabled: c.enabled } : {}), ...(c.sideChat !== undefined ? { sideChat: c.sideChat } : {}), runtimes: { ...(o.runtimes || {}), ...(c.runtimes || {}) } }));
    pendingOver.current++;
    return attempt(async () => {
      try {
        await request('plugins.update', { id: p.id, change: c, ...(s ? { secrets: s } : {}) });
      } finally {
        pendingOver.current--;
      }
      if (!pendingOver.current) await reload();
    });
  };
  const test = async () => {
    setBusy('Testing…');
    try {
      const r = await request('plugins.test', { id: p.id });
      notify(r.health.state === 'ready' ? `${p.name}: connected, ${r.discovery?.tools.length || 0} tools.` : `${p.name}: ${stateLabel[r.health.state]}. ${r.health.error}`, r.health.state !== 'ready');
      await reload();
    } finally {
      setBusy('');
    }
  };
  const run = async () => {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(args || '{}');
    } catch {
      return notify('Arguments must be JSON, for example {"text": "hello"}.', true);
    }
    const readOnly = p.readOnlyTools.includes(tool);
    if (!readOnly && !(await sure(`Run ${tool} once anyway?`, 'Run it once', 'It is not confirmed that it only reads.'))) return;
    setBusy('Running…');
    setResult(null);
    try {
      setResult(await request('plugins.call', { id: p.id, tool, args: parsed, confirmWrite: !readOnly }));
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy('');
    }
  };
  const tools = p.discovery?.tools || [];
  const side = sideChatTools(p);
  const settings = [...p.env.map((s) => ({ ...s, key: `env:${s.name}` })), ...p.headers.map((s) => ({ ...s, key: `header:${s.name}` }))];
  return (
    <li className="plugin-card" aria-label={`${p.name} plugin`}>
      <div className="plugin-card-head">
        <button type="button" className="plugin-card-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <strong>{p.name}</strong>
        </button>
        <Badge tone={stateTone(p.enabled ? p.health.state : 'disabled')}>{stateLabel[p.enabled ? p.health.state : 'disabled']}</Badge>
        <Badge tone={p.trust === 'official' ? 'official' : 'neutral'}>{trustLabel[p.trust]}</Badge>
        <span className="muted plugin-card-meta">
          {p.transport === 'http' ? p.url : p.transport === 'milo' ? 'Part of Milo' : [p.command?.split(/[\\/]/).pop(), ...p.args].join(' ')}
          {p.version ? ` · ${p.version}` : ''} · {p.scope.kind === 'global' ? 'Every project' : `Only ${p.scope.name}`}
        </span>
        <span className="plugin-card-actions">
          <Button onClick={() => void test()} disabled={Boolean(busy)} aria-label={`Test ${p.name}`}>
            <RefreshCw size={13} /> {busy === 'Testing…' ? 'Testing…' : 'Test connection'}
          </Button>
          <label className="check-row">
            <input type="checkbox" aria-label={`${p.name} enabled`} checked={view.enabled} onChange={(e) => void change({ enabled: e.target.checked })} />
            <span>On</span>
          </label>
        </span>
      </div>
      {p.health.error && <p className="plugin-warn">{p.health.error}</p>}
      {helped && <p className="muted plugin-care">{helped.helped ? `It helped in ${helped.helped} of ${helped.times} ${helped.times === 1 ? 'step' : 'steps'} in Milo mode.` : `It was of no use in ${helped.times === 1 ? 'the one step' : `any of ${helped.times} steps`} that had it.`}</p>}
      {idle && (
        <p role="note" className="plugin-care">
          No agent has used it for {idle.days} days, and its tools take a little of your plan in every message.{' '}
          <button type="button" className="media-link" onClick={() => void change({ enabled: false })}>Switch it off</button>
        </p>
      )}
      {p.transport === 'http' && (p.auth === 'oauth' || (p.health.state === 'auth-required' && !p.headers.some((h) => h.secret && h.set))) && (
        <div className="plugin-oauth" role="group" aria-label={`${p.name} sign-in`}>
          <span>
            {p.oauth?.signedIn ? (
              <>
                <CheckCircle2 size={13} /> Signed in{p.oauth.expiresAt ? ` · token valid until ${new Date(p.oauth.expiresAt).toLocaleString()}` : ''}
                {p.oauth.refreshable ? ' · renews automatically' : ''}
              </>
            ) : (
              'Sign in with this service in your browser (OAuth). Milo keeps the token with Windows encryption.'
            )}
          </span>
          <Button
            disabled={Boolean(busy)}
            onClick={() => {
              setBusy('Signing in…');
              void request('plugins.signIn', { id: p.id })
                .then(async (r) => {
                  notify(r.health.state === 'ready' ? `${p.name}: signed in, ${r.discovery?.tools.length || 0} tools.` : `${p.name}: ${stateLabel[r.health.state]}. ${r.health.error}`, r.health.state !== 'ready');
                  await reload();
                })
                .catch((e) => notify((e as Error).message, true))
                .finally(() => setBusy(''));
            }}
          >
            {busy === 'Signing in…' ? 'Waiting for the browser…' : p.oauth?.signedIn ? 'Reconnect' : 'Sign in'}
          </Button>
          {p.oauth?.signedIn && (
            <Button variant="ghost" onClick={() => void request('plugins.signOut', { id: p.id }).then(reload)}>
              Sign out
            </Button>
          )}
        </div>
      )}
      {expanded && (
        <div className="plugin-card-body">
          <div className="plugin-grid">
            <section aria-label={`${p.name} agents`}>
              <h4>Agents</h4>
              {support.map((r) => (
                <label key={r.runtime} className="check-row" title={r.status === 'unsupported' ? r.applies : `${r.mechanism}. ${r.applies}.`}>
                  <input type="checkbox" aria-label={`${p.name} for ${pluginRuntimeLabel[r.runtime]}`} disabled={r.status === 'unsupported' || !reaches(r.transports, p.transport)} checked={Boolean(view.runtimes[r.runtime]) && r.status !== 'unsupported'} onChange={(e) => void change({ runtimes: { [r.runtime]: e.target.checked } })} />
                  <span>
                    {pluginRuntimeLabel[r.runtime]}
                    {r.status === 'experimental' ? <small className="muted"> · experimental</small> : null}
                    {r.status === 'unsupported' ? <small className="muted"> · not in this release</small> : null}
                  </span>
                </label>
              ))}
              <label className="check-row" title="Side Chat is read-only: only tools you confirm below, never a plugin that can change things">
                <input type="checkbox" aria-label={`${p.name} in Side Chat`} checked={view.sideChat} onChange={(e) => void change({ sideChat: e.target.checked })} />
                <span>
                  Side Chat <small className="muted">· {side.length ? `${side.length} read-only tool${side.length === 1 ? '' : 's'}` : 'no read-only tools confirmed'}</small>
                </span>
              </label>
              {pluginGroup(p) !== 'work' && (
                <label className="check-row" title="In a discussed project you approve plugins with the plan. A quick project has no plan to approve, so it uses only what you allow here, as it is now.">
                  <input type="checkbox" aria-label={`${p.name} in quick projects`} disabled={Boolean(busy)} checked={Boolean(p.quick) || (p.quick === undefined && readsOnly(p))} onChange={(e) => { const on = e.target.checked; setBusy('Checking…'); void attempt(async () => { await request('plugins.quick', { id: p.id, on }); await reload(); }).finally(() => setBusy('')); }} />
                  <span>
                    Quick projects in Milo mode <small className="muted">· {p.quick ? `${p.quick.tools.length} tools, as of ${new Date(p.quick.at).toLocaleDateString()}` : p.quick === undefined && readsOnly(p) ? 'it only reads, so it follows the switch for web search' : 'not allowed'}</small>
                  </span>
                </label>
              )}
            </section>
            <section aria-label={`${p.name} access`}>
              <h4>Access</h4>
              <p className="muted">{p.capabilities.length ? p.capabilities.map((c) => capabilityLabel[c]).join(', ') : 'Nothing declared.'}</p>
              {settings.map((s) => (
                <div key={s.key} className="plugin-secret">
                  <span>
                    {s.name} {s.secret ? <small className="muted">{s.set ? '· set' : '· not set'}</small> : <small className="muted">· {s.value}</small>}
                  </span>
                  {s.secret && (
                    <>
                      <input type="password" autoComplete="off" aria-label={`New ${s.name} for ${p.name}`} placeholder={s.set ? 'Replace…' : 'Add…'} value={secret[s.key] || ''} onChange={(e) => setSecret({ ...secret, [s.key]: e.target.value })} />
                      <Button disabled={!secret[s.key]} onClick={() => void change({}, { [s.key]: secret[s.key] }).then(() => setSecret({ ...secret, [s.key]: '' }))}>
                        Save
                      </Button>
                      {s.set && <Button variant="ghost" onClick={() => void change({}, { [s.key]: '' })}>Clear</Button>}
                    </>
                  )}
                </div>
              ))}
            </section>
          </div>
          <section aria-label={`${p.name} tools`}>
            <h4>
              Tools {tools.length ? <span className="hub-count">{tools.length}</span> : null}
              {p.discovery && (
                <small className="muted">
                  {' '}
                  · {p.discovery.serverName} {p.discovery.serverVersion} · protocol {p.discovery.protocolVersion} · {p.discovery.latencyMs} ms
                </small>
              )}
            </h4>
            {!tools.length ? (
              <p className="muted">{p.discovery ? 'This server offers no tools.' : 'Test the connection to list its tools.'}</p>
            ) : (
              <table className="plugin-tools">
                <thead>
                  <tr>
                    <th>Tool</th>
                    <th title="You confirm a tool only reads; Chat mode and Side Chat may use only these">Read-only</th>
                    <th>Off</th>
                  </tr>
                </thead>
                <tbody>
                  {tools.map((t) => (
                    <tr key={t.name}>
                      <td>
                        <span className="plugin-tool-name">
                          <code>{t.name}</code>
                          {t.annotations.readOnlyHint ? <Badge>says read-only</Badge> : null}
                          {t.annotations.destructiveHint ? <Badge tone="warn">says destructive</Badge> : null}
                        </span>
                        <small className="muted">{t.description.slice(0, 160)}</small>
                      </td>
                      <td>
                        <input type="checkbox" aria-label={`${t.name} is read-only`} disabled={t.annotations.destructiveHint === true} checked={lists.current.readOnlyTools.includes(t.name)} onChange={(e) => toggle('readOnlyTools', t.name, e.target.checked)} />
                      </td>
                      <td>
                        <input type="checkbox" aria-label={`Turn off ${t.name}`} checked={lists.current.disabledTools.includes(t.name)} onChange={(e) => toggle('disabledTools', t.name, e.target.checked)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {p.discovery && (p.discovery.resources.length > 0 || p.discovery.prompts.length > 0) && (
              <p className="muted">
                Also offers {p.discovery.resources.length} resource{p.discovery.resources.length === 1 ? '' : 's'} and {p.discovery.prompts.length} prompt{p.discovery.prompts.length === 1 ? '' : 's'}.
              </p>
            )}
            <p className="muted">Tool annotations are the server’s own claims; Milo treats them as hints. Descriptions are shown as data and never followed as instructions.</p>
          </section>
          {tools.length > 0 && (
            <section aria-label={`Try ${p.name}`} className="plugin-try">
              <h4>Try a tool</h4>
              <div className="plugin-try-row">
                <select aria-label={`Tool to try in ${p.name}`} value={tool} onChange={(e) => setTool(e.target.value)}>
                  <option value="">Choose a tool…</option>
                  {tools.filter((t) => !p.disabledTools.includes(t.name)).map((t) => (
                    <option key={t.name} value={t.name}>
                      {t.name}
                      {p.readOnlyTools.includes(t.name) ? ' (read-only)' : ''}
                    </option>
                  ))}
                </select>
                <input aria-label="Tool arguments (JSON)" value={args} onChange={(e) => setArgs(e.target.value)} placeholder='{"text": "hello"}' />
                {busy === 'Running…' ? (
                  <Button onClick={() => void request('plugins.cancel', { id: p.id })}>
                    <Square size={13} /> Cancel
                  </Button>
                ) : (
                  <Button disabled={!tool || Boolean(busy)} onClick={() => void run()}>
                    <Play size={13} /> Run
                  </Button>
                )}
              </div>
              {result && <ToolResult result={result} />}
            </section>
          )}
          <div className="settings-actions">
            {p.homepage && (
              <a className="plugin-link" href={p.homepage} target="_blank" rel="noreferrer">
                Documentation <ExternalLink size={12} />
              </a>
            )}
            <Button variant="danger" onClick={() => setConfirmRemove(true)} aria-label={`Remove ${p.name}`}>
              <Trash2 size={13} /> Remove
            </Button>
          </div>
        </div>
      )}
      {confirmRemove && (
        <Dialog title={`Remove ${p.name}?`} close={() => setConfirmRemove(false)}>
          <p>Its saved keys are deleted and agents stop receiving it at their next turn. Nothing in the service itself is changed.</p>
          <div className="dialog-actions">
            <Button onClick={() => setConfirmRemove(false)}>Keep it</Button>
            <Button
              variant="danger"
              onClick={() =>
                void attempt(async () => {
                  await request('plugins.remove', { id: p.id });
                  setConfirmRemove(false);
                  await reload();
                })
              }
            >
              Remove
            </Button>
          </div>
        </Dialog>
      )}
    </li>
  );
}

/** A tool result: text, images, structured content; untrusted data, never run. */
export function ToolResult({ result }: { result: { content: unknown[]; isError: boolean; structured: unknown; durationMs: number } }) {
  return (
    <div className={`plugin-result${result.isError ? ' is-error' : ''}`} aria-label="Tool result">
      <small className="muted">
        {result.isError ? 'The tool reported an error' : 'Result'} · {result.durationMs} ms
      </small>
      {(result.content as { type: string; text?: string; data?: string; mimeType?: string }[]).map((c, i) =>
        c.type === 'text' ? (
          <pre key={i}>{c.text}</pre>
        ) : c.type === 'image' && /^image\/(png|jpeg|gif|webp)$/.test(c.mimeType || '') ? (
          <img key={i} src={`data:${c.mimeType};base64,${c.data}`} alt="Tool image result" />
        ) : (
          <pre key={i}>{JSON.stringify(c, null, 2).slice(0, 4000)}</pre>
        ),
      )}
      {result.structured != null && <pre aria-label="Structured result">{JSON.stringify(result.structured, null, 2).slice(0, 8000)}</pre>}
    </div>
  );
}

// ---------------------------------------------------------------- Updates

function Updates({ plugins, care, setCare, reload }: { plugins: PluginRecord[] | null; care: PluginCare | null; setCare: (care: PluginCare) => void; reload: () => Promise<void> }) {
  const { attempt, notify } = useMilo();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const rows = (plugins || []).filter((p) => p.catalogId);
  const look = async () => {
    setBusy('look');
    setError('');
    await request('plugins.look', { now: true }).then(setCare).catch((e: Error) => setError(e.message));
    setBusy('');
  };
  const renew = async (p: PluginRecord, to: string) => {
    setBusy(p.id);
    setError('');
    await request('plugins.renew', { id: p.id, to })
      .then(({ care: next, changed }) => (setCare(next), notify(`${p.name} now uses ${to}.${changed.length ? ` ${changed.slice(0, 4).join(' ')}${changed.length > 4 ? ` And ${changed.length - 4} more.` : ''}` : ' Its tools are the same.'}`)))
      .catch((e: Error) => setError(e.message));
    await reload();
    setBusy('');
  };
  const local = rows.some((p) => p.transport === 'stdio');
  return (
    <section aria-label="Plugin updates" className="plugins-section">
      <p className="muted plugins-note">A plugin on this computer stays at the version you have. Once a day, when this page is open, Milo asks npm and PyPI for newer ones and looks at each: what it runs while installing, whether it still comes from the same project, and that it is at least a week old. Nothing changes without your yes, and agents keep the permissions you chose.</p>
      {local && (
        <div className="plugins-toolbar">
          <p role="status" className="muted">{busy === 'look' ? 'Looking for newer versions…' : care?.looked ? `Looked on ${new Date(care.looked.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}.${care.looked.problem ? ` Not everything could be looked up: ${care.looked.problem}.` : ''}` : 'Not looked yet.'}</p>
          <Button disabled={Boolean(busy)} onClick={() => void look()}><RefreshCw size={13} /> Look now</Button>
        </div>
      )}
      {error && <p role="alert" className="inline-error">{error}</p>}
      {!rows.length ? (
        <p className="muted">No catalog plugins installed.</p>
      ) : (
        <ul className="plugin-list">
          {rows.map((p) => {
            const entry = PLUGIN_CATALOG.find((e) => e.id === p.catalogId);
            const verified = pinnedVersion(entry);
            const news = care?.news.find((n) => n.id === p.id);
            const mine = pinnedVersion({ install: { args: p.args } } as CatalogEntry);
            // Milo's own list may know a newer one than the user has, never an older one.
            const listed = p.transport === 'stdio' && verified && mine && verified !== mine && !news && isNewer(verified, mine);
            return (
              <li key={p.id} className="plugin-row" aria-label={`${p.name} version`}>
                <div className="plugin-row-main">
                  <strong>{p.name}</strong>
                  <small className="muted">
                    {p.transport === 'http' ? 'Remote: updated by its publisher' : p.transport === 'milo' ? 'Updated with Milo' : `You have ${mine || p.version || 'no fixed version'}${verified ? ` · Milo reviewed ${verified}` : ''}`}
                  </small>
                  {news && news.state !== 'waiting' && <small>{news.state === 'young' ? `Version ${news.to} is out. Milo waits with it: ${news.why}.` : `Version ${news.to} is out, and Milo does not take it: ${news.why}.`}</small>}
                  {news?.state === 'waiting' && <small>Version {news.to} passed Milo’s checks. They do not read the program itself.</small>}
                </div>
                <div className="plugin-row-actions">
                  {news?.state === 'waiting' ? (
                    <Button disabled={Boolean(busy)} onClick={() => void renew(p, news.to)}>{busy === p.id ? 'Trying it…' : `Use ${news.to}`}</Button>
                  ) : listed ? (
                    <Button
                      disabled={Boolean(busy)}
                      onClick={() =>
                        void attempt(async () => {
                          await request('plugins.update', { id: p.id, change: { args: entry!.install.args } });
                          await reload();
                          notify(`${p.name} now uses ${verified}. Test it before use.`);
                        })
                      }
                    >
                      Use {verified}
                    </Button>
                  ) : news ? null : (
                    <Badge tone="good">
                      <CheckCircle2 size={12} /> Current
                    </Badge>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Custom

function parseImport(text: string): PluginDraft[] {
  const json = JSON.parse(text);
  const servers: Record<string, any> = json.mcpServers || json.servers || (json.command || json.url ? { [json.name || 'Imported server']: json } : json);
  return Object.entries(servers).map(([name, s]) => ({
    name: name.slice(0, 60),
    transport: s.url || s.serverUrl ? 'http' : 'stdio',
    command: s.command || null,
    args: Array.isArray(s.args) ? s.args.map(String) : [],
    url: s.url || s.serverUrl || null,
    // Values are not taken from pasted text into plain settings: every listed variable becomes a secret to fill in.
    env: Object.keys(s.env || {}).map((n) => ({ name: n, secret: true })),
    headers: Object.keys(s.headers || {}).map((n) => ({ name: n, secret: true })),
  }));
}

function Custom({ open }: { open: (d: PluginDraft) => void }) {
  const [draft, setDraft] = useState<PluginDraft>({ name: '', transport: 'stdio', command: '', args: [], url: '', env: [], headers: [] });
  const [json, setJson] = useState('');
  const [error, setError] = useState('');
  const settingRows = (key: 'env' | 'headers') => (
    <div className="plugin-settings">
      {(draft[key] || []).map((s, i) => (
        <div key={i} className="plugin-setting-row">
          <input aria-label={`${key === 'env' ? 'Variable' : 'Header'} name ${i + 1}`} value={s.name} onChange={(e) => setDraft({ ...draft, [key]: (draft[key] || []).map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} placeholder={key === 'env' ? 'API_KEY' : 'Authorization'} />
          <label className="check-row">
            <input type="checkbox" checked={s.secret} onChange={(e) => setDraft({ ...draft, [key]: (draft[key] || []).map((x, j) => (j === i ? { ...x, secret: e.target.checked } : x)) })} />
            <span>Secret</span>
          </label>
          {!s.secret && <input aria-label={`Value ${i + 1}`} value={s.value || ''} onChange={(e) => setDraft({ ...draft, [key]: (draft[key] || []).map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} />}
          <Button variant="ghost" onClick={() => setDraft({ ...draft, [key]: (draft[key] || []).filter((_, j) => j !== i) })}>
            Remove
          </Button>
        </div>
      ))}
      <Button variant="ghost" onClick={() => setDraft({ ...draft, [key]: [...(draft[key] || []), { name: '', secret: true }] })}>
        Add {key === 'env' ? 'variable' : 'header'}
      </Button>
    </div>
  );
  return (
    <section aria-label="Custom server" className="plugins-section plugin-custom">
      <p className="muted plugins-note">Any MCP server: a local program Milo starts (stdio) or a remote address (Streamable HTTP). Milo shows exactly what will run before anything does, and never runs installation commands for you.</p>
      <div className="plugin-form">
        <label className="plugin-field">
          Name
          <input aria-label="Server name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="My server" />
        </label>
        <label className="plugin-field">
          Type
          <select aria-label="Server type" value={draft.transport} onChange={(e) => setDraft({ ...draft, transport: e.target.value as 'stdio' | 'http' })}>
            <option value="stdio">Local program (stdio)</option>
            <option value="http">Remote address (Streamable HTTP)</option>
          </select>
        </label>
        {draft.transport === 'stdio' ? (
          <>
            <label className="plugin-field">
              Program
              <input aria-label="Program" value={draft.command || ''} onChange={(e) => setDraft({ ...draft, command: e.target.value })} placeholder="npx, node, uvx, or a full path" />
            </label>
            <label className="plugin-field">
              Arguments (one per line)
              <textarea aria-label="Custom arguments" rows={3} value={(draft.args || []).join('\n')} onChange={(e) => setDraft({ ...draft, args: e.target.value.split('\n').filter(Boolean) })} />
            </label>
            <label className="plugin-field">
              Working folder <span className="muted">(relative to the open folder; empty = the open folder)</span>
              <input aria-label="Working folder" value={draft.cwd || ''} onChange={(e) => setDraft({ ...draft, cwd: e.target.value || null })} />
            </label>
            <h4>Environment variables</h4>
            {settingRows('env')}
          </>
        ) : (
          <>
            <label className="plugin-field">
              Address
              <input aria-label="Server address" value={draft.url || ''} onChange={(e) => setDraft({ ...draft, url: e.target.value })} placeholder="https://example.com/mcp" />
            </label>
            <h4>Headers</h4>
            {settingRows('headers')}
          </>
        )}
        <div className="settings-actions">
          <Button variant="primary" disabled={!draft.name.trim()} onClick={() => open({ ...draft, name: draft.name.trim() })}>
            Review and add
          </Button>
        </div>
      </div>
      <details className="plugin-import">
        <summary>
          <FileJson size={14} /> Import JSON configuration
        </summary>
        <p className="muted">Paste an mcpServers block (Claude Code, Cursor or Antigravity format). Variable and header names are taken; their values are not, you add them as secrets.</p>
        <textarea aria-label="Configuration JSON" rows={6} value={json} onChange={(e) => setJson(e.target.value)} placeholder='{"mcpServers": {"docs": {"url": "https://example.com/mcp"}}}' />
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
        <div className="settings-actions">
          <Button
            disabled={!json.trim()}
            onClick={() => {
              try {
                const drafts = parseImport(json);
                if (!drafts.length) throw new Error('No servers found.');
                setError('');
                setDraft({ ...drafts[0] });
                if (drafts.length > 1) setError(`${drafts.length} servers found; the first is in the form. Add the others one at a time.`);
              } catch (e) {
                setError(`Not a usable configuration: ${(e as Error).message}`);
              }
            }}
          >
            Read configuration
          </Button>
        </div>
      </details>
    </section>
  );
}

// ---------------------------------------------------------------- Runtimes and import

function Runtimes({ support, reload }: { support: RuntimeSupport[]; reload: () => Promise<void> }) {
  const { attempt, notify } = useMilo();
  const [external, setExternal] = useState<ExternalServer[] | null>(null);
  const loadExternal = () => void request('plugins.external', undefined).then(setExternal).catch((e) => notify((e as Error).message, true));
  useEffect(loadExternal, []);
  return (
    <section aria-label="Runtime integration" className="plugins-section">
      <table className="plugin-matrix" aria-label="Runtime integration matrix">
        <thead>
          <tr>
            <th>Agent</th>
            <th>How Milo hands plugins over</th>
            <th>Transports</th>
            <th>Takes effect</th>
            <th>Permissions</th>
          </tr>
        </thead>
        <tbody>
          {support.map((r) => (
            <tr key={r.runtime}>
              <td>
                <strong>{pluginRuntimeLabel[r.runtime]}</strong>
                <br />
                <Badge tone={r.status === 'supported' ? 'good' : r.status === 'experimental' ? 'warn' : 'neutral'}>{r.status === 'supported' ? 'Supported' : r.status === 'experimental' ? 'Experimental' : 'Not in this release'}</Badge>
              </td>
              <td>
                {r.mechanism}
                <small className="muted">Its own config: {r.nativeConfig}</small>
              </td>
              <td>{r.transports.join(', ')}</td>
              <td>
                {r.applies}
                <small className="muted">Scope: {r.scope === 'conversation' ? 'per conversation' : 'per folder'}</small>
              </td>
              <td>
                {r.permissions}
                <small className="muted">{r.extensions}</small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Servers you configured in each agent yourself</h3>
      <p className="muted">Read from each agent’s documented config files and never changed. Milo starts its agents without them; import one to use it through Milo. Only names, programs and addresses are imported; values stay in the original files.</p>
      {!external ? (
        <p className="muted">Reading…</p>
      ) : !external.length ? (
        <p className="muted">None found.</p>
      ) : (
        <ul className="plugin-list" aria-label="External servers">
          {external.map((s) => (
            <li key={`${s.runtime}-${s.file}-${s.name}`} className="plugin-row" aria-label={`${s.name} in ${pluginRuntimeLabel[s.runtime]}`}>
              <div className="plugin-row-main">
                <div className="plugin-row-title">
                  <strong>{s.name}</strong>
                  <Badge>{pluginRuntimeLabel[s.runtime]}</Badge>
                  <Badge>{s.scope === 'global' ? 'Your user' : 'This project'}</Badge>
                  {s.disabled && <Badge tone="warn">Off there</Badge>}
                </div>
                <small className="muted">
                  {s.transport === 'http' ? s.url : [s.command, ...s.args].join(' ')}
                  {s.envNames.length ? ` · variables: ${s.envNames.join(', ')}` : ''}
                  {s.headerNames.length ? ` · headers: ${s.headerNames.join(', ')}` : ''}
                </small>
                <small className="muted">{s.file}</small>
              </div>
              <div className="plugin-row-actions">
                {s.alreadyInMilo ? (
                  <Badge tone="good">In Milo</Badge>
                ) : (
                  <Button
                    aria-label={`Import ${s.name} from ${pluginRuntimeLabel[s.runtime]}`}
                    onClick={() =>
                      void attempt(async () => {
                        const p = await request('plugins.import', { runtime: s.runtime, file: s.file, name: s.name });
                        notify(`${p.name} imported. Add its values and choose its agents under Installed.`);
                        await reload();
                        loadExternal();
                      })
                    }
                  >
                    Import
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Diagnostics

function Diagnostics({ plugins, reload }: { plugins: PluginRecord[] | null; reload: () => Promise<void> }) {
  const [logs, setLogs] = useState<PluginLogLine[]>([]);
  const [calls, setCalls] = useState<PluginToolCall[]>([]);
  const refresh = () => {
    void request('plugins.logs', {}).then(setLogs);
    void request('plugins.calls', undefined).then(setCalls);
  };
  useEffect(() => {
    refresh();
    void reload();
  }, []);
  const troubled = (plugins || []).filter((p) => p.enabled && !['ready', 'installed'].includes(p.health.state));
  const names = useMemo(() => new Map((plugins || []).map((p) => [p.id, p.name])), [plugins]);
  return (
    <section aria-label="Plugin diagnostics" className="plugins-section">
      <h3>Needs attention</h3>
      {troubled.length ? (
        <ul className="plugin-list">
          {troubled.map((p) => (
            <li key={p.id} className="plugin-row" aria-label={`${p.name} problem`}>
              <div className="plugin-row-main">
                <div className="plugin-row-title">
                  <strong>{p.name}</strong>
                  <Badge tone={stateTone(p.health.state)}>{stateLabel[p.health.state]}</Badge>
                </div>
                <small>{p.health.error || 'No details.'}</small>
                <small className="muted">
                  {p.health.state === 'auth-required' ? 'Add or replace its key under Installed, then test again.' : p.health.state === 'dependency-missing' ? 'Install the program it needs (shown under Installed), then test again.' : 'Milo tried at most twice and will not keep retrying. Test again when the server is reachable.'}
                </small>
              </div>
              <div className="plugin-row-actions">
                <Button onClick={() => void request('plugins.test', { id: p.id }).then(reload).then(refresh)}>Retry</Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Every enabled plugin is ready or not yet tested.</p>
      )}
      <h3>
        Recent tool calls <Button variant="ghost" onClick={refresh}>Refresh</Button>
      </h3>
      {calls.length ? (
        <table className="plugin-calls" aria-label="Tool calls">
          <tbody>
            {calls.slice(0, 40).map((c) => (
              <tr key={c.id}>
                <td>{new Date(c.at).toLocaleTimeString()}</td>
                <td>
                  {names.get(c.pluginId) || c.pluginId} · <code>{c.tool}</code>
                </td>
                <td>{c.runtime === 'milo' ? 'Milo (tried here)' : pluginRuntimeLabel[c.runtime as PluginRuntime]}</td>
                <td>
                  <Badge tone={c.status === 'ok' ? 'good' : c.status === 'running' ? 'neutral' : 'bad'}>{c.status}</Badge> {c.durationMs != null ? `${c.durationMs} ms` : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">No tool calls yet.</p>
      )}
      <h3>Log</h3>
      <pre className="plugin-log" aria-label="Plugin log">
        {logs.length ? logs.map((l) => `${new Date(l.at).toLocaleTimeString()}  ${l.level.toUpperCase().padEnd(5)}  ${names.get(l.pluginId) || l.pluginId}: ${l.text}`).join('\n') : 'Nothing logged in this session. Secrets are removed before anything is logged.'}
      </pre>
      <p className="muted">Runtime coverage for plugins: {PLUGIN_RUNTIMES.map((r) => pluginRuntimeLabel[r]).join(', ')}.</p>
    </section>
  );
}
