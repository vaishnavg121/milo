import { Brain } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FactKind, ProjectIntelState } from '../../../shared/projectIntel';
import { MEMORY_LABEL, memoryLine, type MemoryKind, type MemoryView } from '../../../shared/projectMemory';
import { runtimeLabel } from '../../../shared/runtimes';
import { request } from '../state';
import { requestOpenFile } from '../openFile';
import { Button } from './ui';
import { SettingsGroup, SettingsRow } from './SettingsControls';

const KIND_LABEL: Record<FactKind, string> = {
  language: 'Languages',
  'package-manager': 'Package and build tools',
  framework: 'Frameworks and libraries',
  command: 'Declared commands',
  'test-location': 'Tests',
  entry: 'Entry points',
  config: 'Configuration',
  instructions: 'Instructions and docs',
  ci: 'Continuous integration',
  vcs: 'Version control',
  structure: 'Structure',
  note: 'Your notes',
};
const EVIDENCE: Record<string, string> = { verified: 'verified by a reported check', 'failed-check': 'a check failed', unverified: 'not verified', 'not-applicable': 'nothing to verify' };
/** A workspace file (not "(git)" or "(file listing)"). */
const isFile = (source: string) => !source.startsWith('(');

/**
 * Settings → Workspace → Project intelligence: what Milo discovered about the open folder, each
 * fact with the file it came from, whether it is still current, and a Refresh. Local only.
 */
