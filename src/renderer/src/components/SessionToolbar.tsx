import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { variantLabel } from '../../../shared/agent';
import type { AcpOption, AntigravityState, CodingRuntime } from '../../../shared/antigravity';
import { useAgent } from '../agentState';
import type { ModelChoice } from '../modelChoice';
import { request, useMilo } from '../state';
import { AntigravityConnect } from './AntigravityConnect';
import { PICK_FREE } from './LimitControl';
import { FreeButton, ModelChip, ModelSteps, type Native } from './ModelSteps';

export type SessionChoice = {
  providerId: string;
  modelId: string;
  agentId: string;
  variantId: string | null;
};

export type RuntimeControl = {
  runtime: CodingRuntime;
  chatId: string;
  state?: AntigravityState | null;
  setup?: (runtime: CodingRuntime, connect?: boolean) => void;
  reopen?: () => void;
  /** Set only when coming back from Settings that this picker opened: show the picker again. */
  returnFromSettings?: () => void;
  select: (runtime: CodingRuntime) => Promise<void>;
  /** After an approved handoff: the destination now handles this conversation. */
  adopt?: (runtime: CodingRuntime) => void;
  /** Put a request to continue the unfinished task in the composer (the user sends it). */
  continueTask?: () => void;
  /** Runs just before a message is sent (Side Chat queues the main conversation's context here). */
  beforeSend?: () => Promise<void>;
  /** Runtimes this conversation may not use, with the reason (Side Chat: OpenCode, Antigravity). */
  unavailable?: Partial<Record<CodingRuntime, string>>;
  /** The empty conversation's welcome: a lead line and suggested questions (they fill the draft, never send). */
  welcome?: { lead: string; suggestions?: string[]; note?: string };
};

const activeOption = (option?: AcpOption) =>
  option?.values.find((value) => value.value === option.currentValue)?.name;

export function modelKeys(event: KeyboardEvent<HTMLElement>) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const parent = event.currentTarget.closest('.quick-picker') || event.currentTarget;
  const buttons = Array.from(
    parent.querySelectorAll<HTMLButtonElement>('[role=option]:not(:disabled)'),
  );
  if (!buttons.length) return;
  const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const index =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? buttons.length - 1
        : Math.max(0, Math.min(buttons.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)));
  event.preventDefault();
  buttons[index].focus();
  buttons[index].scrollIntoView({ block: 'nearest' });
}

