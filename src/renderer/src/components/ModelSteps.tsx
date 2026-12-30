import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, Gift, Plus, Star } from 'lucide-react';
import { variantLabel, type AgentModel } from '../../../shared/agent';
import type { CodingRuntime } from '../../../shared/antigravity';
import { serviceLimits, type FreeServiceRow } from '../../../shared/freeSources';
import { COST, costOf, costOfPrice, newest, shortEffort } from '../../../shared/modelCost';
import { compareModels, usableModel } from '../../../shared/modelOrder';
import { isPlanRoute, runtimeLabel, type CliModel, type CliRoute, type CliRuntimeId, type CliRuntimeState } from '../../../shared/runtimes';
import { accountsToAsk } from '../../../shared/accounts';
import { useAgent } from '../agentState';
import { pickedModels } from '../openCodeDraft';
import { applyChoice, getFreeModels, isCli, type ModelChoice } from '../modelChoice';
import { request, useMilo } from '../state';
import { useAccounts } from './AccountPanel';
import { AgentLogo } from './AgentLogo';
import { AnchoredPopover } from './AnchoredPopover';
import { CliConnect } from './CliConnect';
import { FreeFacts } from './FreeList';
import { HandoffPanel } from './HandoffPanel';
import { ThinkingLevels } from './ModelFacts';
import { ProviderSetup } from './ProviderSetup';
import { RUNTIME_NAMES, useRuntimeAvailability } from './RuntimeSwitch';
import type { RuntimeControl } from './SessionToolbar';
import { Button } from './ui';

/** What the next message uses. */
export type InUse = { id: string | null; providerId?: string; name: string; effort: string | null };
/** Antigravity's own list, while a conversation is connected to it. */
export type Native = { ready: boolean; busy: boolean; connect: () => void; models: { id: string; name: string; favorite: boolean; toggle: () => void }[]; efforts: { id: string; name: string }[] };
type Page = { agent: CliRuntimeId } | { agent: 'antigravity' } | { service: string; free: boolean } | { connect: string | null };
/** One row of a list of models, whoever offers it. */
type Row = { id: string; name: string; about?: ReactNode; side?: string; efforts: { id: string; name: string }[]; favorite?: boolean; toggle?: () => void; title?: string };
type Draft = { id: string; effort: string; route?: CliRoute };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clock = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const nameOf = (runtime: CodingRuntime) => RUNTIME_NAMES.find(([id]) => id === runtime)![1];
/** A list longer than this gets a search, and shows so many at first. */
const LONG = 12;
const MOST = 60;

/** The button in the message box: whose model, which one, and how hard it thinks. */
export function ModelChip({ runtime, model, effort }: { runtime: CodingRuntime; model: string; effort: string }) {
  return (
    <>
      <AgentLogo runtime={runtime} model={model} size={22} />
      <span className="model-choice-label">{model}</span>
      {effort && <small>{shortEffort(effort)}</small>}
    </>
  );
}

/** The free models have a button of their own beside the model, so that nobody has to know where they come from. */
export function FreeButton({ at, disabled, open, onClick }: { at: RefObject<HTMLButtonElement | null>; disabled?: boolean; open: boolean; onClick: () => void }) {
  return (
    <button ref={at} type="button" className="free-chip" aria-label="Free models" aria-haspopup="dialog" aria-expanded={open} title="Models that cost nothing: NVIDIA, Google and more" disabled={disabled} onClick={onClick}>
      <Gift size={16} aria-hidden="true" />
      <span>Free models</span>
    </button>
  );
}

