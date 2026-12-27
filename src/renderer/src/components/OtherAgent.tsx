import { useEffect, useState } from 'react';
import type { CodingRuntime } from '../../../shared/antigravity';
import type { CliRuntimeState, CliRuntimeId } from '../../../shared/runtimes';
import type { FreeKind } from '../../../shared/freeSources';
import { chatCapable } from '../../../shared/modelOrder';
import { useAgent } from '../agentState';
import { draftChoices } from '../openCodeDraft';
import { request } from '../state';
import { modelKeys } from './SessionToolbar';
import { FreeMark } from './FreeMark';
import { RUNTIME_NAMES } from './RuntimeSwitch';

export const isCli = (runtime: CodingRuntime): runtime is CliRuntimeId => runtime === 'codex' || runtime === 'claude-code' || runtime === 'cursor';
/** A model of another agent: `providerId` only for OpenCode. */
export type OtherChoice = { id: string; providerId?: string };

/** Gives a conversation the model that was chosen for it, once `runtime` handles it. */
export async function applyChoice(chatId: string, runtime: CodingRuntime, model: OtherChoice | null) {
  if (!model) return;
  if (isCli(runtime)) await request('cliRuntime.configure', { runtime, chatId, model: model.id });
  else if (runtime === 'opencode' && model.providerId) draftChoices.set(chatId, { providerId: model.providerId, modelId: model.id, agentId: draftChoices.get(chatId)?.agentId || '', variantId: null });
}

/**
 * The models of an agent that this conversation does not use. Looking changes nothing: the conversation moves to that
 * agent when a model is chosen, or with the one button of an agent that has to be set up first.
 */
export function OtherAgent({ runtime, chatId, disabled, use }: { runtime: CodingRuntime; chatId: string; disabled: boolean; use: (model: OtherChoice | null) => void }) {
  const name = RUNTIME_NAMES.find(([id]) => id === runtime)![1];
  const { state: agent } = useAgent();
  const [state, setState] = useState<CliRuntimeState | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    setState(null);
    setError('');
    setQuery('');
    if (!isCli(runtime)) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    // Its sign-in and its models can take a moment: ask again until both are known.
    const load = () =>
      void request('cliRuntime.state', { runtime, chatId })
        .then((next) => {
          if (!live) return;
          setState(next);
          if (next.detection.installed && (!next.account.checked || (next.account.signedIn && next.modelsStatus === 'loading'))) timer = setTimeout(load, 500);
        })
        .catch((e) => live && setError((e as Error).message));
    load();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [runtime, chatId]);

  const openCode = runtime === 'opencode' && agent?.phase === 'ready';
  const waiting = isCli(runtime) && !error && (!state || (state.detection.installed && (!state.account.checked || (state.account.signedIn && state.modelsStatus === 'loading' && !state.models.length))));
  const rows: { id: string; providerId?: string; name: string; detail: string; free?: FreeKind | null }[] = openCode
    ? agent!.catalogue.models
        .filter((m) => m.enabled && m.inProject && chatCapable(m) && m.auth !== 'required')
        .map((m) => ({ id: m.id, providerId: m.providerId, name: m.name, free: m.free, detail: agent!.catalogue.providers.find((p) => p.id === m.providerId)?.name || m.providerId }))
    : state?.account.signedIn
      ? state.models.map((m) => ({ id: m.id, name: m.name, detail: [name, m.isDefault ? 'default' : ''].filter(Boolean).join(' · ') }))
      : [];
  const needle = query.trim().toLowerCase();
  const shown = rows.filter((m) => `${m.name} ${m.id} ${m.detail}`.toLowerCase().includes(needle)).slice(0, 200);
  if (waiting) return <div className="quick-empty"><p role="status">Reading {name}’s models…</p></div>;
  if (!rows.length)
    return (
      <div className="quick-empty">
        <p>
          {error || state?.modelsError
            ? error || state!.modelsError
            : runtime === 'antigravity'
              ? 'Antigravity can be set up here, but it cannot write code in Milo yet.'
              : state && !state.detection.installed
                ? `${name} is not installed yet.`
                : `Set up ${name} to see its models.`}
        </p>
        <button type="button" disabled={disabled} onClick={() => use(null)}>Set up {name}</button>
      </div>
    );
  return (
    <>
      <input
        className="picker-search-input"
        aria-label={`Search ${name} models`}
        placeholder={`Search ${name} models…`}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && query) {
            e.stopPropagation();
            setQuery('');
          } else if (e.key === 'ArrowDown') modelKeys(e);
          else if (e.key === 'Enter') e.preventDefault();
        }}
      />
      <div className="quick-model-list" role="listbox" aria-label={`${name} models`} onKeyDown={modelKeys}>
        {shown.map((m) => (
          <div className="quick-model-row" key={`${m.providerId || ''}/${m.id}`}>
            <button type="button" role="option" aria-selected={false} disabled={disabled} onClick={() => use({ id: m.id, providerId: m.providerId })}>
              <span>
                <strong>{m.name}</strong>
                <small>{m.detail}</small>
              </span>
              <FreeMark kind={m.free} />
            </button>
          </div>
        ))}
        {!shown.length && <p>No matching models.</p>}
      </div>
      <p className="quick-peek-note" role="note">Pick a model to use {name} here. Until then nothing changes.</p>
    </>
  );
}