export function ProjectIntelSettings({ onOpenFile }: { onOpenFile?: () => void }) {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [state, setState] = useState<ProjectIntelState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [memory, setMemory] = useState<MemoryView | null>(null);
  useEffect(() => {
    void request('workspace.state', undefined).then(async (w) => {
      const active = w.recent.find((x) => x.id === w.activeId) || null;
      setWorkspaceId(active?.id || null);
      setName(active?.name || '');
      if (!active) return;
      setState(await request('intel.state', { workspaceId: active.id }).catch(() => null));
      setMemory(await request('memory.state', { workspaceId: active.id }).catch(() => null));
    });
  }, []);
  const run = async (work: () => Promise<ProjectIntelState | void>) => {
    setBusy(true);
    setError('');
    try {
      const next = await work();
      if (next) setState(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remember = (work: Promise<MemoryView>) => void run(async () => setMemory(await work));
  const p = state?.profile;
  const fresh = state?.freshness;
  const excluded = new Set(state?.user.excluded || []);
  const groups = p ? (Object.keys(KIND_LABEL) as FactKind[]).map((k) => [k, p.facts.filter((f) => f.kind === k)] as const).filter(([, f]) => f.length) : [];
  return (
    <SettingsGroup
      icon={<Brain size={20} />}
      title="Project intelligence"
      id="project-intelligence"
      description="Facts Milo reads from the open folder’s file list and manifest files (package.json, pyproject.toml, Makefile…), with where each came from. Built only when you choose Refresh, stored on this computer, never sent anywhere except inside a handoff you review. Credentials, dependencies and build output are never read; instruction files are noted, not copied."
    >
      <SettingsRow title="Use project intelligence" description="Off: Milo builds no profile and handoffs include none.">
        <input
          role="switch"
          type="checkbox"
          aria-label="Use project intelligence"
          checked={state?.enabled ?? true}
          disabled={!state}
          onChange={(e) => {
            const enabled = e.target.checked;
            setState((now) => now && { ...now, enabled });
            void run(async () => {
              await request('intel.configure', { enabled });
              return workspaceId ? request('intel.state', { workspaceId }) : undefined;
            });
          }}
        />
      </SettingsRow>
      {!workspaceId ? (
        <p className="muted">Open a folder to see what Milo knows about it.</p>
      ) : (
        <>
          <div className="settings-actions intel-actions">
            <span className={`intel-freshness is-${fresh?.status || 'missing'}`} role="status" aria-label="Profile freshness">
              {!fresh || fresh.status === 'missing'
                ? `No profile for ${name} yet`
                : fresh.status === 'fresh'
                  ? `Current · made ${new Date(p!.generatedAt).toLocaleString()}${fresh.revisionChanged ? ' · Git moved since (Refresh to re-check)' : ''}`
                  : `Out of date: ${fresh.changed.join(', ')} changed`}
            </span>
            <Button variant="primary" className="push-end" aria-busy={busy} disabled={busy || state?.enabled === false} onClick={() => void run(() => request('intel.refresh', { workspaceId }))}>
              {p ? 'Refresh' : 'Build profile'}
            </Button>
            {p && (
              <Button data-tone="destructive" disabled={busy} onClick={() => void run(() => request('intel.forget', { workspaceId }))}>
                Forget
              </Button>
            )}
          </div>
          {error && <p role="alert" className="inline-error">{error}</p>}
          {p && (
            <div className="intel-facts" aria-label="Project facts">
              <p className="muted">
                {p.facts.length} facts from {p.scan.files.toLocaleString('en-US')} files ({p.scan.method === 'git' ? 'Git’s file list, respecting .gitignore' : 'folder walk'}, {p.scan.durationMs} ms). Excluded facts stay here but are left out of handoffs.
              </p>
              {groups.map(([kind, facts]) => (
                <section key={kind} className="intel-group" aria-label={KIND_LABEL[kind]}>
                  <h3>{KIND_LABEL[kind]}</h3>
                  <ul>
                    {facts.map((f) => (
                      <li key={f.id} className={excluded.has(f.id) ? 'is-excluded' : undefined}>
                        <span className="intel-label">{f.label}</span> <code className="intel-value">{f.value}</code>{' '}
                        {isFile(f.source) ? (
                          <button
                            type="button"
                            className="intel-source link-button"
                            title={f.basis === 'declared' ? 'Declared in this file: open it' : 'Seen in this file: open it'}
                            aria-label={`Open ${f.source}`}
                            onClick={() => {
                              requestOpenFile(f.source);
                              onOpenFile?.();
                            }}
                          >
                            {f.basis === 'declared' ? 'from' : 'seen in'} {f.source}
                          </button>
                        ) : (
                          <small className="intel-source">{f.source === '(git)' ? 'from Git' : 'from the file list'}</small>
                        )}{' '}
                        <button
                          type="button"
                          className="link-button intel-exclude"
                          aria-label={`${excluded.has(f.id) ? 'Include' : 'Exclude'} ${f.label}`}
                          disabled={busy}
                          onClick={() => void run(() => request('intel.exclude', { workspaceId, factId: f.id, excluded: !excluded.has(f.id) }))}
                        >
                          {excluded.has(f.id) ? 'Include' : 'Exclude'}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {p.warnings.map((w) => (
                <p key={w} className="muted">{w}</p>
              ))}
            </div>
          )}
          <section className="intel-group" aria-label="Your notes">
            <h3>Your notes</h3>
            <p className="muted">Things only you know (conventions, what to avoid). Every agent gets them at the start of a conversation in this folder, after a switch, and when you change them. You can also choose Remember for this project under a message you sent.</p>
            <ul>
              {state?.user.notes.map((n) => (
                <li key={n.id}>
                  {n.text}{' '}
                  <button type="button" className="link-button" aria-label={`Remove note: ${n.text.slice(0, 40)}`} disabled={busy} onClick={() => void run(() => request('intel.note', { workspaceId, action: 'remove', id: n.id }))}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <form
              className="connect-key"
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  const next = await request('intel.note', { workspaceId, action: 'add', text: note });
                  setNote('');
                  return next;
                });
              }}
            >
              <input aria-label="New project note" maxLength={500} placeholder="For example: never edit generated/ by hand" value={note} onChange={(e) => setNote(e.target.value)} />
              <Button type="submit" disabled={busy || !note.trim()}>Add note</Button>
            </form>
          </section>
          <section className="intel-group" aria-label="What agents remember">
            <h3>What agents remember</h3>
            <p className="muted">Agents and Milo mode add short lines here when they learn something about this project, and every new conversation in it gets them. Milo keeps them on this computer and never treats them as rules: a lasting rule asks you first.</p>
            <label className="memory-switch">
              <input
                role="switch"
                type="checkbox"
                aria-label="Let agents fill the project memory"
                checked={memory?.enabled ?? true}
                disabled={!memory || busy}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  void run(async () => {
                    await request('memory.configure', { enabled });
                    setMemory(await request('memory.state', { workspaceId }));
                  });
                }}
              />{' '}
              Fill it and give it to agents, in every project
            </label>
            {memory?.entries.length === 0 && <p className="muted">Nothing yet.</p>}
            {(Object.keys(MEMORY_LABEL) as MemoryKind[]).map((k) => [k, memory?.entries.filter((e) => e.kind === k) || []] as const).filter(([, all]) => all.length).map(([k, all]) => (
              <div key={k}>
                <h4>{MEMORY_LABEL[k]}</h4>
                <ul>
                  {all.map((e) => (
                    <li key={e.id}>
                      {memoryLine(e)} <small className="muted">{e.by}, {new Date(e.at).toLocaleDateString()}</small>{' '}
                      <button type="button" className="link-button" aria-label={`Forget: ${memoryLine(e).slice(0, 40)}`} disabled={busy} onClick={() => remember(request('memory.remove', { workspaceId, id: e.id }))}>
                        Forget
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {Boolean(memory?.entries.length) && (
              <Button data-tone="destructive" disabled={busy} onClick={() => remember(request('memory.clear', { workspaceId }))}>Forget everything</Button>
            )}
          </section>
          {state && state.outcomes.length > 0 && (
            <section className="intel-group" aria-label="Recent outcomes in this folder">
              <h3>Recent outcomes in this folder</h3>
              <ul>
                {state.outcomes.map((o) => (
                  <li key={o.at + o.runtime}>
                    {new Date(o.at).toLocaleString()} · {(runtimeLabel as Record<string, string>)[o.runtime] || o.runtime} · {o.outcome} · {EVIDENCE[o.evidence] || o.evidence}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {state?.worktrees && (
            <details className="intel-worktrees">
              <summary>Git worktrees (read-only)</summary>
              <ul aria-label="Worktree facts">
                {state.worktrees.worktrees.map((w) => (
                  <li key={w.path}>
                    <code>{w.path}</code> {w.branch ? `· ${w.branch}` : '· detached'}
                    {w.current ? ' · this folder' : ''}
                    {w.locked ? ' · locked' : ''}
                    {w.prunable ? ' · prunable' : ''}
                  </li>
                ))}
                {state.worktrees.notes.map((n) => (
                  <li key={n} className="muted">{n}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </SettingsGroup>
  );
}