/** The services with free models. OpenCode offers them, and Milo starts it by itself when a folder is open. */
function useFreeServices(chatId: string | undefined, off: boolean, /** The free models were asked for by their name. */ wanted: boolean, /** After a limit: this conversation goes on with one of them. */ now: boolean) {
  const { state, workspace, refresh } = useAgent();
  const [found, setFound] = useState<{ now: boolean; services: FreeServiceRow[] } | null>(null);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState('');
  // Whoever opens the free models in an empty conversation needs no further click: its folder is made and OpenCode starts.
  const empty = now || !useMilo().data.chats.find((c) => c.id === chatId)?.messageCount;
  const tried = useRef(false);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);
  const read = () => request('free.services', {}).then((v) => (alive.current && setFound(v), v));
  async function start() {
    if (starting) return;
    tried.current = true;
    setStarting(true);
    setProblem('');
    try {
      const id = workspace?.id || (chatId ? await request('agent.place', { chatId }) : null);
      if (!id) return;
      // Just after its start OpenCode has not read every service yet, so it is asked again.
      for (let tries = 0; tries < 4 && alive.current; tries++) {
        const { phase, error } = await request('agent.connect', { workspaceId: id });
        await refresh();
        if (!['ready', 'setup-required'].includes(phase)) throw Error(error || 'OpenCode did not start.');
        if ((await read()).services.length) break;
        await new Promise((r) => setTimeout(r, 900));
      }
    } catch (e) {
      if (alive.current) setProblem((e as Error).message);
    } finally {
      if (alive.current) setStarting(false);
    }
  }
  useEffect(() => {
    if (!off) void read().catch(() => {});
  }, [off, state?.phase, state?.catalogue.revision]);
  useEffect(() => {
    if (!off && !tried.current && (workspace ? state && state.installed !== false && ['disconnected', 'error'].includes(state.phase) : wanted && empty && found && !found.services.length)) void start();
  }, [off, workspace?.id, state?.phase, state?.installed, wanted, empty, found]);
  return { services: found?.services || [], known: Boolean(found), ready: ['ready', 'setup-required'].includes(state?.phase || ''), starting: starting || state?.phase === 'connecting', problem, start, missing: state?.installed === false };
}
type Free = ReturnType<typeof useFreeServices>;

/** Keys for a page of buttons: arrows go through them, and Backspace or Left goes back. */
function pageKeys(e: KeyboardEvent<HTMLElement>, back?: () => void) {
  const on = document.activeElement as HTMLElement;
  if (on instanceof HTMLInputElement && e.key !== 'ArrowDown') return;
  if (back && (e.key === 'Backspace' || (e.key === 'ArrowLeft' && !on.closest('.thinking-levels, .mention-accounts')))) {
    e.preventDefault();
    return back();
  }
  const across = ['ArrowRight', 'ArrowLeft'].includes(e.key);
  if (!across && !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
  const group = across ? on.closest('.thinking-levels, .mention-accounts') : e.currentTarget;
  const all = [...(group?.querySelectorAll<HTMLElement>(across ? 'button:not(:disabled)' : '.step-row:not(:disabled), [role=option]:not(:disabled)') || [])];
  if (!all.length) return;
  e.preventDefault();
  const step = ['ArrowDown', 'ArrowRight'].includes(e.key) ? 1 : -1;
  const next = all[Math.max(0, Math.min(all.length - 1, all.indexOf(on) + step))];
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: 'nearest' });
}

/**
 * Choosing a model step by step, in the same look as the "@" window: who offers it, then the account, the model and how
 * hard it thinks. Everything on the way is a draft: only the last click changes the conversation.
 */