/** The model button of a conversation with OpenCode or Antigravity, and its window. */
export function SessionToolbar({ value, change, disabled, live = false, runtimeControl, rings }: { value: SessionChoice; change: (choice: SessionChoice) => void; disabled?: boolean; live?: boolean; runtimeControl?: RuntimeControl; /** What is left, beside the model's name. */ rings?: ReactNode }) {
  const { state, workspace, refresh: refreshWorkspace } = useAgent();
  const { data, refresh, notify } = useMilo();
  const native = runtimeControl?.runtime === 'antigravity';
  const [snapshot, setSnapshot] = useState<AntigravityState | null>(null);
  const antigravity = snapshot || runtimeControl?.state;
  const [open, setOpen] = useState<'steps' | 'free' | 'limit' | null>(null);
  const [localBusy, setLocalBusy] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const freeButton = useRef<HTMLButtonElement>(null);
  const current = state?.catalogue.models.find((m) => m.providerId === value.providerId && m.id === value.modelId);
  const nativeModel = antigravity?.options.find((o) => o.category === 'model');
  const nativeEffort = antigravity?.options.find((o) => o.category === 'thought_level');
  // A model that was chosen stays on the button while OpenCode is not connected.
  const model = native ? activeOption(nativeModel) || 'Antigravity' : current?.name || value.modelId || 'Choose model';
  const effort = native ? activeOption(nativeEffort) || '' : value.variantId || '';
  useEffect(() => setSnapshot(null), [runtimeControl?.state]);
  useEffect(() => {
    if (!runtimeControl?.reopen || disabled) return;
    runtimeControl.reopen();
    setOpen('steps');
  }, [runtimeControl?.reopen, disabled]);
  // After a limit in Chat the free models are shown, and the user chooses.
  const chat = runtimeControl?.chatId;
  useEffect(() => {
    if (!chat) return;
    const free = (e: Event) => {
      const asked = (e as CustomEvent<{ chatId: string; page?: 'steps' | 'limit' }>).detail;
      if (asked?.chatId === chat) setOpen(asked.page || 'limit');
    };
    window.addEventListener(PICK_FREE, free);
    return () => window.removeEventListener(PICK_FREE, free);
  }, [chat]);

  function takeOpenCode({ id, providerId, effort }: ModelChoice) {
    const agents = state?.catalogue.agents || [];
    const agentId = agents.find((a) => a.id === value.agentId)?.id || agents.find((a) => a.id === 'build')?.id || agents[0]?.id;
    if (!agentId) throw Error('OpenCode offers no agent right now. Try again in a moment.');
    change({ providerId: providerId!, modelId: id, agentId, variantId: effort || null });
  }
  async function connectNative() {
    if (!runtimeControl || localBusy) return;
    setLocalBusy(true);
    try {
      const detected = await request('antigravity.detect', undefined);
      const profileId = await request('connections.current', { chatId: runtimeControl.chatId });
      const profile = (await request('connections.list', undefined)).find((item) => item.id === profileId);
      const usable = profile && (profile.keyPresent || profile.authentication === 'oauth-business');
      const id = detected.compatible && detected.isolationSupported !== false && usable ? workspace?.id || (await request('workspace.open', {}))?.activeId : null;
      const result = id ? await request('antigravity.connect', { workspaceId: id, chatId: runtimeControl.chatId }) : null;
      if (result?.phase === 'connected') {
        await refreshWorkspace();
        return setSnapshot(result);
      }
      // Connect in place: the typed draft stays where it is.
      setOpen(null);
      setConnecting(true);
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setLocalBusy(false);
    }
  }
  async function takeNative({ id, effort }: ModelChoice) {
    if (!runtimeControl || !workspace || !nativeModel) return;
    setLocalBusy(true);
    const configure = (key: string, value: string) => request('antigravity.configure', { workspaceId: workspace.id, chatId: runtimeControl.chatId, values: { [key]: value } });
    const mode = antigravity?.options.find((o) => o.category === 'mode');
    try {
      let next = id === nativeModel.currentValue ? antigravity! : await configure(nativeModel.id, id);
      // Another model can start in another agent mode: the one that was chosen stays, where it exists.
      const now = next.options.find((o) => o.category === 'mode');
      if (mode && now && now.currentValue !== mode.currentValue) {
        if (now.values.some((v) => v.value === mode.currentValue)) next = await configure(now.id, mode.currentValue);
        else notify('This model uses a different agent mode. Review it in Account Management.');
      }
      const level = next.options.find((o) => o.category === 'thought_level');
      const wanted = effort || nativeEffort?.currentValue;
      if (level && wanted && level.currentValue !== wanted && level.values.some((v) => v.value === wanted)) next = await configure(level.id, wanted);
      setSnapshot(next);
      void refresh();
    } finally {
      setLocalBusy(false);
    }
  }
  const favorites = data.preferences.antigravityFavorites || [];
  const nativeList: Native | undefined = native
    ? {
        ready: antigravity?.phase === 'connected',
        busy: localBusy,
        connect: () => void connectNative(),
        models: (nativeModel?.values || []).map((m) => ({
          id: m.value, name: m.name, favorite: favorites.includes(m.value),
          toggle: () => void request('preferences.update', { antigravityFavorites: favorites.includes(m.value) ? favorites.filter((id) => id !== m.value) : [...favorites, m.value].slice(-100) }).then(refresh).catch((e) => notify((e as Error).message)),
        })),
        efforts: (nativeEffort?.values || []).map((v) => ({ id: v.value, name: v.name })),
      }
    : undefined;
  return (
    <div className="session-toolbar" aria-label={native ? 'Antigravity session configuration' : 'OpenCode session configuration'}>
      <button
        ref={button}
        type="button"
        disabled={disabled}
        className="model-chip"
        aria-label={native ? 'Choose Antigravity model' : 'Choose OpenCode model'}
        aria-haspopup="dialog"
        aria-expanded={open === 'steps'}
        title={[native ? 'Antigravity' : current && state?.catalogue.providers.find((p) => p.id === current.providerId)?.name, model, effort && variantLabel(effort)].filter(Boolean).join(' · ')}
        data-provider={value.providerId}
        data-model={value.modelId}
        data-agent={value.agentId}
        data-variant={value.variantId || ''}
        onClick={() => setOpen((now) => (now === 'steps' ? null : 'steps'))}
      >
        {native || value.modelId ? <ModelChip runtime={native ? 'antigravity' : 'opencode'} model={model} effort={effort} /> : <span className="model-choice-label">Choose model</span>}
      </button>
      {rings && <span className="left-rings">{rings}</span>}
      <FreeButton disabled={disabled} open={open === 'free'} at={freeButton} onClick={() => setOpen((now) => (now === 'free' ? null : 'free'))} />
      {open && button.current && (
        <ModelSteps
          anchor={(open !== 'steps' && freeButton.current?.offsetWidth && freeButton.current) || button.current} close={() => setOpen(null)} chatId={chat} control={runtimeControl} runtime={native ? 'antigravity' : 'opencode'} live={live} native={nativeList} freeFirst={open === 'free' || open === 'limit'} freeNow={open === 'limit'}
          inUse={native ? { id: nativeModel?.currentValue || null, name: activeOption(nativeModel) || '', effort: nativeEffort?.currentValue || null } : { id: value.modelId || null, providerId: value.providerId, name: value.modelId ? model : '', effort: value.variantId }}
          onUse={async (choice) => (native ? takeNative(choice) : takeOpenCode(choice))}
        />
      )}
      {connecting && runtimeControl && (
        <AntigravityConnect
          chatId={runtimeControl.chatId}
          workspaceId={async () => workspace?.id || (await request('workspace.open', {}))?.activeId}
          close={() => {
            setConnecting(false);
            button.current?.focus();
          }}
          onReady={(result) => {
            setConnecting(false);
            setSnapshot(result);
            void refreshWorkspace();
            // Return to the picker with the newly loaded models.
            setOpen('steps');
          }}
        />
      )}
    </div>
  );
}
