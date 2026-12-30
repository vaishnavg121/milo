import { Plug, Puzzle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { suggestPlugins, type CatalogEntry } from '../../../shared/pluginCatalog';
import { stateLabel, type RuntimeSupport } from '../../../shared/plugins';
import { useAgent } from '../agentState';
import { onPhone } from '../device';
import { request, useMilo } from '../state';
import { draftFrom, SetupDialog } from '../views/Plugins';
import { Button } from './ui';

/** Adds one plugin where the user is, without the way over the Plugins page. */
export function AddPlugin({ entry, runtime, close }: { entry: CatalogEntry; runtime?: string; close: (added: boolean) => void }) {
  const { notify } = useMilo();
  const { workspace } = useAgent();
  const [support, setSupport] = useState<RuntimeSupport[] | null>(null);
  useEffect(() => {
    void request('plugins.list', undefined).then((r) => setSupport(r.support)).catch((e: Error) => (notify(e.message, true), close(false)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!support) return null;
  const draft = draftFrom(entry, workspace);
  const here = support.find((s) => s.runtime === runtime && s.status !== 'unsupported');
  return (
    <SetupDialog
      entry={entry}
      draft={here ? { ...draft, runtimes: { 'claude-code': true, codex: true, [here.runtime]: true } } : draft}
      support={support}
      close={() => close(false)}
      done={(p) => {
        window.dispatchEvent(new Event('milo:plugins-changed'));
        close(true);
        if (p.health.state === 'ready') return notify(`${p.name} is connected. The agent can use it from your next message on.`);
        // Signing in happens on its card.
        notify(`${p.name} was added: ${stateLabel[p.health.state]}${p.health.error ? ` (${p.health.error})` : ''}`, p.health.state === 'failed');
        window.dispatchEvent(new CustomEvent('milo:open-plugins', { detail: { tab: 'installed', id: p.id } }));
      }}
    />
  );
}

/** Below the message box in Work: a reviewed plugin that fits what the user writes, and that is not there yet. */
export function PluginHint({ draft, runtime, disabled }: { draft: string; runtime: string; disabled?: boolean }) {
  const [mine, setMine] = useState<Set<string | null> | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [adding, setAdding] = useState<CatalogEntry | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => void request('plugins.list', undefined).then((r) => live && setMine(new Set(r.plugins.map((p) => p.catalogId)))).catch(() => {});
    load();
    window.addEventListener('milo:plugins-changed', load);
    return () => {
      live = false;
      window.removeEventListener('milo:plugins-changed', load);
    };
  }, []);
  // Plugins are added on the computer.
  if (onPhone || !mine) return null;
  const hint = suggestPlugins(draft, new Set([...mine, ...dismissed]), 1)[0];
  return (
    <>
      {hint && (
        <p className="plugin-hint" role="note" aria-label="Plugin suggestion">
          <Puzzle size={13} aria-hidden="true" /> The {hint.name} plugin could help with this ({hint.description[0].toLowerCase() + hint.description.slice(1).replace(/\.$/, '')}). Nothing is installed unless you add it.
          <button type="button" disabled={disabled} onClick={() => setAdding(hint)}>{hint.auth === 'none' ? 'Add' : 'Connect'} {hint.name}</button>
          <button type="button" aria-label={`Dismiss the ${hint.name} suggestion`} onClick={() => setDismissed([...dismissed, hint.id])}>Dismiss</button>
        </p>
      )}
      {/* Outside of the message box's own form. */}
      {adding && createPortal(<AddPlugin entry={adding} runtime={runtime} close={() => setAdding(null)} />, document.body)}
    </>
  );
}

/** Plugins in a list of results, beside the skills for the same kind of work. */
export function PluginRows({ plugins, add, busy }: { plugins: CatalogEntry[]; add: (entry: CatalogEntry) => void; busy: boolean }) {
  return plugins.map((c) => (
    <li key={c.id}>
      <Plug size={16} aria-hidden="true" />
      <div>
        <strong>{c.name}</strong>
        <span>{c.description}</span>
        <small>Plugin: a connection to something, by {c.publisher}. {c.trust === 'community' ? 'Milo has not reviewed it, and checked its maker and address.' : 'Reviewed by Milo.'}{c.auth === 'none' ? '' : ' Needs your account.'}</small>
      </div>
      <span className="skill-actions"><Button type="button" aria-label={`${c.auth === 'none' ? 'Add' : 'Connect'} ${c.name}`} disabled={busy} onClick={() => add(c)}>{c.auth === 'none' ? 'Add' : 'Connect'}</Button></span>
    </li>
  ));
}