export function ModelSteps({ anchor, close: shut, chatId, control, runtime, inUse, live, native, freeFirst = false, freeNow = false, onUse, onConnected }: {
  anchor: HTMLElement;
  close: () => void;
  chatId?: string;
  control?: RuntimeControl;
  runtime: CodingRuntime;
  inUse: InUse;
  live: boolean;
  native?: Native;
  /** The window of the free models alone: from their own button, and after a limit. */
  freeFirst?: boolean;
  /** Without a further click, also in a conversation that has begun. */
  freeNow?: boolean;
  /** The same agent with another choice. */
  onUse: (choice: ModelChoice) => Promise<void>;
  onConnected?: () => void;
}) {
  // The keyboard goes on where the window was opened, unless the user has clicked somewhere else.
  const close = (why?: 'escape' | 'outside') => {
    shut();
    if (why !== 'outside') requestAnimationFrame(() => anchor.isConnected && anchor.focus({ preventScroll: true }));
  };
  const blocked = control?.unavailable?.opencode;
  const [page, setPage] = useState<Page | null>(null);
  const [freeOnly, setFreeOnly] = useState(freeFirst);
  useEffect(() => setFreeOnly(freeFirst), [freeFirst]);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [handoff, setHandoff] = useState<{ runtime: CodingRuntime; choice: ModelChoice | null } | null>(null);
  const [connecting, setConnecting] = useState<CliRuntimeId | null>(null);
  const free = useFreeServices(chatId, Boolean(blocked), freeOnly, freeNow);
  const body = useRef<HTMLDivElement>(null);
  const shown = handoff ? 'handoff' : JSON.stringify([page, freeOnly]);
  // Each page starts at its own first control, or at what is in use.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const at = body.current;
      if (!at || handoff) return;
      (at.querySelector<HTMLElement>('[data-first]') || at.querySelector<HTMLElement>('[role=option][aria-selected=true], .step-row, [role=option]') || at.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
      at.querySelector('[role=option][aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [shown, connecting]);
  const go = (next: Page | null) => {
    setNotice('');
    setPage(next);
  };

  async function use(to: CodingRuntime, choice: ModelChoice | null) {
    if (busy) return;
    setNotice('');
    setBusy(true);
    try {
      if (to === runtime && choice) await onUse(choice);
      else if (control && chatId) {
        // OpenCode reads its model when its panel opens.
        if (to === 'opencode') await applyChoice(chatId, to, choice);
        await control.select(to);
        if (to !== 'opencode') await applyChoice(chatId, to, choice);
      }
      close();
    } catch (e) {
      const message = (e as Error).message;
      // A conversation with history changes its agent through a reviewed handoff.
      if (/keeps its original runtime/i.test(message)) setHandoff({ runtime: to, choice });
      else setNotice(message);
    } finally {
      setBusy(false);
    }
  }

  if (connecting && chatId)
    return (
      <CliConnect
        runtime={connecting}
        chatId={chatId}
        close={() => close()}
        onReady={() => {
          setPage({ agent: connecting });
          setConnecting(null);
          onConnected?.();
        }}
      />
    );
  const back = page ? () => go(null) : undefined;
  const common = { runtime, inUse, live, busy, back, use };
  return (
    <AnchoredPopover anchor={anchor} close={close} label="Choose model" width={handoff ? 480 : 400} align="start" className="mention-chooser model-steps">
      <div className="quick-picker" ref={body} onKeyDown={(e) => !handoff && !(page && 'connect' in page) && pageKeys(e, back)}>
        {handoff && chatId ? (
          <HandoffPanel
            chatId={chatId}
            target={handoff.runtime}
            model={handoff.runtime === 'opencode' && handoff.choice?.providerId ? `${handoff.choice.providerId}/${handoff.choice.id}` : undefined}
            onCancel={() => {
              pickedModels.delete(chatId);
              setHandoff(null);
            }}
            onDone={(next, continueTask) => {
              const { choice } = handoff;
              close();
              void applyChoice(chatId, next, choice).catch(() => {}).finally(() => control?.adopt?.(next));
              if (continueTask) control?.continueTask?.();
            }}
          />
        ) : !page ? (
          <Providers runtime={runtime} inUse={inUse} free={free} freeOnly={freeOnly} everyone={() => setFreeOnly(false)} blocked={blocked} agents={Boolean(control)} antigravity={Boolean(control && !control.unavailable?.antigravity)} open={go} setup={control?.setup && (() => { close(); control.setup!('opencode', true); })} />
        ) : 'connect' in page ? (
          <>
            <Heading title="Connect a provider" back={back} />
            <ProviderSetup initialProvider={page.connect} onDone={(message) => { setPage(null); setNotice(message); }} />
          </>
        ) : 'service' in page ? (
          <Service key={`${page.service}${page.free}`} {...common} page={page} free={free} />
        ) : page.agent === 'antigravity' ? (
          <Antigravity {...common} native={native} />
        ) : (
          <Agent key={page.agent} {...common} agent={page.agent} chatId={chatId!} connect={() => setConnecting(page.agent as CliRuntimeId)} />
        )}
        {notice && !handoff && <p className="selection-notice" role="status">{notice}</p>}
      </div>
    </AnchoredPopover>
  );
}

function Heading({ title, back, logo }: { title: string; back?: () => void; logo?: ReactNode }) {
  return (
    <header>
      {back && <button type="button" className="step-back" aria-label="Back" title="Back" onClick={back}><ArrowLeft size={18} aria-hidden="true" /></button>}
      {logo}
      <strong>{title}</strong>
    </header>
  );
}

/** One provider: its logo, its name and one line about it. */
function Step({ logo, title, about, current, dim, disabled, onClick }: { logo: ReactNode; title: string; about: string; current?: boolean; dim?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`step-row${dim ? ' is-away' : ''}`} aria-label={title} aria-description={about} aria-current={current || undefined} data-first={current || undefined} disabled={disabled} title={about} onClick={onClick}>
      {logo}
      <span><strong>{title}</strong><small>{about}</small></span>
      <ChevronRight size={16} aria-hidden="true" />
    </button>
  );
}

/** The first step: who offers the model. */
function Providers({ runtime, inUse, free, freeOnly, everyone, blocked, agents, antigravity, open, setup }: { runtime: CodingRuntime; inUse: InUse; free: Free; freeOnly: boolean; /** Shows the others too. */ everyone: () => void; blocked?: string; agents: boolean; antigravity: boolean; open: (page: Page) => void; setup?: () => void }) {
  const availability = useRuntimeAvailability();
  const { snapshot, refresh } = useAccounts();
  const { state } = useAgent();
  // Whether someone is signed in is known only from the program itself, so those that were never asked are asked now.
  // Milo finds the programs one after another, and on a busy computer some come long after this list is open.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!agents || !snapshot) return;
    for (const a of accountsToAsk(snapshot.accounts, asked.current)) void refresh(a.runtime, a.route).catch(() => {});
  }, [snapshot, agents]);
  const [others, setOthers] = useState(false);
  const using = [inUse.name, inUse.effort && cap(inUse.effort)].filter(Boolean).join(' · ');
  const about = (id: CliRuntimeId) => {
    if (availability[id].problem) return availability[id].problem;
    if (id === runtime && using) return using;
    const plans = (snapshot?.accounts || []).filter((a) => a.runtime === id && isPlanRoute(a.route) && a.state === 'signed-in');
    if (plans.length > 1) return `${plans.length} accounts`;
    if (plans.length) return plans[0].accountType || 'Ready';
    const others = (snapshot?.accounts || []).filter((a) => a.runtime === id);
    return others.some((a) => a.route === 'api-key' && a.keyPresent) ? 'API key' : !snapshot || others.some((a) => a.busy === 'checking' || a.state === 'checking') ? 'Checking…' : others.some((a) => a.state === 'error') ? 'Could not be checked' : 'Not checked yet';
  };
  const paid = useMemo(() => {
    const seen = new Map<string, number>();
    if (free.ready) for (const m of state?.catalogue.models || []) if (!m.free && usableModel(m)) seen.set(m.providerId, (seen.get(m.providerId) || 0) + 1);
    return [...seen].map(([id, models]) => ({ id, models, name: state!.catalogue.providers.find((p) => p.id === id)?.name || id }));
  }, [free.ready, state?.catalogue.revision]);
  const current = runtime === 'opencode' ? inUse.providerId : null;
  const isFree = (id: string) => Boolean(state?.catalogue.models.find((m) => m.providerId === id && m.id === inUse.id)?.free);
  const unfolded = others || runtime === 'antigravity' || Boolean(current && paid.some((p) => p.id === current) && !isFree(current));
  return (
    <>
      <Heading title={freeOnly ? 'Free models' : 'Choose a provider'} back={freeOnly && agents ? everyone : undefined} />
      <div className="step-list">
        {agents && !freeOnly && (
          <div role="group" aria-label="Agents">
            {(['codex', 'claude-code', 'cursor'] as const).map((id) => <Step key={id} logo={<AgentLogo runtime={id} size={32} />} title={runtimeLabel[id]} about={about(id)} current={id === runtime} dim={Boolean(availability[id].problem)} onClick={() => open({ agent: id })} />)}
          </div>
        )}
        <div role="group" aria-label="Free models">
          {!freeOnly && <h4>Free models</h4>}
          <p className="step-about">They cost nothing. Each service has its own limit.</p>
          {blocked ? <p>{blocked}</p> : (
            <>
              {free.services.map((s) => (
                <Step
                  key={s.id} logo={<AgentLogo runtime="opencode" model={s.name} size={32} />} title={s.name} dim={Boolean(s.rests)} current={current === s.id && isFree(s.id)}
                  about={s.rests ? `Its free limit is used up until ${clock(s.rests)}` : current === s.id && isFree(s.id) && using ? using : `${s.models} model${s.models === 1 ? '' : 's'}${s.local ? ' on this PC' : ''}`}
                  onClick={() => open({ service: s.id, free: true })}
                />
              ))}
              {free.missing ? <Step logo={<AgentLogo runtime="opencode" size={32} />} title="Set up OpenCode" about="Free models run through it" onClick={() => setup?.()} />
                : free.problem ? <><p role="alert">{free.problem}</p><button type="button" className="step-more" onClick={() => void free.start()}>Try again</button></>
                : free.starting ? <p role="status">Looking for your free models…</p>
                : free.known && !free.ready ? <button type="button" className="step-more" onClick={() => void free.start()}>Look for free models</button>
                : free.known && !free.services.length ? <p>None is connected yet. It takes a free key from one of the services, such as NVIDIA or Google.</p> : null}
              <button type="button" className="step-more" onClick={() => getFreeModels(runtime)}><Plus size={15} aria-hidden="true" /> {free.services.length ? 'Get more free models' : 'Connect free models'}</button>
            </>
          )}
        </div>
        {/* What few people use stays folded, so that the window is small. */}
        {!freeOnly && (paid.length > 0 || antigravity || free.ready) && !unfolded && (
          <button type="button" className="step-more" aria-expanded={false} onClick={() => setOthers(true)}><ChevronDown size={15} aria-hidden="true" /> Other providers</button>
        )}
        {!freeOnly && unfolded && (
          <div role="group" aria-label="Others">
            <h4>Others</h4>
            {paid.map((p) => <Step key={p.id} logo={<AgentLogo runtime="opencode" model={p.name} size={32} />} title={p.name} current={current === p.id && !isFree(p.id)} about={current === p.id && !isFree(p.id) && using ? using : `${p.models} model${p.models === 1 ? '' : 's'}, billed by ${p.name}`} onClick={() => open({ service: p.id, free: false })} />)}
            {antigravity && <Step logo={<AgentLogo runtime="antigravity" size={32} />} title="Antigravity" about={runtime === 'antigravity' && using ? using : availability.antigravity.problem} dim current={runtime === 'antigravity'} onClick={() => open({ agent: 'antigravity' })} />}
            {free.ready && !blocked && <button type="button" className="step-more" onClick={() => open({ connect: null })}><Plus size={15} aria-hidden="true" /> Connect another provider</button>}
          </div>
        )}
      </div>
    </>
  );
}

