import { Brain } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FactKind, ProjectIntelState } from '../../../shared/projectIntel';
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
  useEffect(() => {
    void request('workspace.state', undefined).then(async (w) => {
      const active = w.recent.find((x) => x.id === w.activeId) || null;
      setWorkspaceId(active?.id || null);
      setName(active?.name || '');
      if (!active) return;
      setState(await request('intel.state', { workspaceId: active.id }).catch(() => null));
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
          <p className="muted">Your rules for this project and what agents remember about it are under Memory.</p>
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