type Common = { runtime: CodingRuntime; inUse: InUse; live: boolean; busy: boolean; back?: () => void; use: (runtime: CodingRuntime, choice: ModelChoice | null) => Promise<void> };

/** The models of one provider, then how hard the chosen one thinks. */
function Models({ rows, older = [], start, changed = false, disabled, empty, use, extra }: { rows: Row[]; older?: Row[]; /** Chosen before anything is clicked. */ start: { id: string; effort: string } | null; /** Another account was picked. */ changed?: boolean; disabled: boolean; empty: ReactNode; use: (choice: { id: string; effort: string }) => void; extra?: ReactNode }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const levels = useRef<HTMLDivElement>(null);
  const every = [...rows, ...older];
  const at = draft && every.some((r) => r.id === draft.id) ? draft : start;
  const chosen = every.find((r) => r.id === at?.id);
  const effort = at && chosen?.efforts.some((e) => e.id === at.effort) ? at.effort : '';
  const needle = query.trim().toLowerCase();
  const list = needle ? every.filter((r) => `${r.name} ${r.id}`.toLowerCase().includes(needle)) : all || older.some((r) => r.id === chosen?.id) ? every : rows;
  const cut = needle || all ? list.length : MOST;
  return (
    <>
      {every.length > LONG && <input className="picker-search-input" aria-label="Search models" placeholder="Search models…" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.preventDefault(); e.stopPropagation(); setQuery(''); } }} />}
      <div className="mention-models" role="listbox" aria-label="Model">
        {list.slice(0, cut).map((r) => (
          <div className="step-model" key={r.id}>
            <button
              type="button" role="option" aria-selected={r.id === chosen?.id} aria-label={r.name} data-model={r.id} disabled={disabled} title={r.title || r.name}
              onClick={(e) => {
                if (r.efforts.length < 2) return use({ id: r.id, effort: '' });
                setDraft({ id: r.id, effort: r.efforts.some((x) => x.id === effort) ? effort : '' });
                // Whoever chooses with the keys goes on to the levels.
                if (!e.detail) requestAnimationFrame(() => levels.current?.querySelector<HTMLElement>('[aria-selected=true]')?.focus());
              }}
            >
              <span>{r.name}{r.about}</span>
              {r.side && <small>{r.side}</small>}
            </button>
            {r.toggle && <button type="button" className="step-star" aria-pressed={Boolean(r.favorite)} aria-label={(r.favorite ? 'Remove favorite ' : 'Favorite ') + r.name} title={r.favorite ? 'Remove from your favorites' : 'Keep it on top'} onClick={r.toggle}><Star size={14} fill={r.favorite ? 'currentColor' : 'none'} aria-hidden="true" /></button>}
          </div>
        ))}
        {!list.length && <p role="status">{needle ? 'No matching models.' : empty}</p>}
        {!needle && list.length > cut && <button type="button" className="step-more" onClick={() => setAll(true)}>Show all {list.length}</button>}
        {!needle && older.length > 0 && list === rows && <button type="button" className="step-more" onClick={() => setAll(true)}>{older.length} older model{older.length === 1 ? '' : 's'}</button>}
      </div>
      {chosen && chosen.efforts.length > 1 && (
        <div ref={levels}><ThinkingLevels levels={chosen.efforts} value={effort} disabled={disabled} choose={(id) => use({ id: chosen.id, effort: id })} /></div>
      )}
      <footer>
        {extra}
        {chosen && (chosen.efforts.length > 1 || changed) && <Button type="button" variant="primary" disabled={disabled} onClick={() => use({ id: chosen.id, effort })}>Use {chosen.name}</Button>}
      </footer>
    </>
  );
}
const busyNote = (live: boolean, runtime: CodingRuntime) => live && <p role="status">{nameOf(runtime)} is working. Wait for it to finish, or stop it, to change the model.</p>;

/** Codex, Claude Code or Cursor: its accounts, then its models. */
function Agent({ agent, chatId, runtime, live, busy, back, use, connect }: Common & { agent: CliRuntimeId; chatId: string; connect: () => void }) {
  const name = runtimeLabel[agent];
  const { snapshot } = useAccounts();
  const [state, setState] = useState<CliRuntimeState | null>(null);
  const [error, setError] = useState('');
  const [route, setRoute] = useState<CliRoute | null>(null);
  const [offer, setOffer] = useState<{ route: CliRoute; signedIn: boolean; error: string; models: CliModel[] } | null>(null);
  const [stars, setStars] = useState<string[] | null>(null);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let on = true;
    let timer: ReturnType<typeof setTimeout>;
    // Its sign-in and its models can take a moment: ask again until both are known.
    const load = () =>
      void request('cliRuntime.state', { runtime: agent, chatId })
        .then((next) => {
          if (!on) return;
          setState(next);
          if (next.detection.installed && (!next.account.checked || (next.account.signedIn && next.modelsStatus === 'loading'))) timer = setTimeout(load, 400);
        })
        .catch((e) => on && setError((e as Error).message));
    load();
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [agent, chatId, again]);
  const accounts = (snapshot?.accounts || []).filter((a) => a.runtime === agent && (isPlanRoute(a.route) || (a.route === 'api-key' && a.keyPresent)));
  const own = state?.route || null;
  const at = route || own;
  const other = Boolean(route && route !== own);
  useEffect(() => {
    if (!other || !route) return setOffer(null);
    let on = true;
    void request('cliRuntime.offer', { runtime: agent, route }).then((v) => on && setOffer({ route, ...v })).catch((e) => on && setOffer({ route, signedIn: false, error: (e as Error).message, models: [] }));
    return () => void (on = false);
  }, [route, other]);
  const waits = other ? offer?.route !== route : !error && (!state || (state.detection.installed && (!state.account.checked || (state.account.signedIn && state.modelsStatus === 'loading' && !state.models.length))));
  const signedIn = other ? Boolean(offer?.signedIn) : Boolean(state?.detection.installed && state.account.signedIn);
  const models = other ? offer?.models || [] : state?.models || [];
  const problem = other ? (offer?.signedIn ? offer.error : '') : state?.modelsStatus === 'error' ? state.modelsError : '';
  const favorites = stars ?? state?.favorites ?? [];
  const lately = state?.recents || [];
  const usual = models.find((m) => m.id === state?.model) || (state?.model ? null : models.find((m) => m.isDefault)) || null;
  const row = (m: CliModel): Row => {
    const cost = agent === 'cursor' ? null : costOf(agent, m);
    return {
      id: m.id, name: m.name, side: [m.isDefault && 'Default', cost !== null && COST[cost], m.fixedEffort && `Thinks: ${cap(m.fixedEffort)}`].filter(Boolean).join(' · '), title: m.description || m.name,
      efforts: m.efforts.length ? [{ id: '', name: m.defaultEffort ? `Default (${cap(m.defaultEffort)})` : 'Default' }, ...m.efforts.map((e) => ({ id: e, name: cap(e) }))] : [],
      favorite: favorites.includes(m.id),
      toggle: () => void request('cliRuntime.favorite', { runtime: agent, model: m.id, favorite: !favorites.includes(m.id) }).then(setStars).catch((e) => setError((e as Error).message)),
    };
  };
  const cost = (m: CliModel) => (agent === 'cursor' ? 0 : costOf(agent, m));
  const sorted = [...models].sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)) || (agent === 'cursor' ? Number(lately.includes(b.id)) - Number(lately.includes(a.id)) : 0) || cost(a) - cost(b));
  const fresh = agent === 'codex' ? newest(sorted) : sorted;
  const missing = state && !state.detection.installed;
  const accountName = accounts.find((a) => a.route === at)?.name;
  return (
    <>
      <Heading title={name} back={back} logo={<AgentLogo runtime={agent} size={30} />} />
      {/* Also a single one, when the conversation's own account was removed: it has to be chosen. */}
      {(accounts.length > 1 || (at && accounts.length > 0 && !accounts.some((a) => a.route === at))) && (
        <div className="mention-accounts" role="group" aria-label="Account">
          {accounts.map((a) => <button key={a.route} type="button" aria-pressed={a.route === at} disabled={busy || live} onClick={() => setRoute(a.route)}>{a.route === 'api-key' ? 'API key' : a.name || 'Your plan'}{a.state === 'signed-out' && isPlanRoute(a.route) ? ' (signed out)' : ''}</button>)}
        </div>
      )}
      {busyNote(live, runtime)}
      {!other && state?.modelUnavailable && <p role="status">{name} no longer offers {state.model}. Choose another model.</p>}
      {waits ? (
        <p role="status">{state && !state.account.checked ? `Checking your ${name} sign-in…` : `Looking for ${name}’s models…`}</p>
      ) : !signedIn ? (
        <>
          <p role="status">{error || (missing ? `${name} is not installed. Milo installs it with ${name}’s official installer, after you approve.` : (other ? offer?.error : state?.account.error) || (accountName ? `The account “${accountName}” is not signed in.` : `${name} is not signed in.`))}</p>
          <footer><Button type="button" variant="primary" onClick={connect}>{missing ? `Install ${name}` : `Connect ${name}`}</Button></footer>
        </>
      ) : problem ? (
        <>
          <p role="alert">{problem}</p>
          <footer><Button type="button" onClick={() => void request('cliRuntime.refreshModels', { runtime: agent }).catch(() => {}).finally(() => (setRoute(null), setAgain((n) => n + 1)))}>Try again</Button></footer>
        </>
      ) : (
        <Models
          key={at} rows={fresh.map(row)} older={sorted.filter((m) => !fresh.includes(m)).map(row)} start={usual && { id: usual.id, effort: (usual.id === state?.model && state.effort) || '' }}
          changed={other || agent !== runtime} disabled={busy || live} empty={`${name} offers no models right now.`}
          use={({ id, effort }) => void use(agent, { id, effort: effort || undefined, ...(other ? { route: route! } : {}) })}
          extra={<Button type="button" variant="ghost" onClick={connect}>Accounts</Button>}
        />
      )}
      {error && signedIn && <p role="alert">{error}</p>}
    </>
  );
}

/** A service that OpenCode reaches: its free models, or the ones it bills. */
function Service({ page, free, inUse, live, busy, back, runtime, use }: Common & { page: { service: string; free: boolean }; free: Free }) {
  const { state, workspace, refresh } = useAgent();
  const row = free.services.find((s) => s.id === page.service);
  const name = row?.name || state?.catalogue.providers.find((p) => p.id === page.service)?.name || page.service;
  const models = useMemo(
    () => (free.ready ? state?.catalogue.models || [] : []).filter((m) => m.providerId === page.service && Boolean(m.free) === page.free && usableModel(m)).sort((a, b) => Number(b.favorite) - Number(a.favorite) || compareModels(a, b)),
    [free.ready, state?.catalogue.revision, page.service, page.free],
  );
  // The services are remembered from last time; their models are there once OpenCode runs.
  useEffect(() => {
    if (!free.ready && !free.starting && !free.problem && !free.missing) void free.start();
  }, [free.ready, free.missing]);
  const mine = runtime === 'opencode' && inUse.providerId === page.service ? inUse : null;
  const cost = (m: AgentModel) => (page.free ? null : costOfPrice(m.outputCost));
  return (
    <>
      <Heading title={name} back={back} logo={<AgentLogo runtime="opencode" model={name} size={30} />} />
      {page.free && <p>{row?.rests ? `Its free limit is used up until ${clock(row.rests)}.` : row?.local ? 'On this PC, without limits.' : serviceLimits(page.service)}</p>}
      {busyNote(live, runtime)}
      <Models
        rows={models.map((m) => ({
          id: m.id, name: m.name, title: `${m.providerId}/${m.id}`, favorite: m.favorite,
          ...(page.free ? { about: <FreeFacts model={m} /> } : {}),
          side: cost(m) === null ? '' : COST[cost(m)!],
          efforts: m.variants.length ? [{ id: '', name: 'Default' }, ...m.variants.map((v) => ({ id: v, name: variantLabel(v) }))] : [],
          toggle: () => workspace && void request('agent.favorite', { workspaceId: workspace.id, providerId: m.providerId, modelId: m.id, favorite: !m.favorite }).then(refresh),
        }))}
        start={mine?.id ? { id: mine.id, effort: mine.effort || '' } : null}
        disabled={busy || live}
        empty={free.problem || (free.ready && !free.starting ? 'It offers no such model right now.' : 'Looking for its models…')}
        use={({ id, effort }) => void use('opencode', { id, providerId: page.service, effort: effort || undefined })}
      />
      {free.problem && <Button type="button" onClick={() => void free.start()}>Try again</Button>}
    </>
  );
}

function Antigravity({ native, inUse, live, busy, back, runtime, use }: Common & { native?: Native }) {
  const heading = <Heading title="Antigravity" back={back} logo={<AgentLogo runtime="antigravity" size={30} />} />;
  if (!native?.ready)
    return (
      <>
        {heading}
        <p>Antigravity can be set up here, but it cannot write code in Milo yet.</p>
        <footer><Button type="button" variant="primary" disabled={busy || live || native?.busy} onClick={() => (native ? native.connect() : void use('antigravity', null))}>{native ? (native.busy ? 'Connecting…' : 'Connect Antigravity') : 'Set up Antigravity'}</Button></footer>
      </>
    );
  return (
    <>
      {heading}
      <Models
        rows={native.models.map((m) => ({ ...m, efforts: m.id === inUse.id ? native.efforts : [] }))}
        start={inUse.id ? { id: inUse.id, effort: native.efforts.find((e) => e.id === inUse.effort)?.id || '' } : null}
        disabled={busy || live || native.busy} empty="It offers no models right now."
        use={({ id, effort }) => void use(runtime, { id, effort: effort || undefined })}
        extra={<Button type="button" variant="ghost" onClick={native.connect}>Connection</Button>}
      />
    </>
  );
}
