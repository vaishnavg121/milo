import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, Gauge, LifeBuoy } from 'lucide-react';
import { helperName, limitChoiceText, type LimitChoice, type LimitHelper, type LimitSetting, type LimitView } from '../../../shared/workLimits';
import { onPhone } from '../device';
import { request } from '../state';
import { ChatNotice } from './ChatNotice';
import { SettingsGroup } from './SettingsControls';
import { Button, Dialog } from './ui';

/** Asks the picker of this conversation to show the free models, or its first page. */
export const PICK_FREE = 'milo:pick-free';
export const pickFree = (chatId: string, page: 'limit' | 'steps' = 'limit') => window.dispatchEvent(new CustomEvent(PICK_FREE, { detail: { chatId, page } }));
/** The setting changed somewhere, so whoever shows it reads it again. */
const CHANGED = 'milo:limits-changed';

const time = (iso: string) => {
  const at = new Date(iso);
  const today = at.toDateString() === new Date().toDateString();
  return at.toLocaleString([], today ? { hour: '2-digit', minute: '2-digit' } : at.getTime() - Date.now() > 6 * 86_400_000 ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

/** `beat` changes with every turn, so the state is read again when one ends. */
export function useLimits(chatId: string | null, beat = '') {
  const [view, setView] = useState<LimitView | null>(null);
  const [error, setError] = useState('');
  // Only the answer to the latest tap counts: on a phone an older one can arrive after it.
  const turn = useRef(0);
  const read = useCallback(() => {
    const mine = turn.current;
    void request('limits.view', { chatId }).then((v) => mine === turn.current && setView(v)).catch(() => {});
  }, [chatId]);
  useEffect(() => {
    turn.current++;
    setView(null);
    setError('');
  }, [chatId]);
  useEffect(() => {
    read();
    const off = window.milo?.onPush?.((p) => p.type === 'limits' && p.chatId === chatId && read());
    window.addEventListener(CHANGED, read);
    return () => {
      off?.();
      window.removeEventListener(CHANGED, read);
    };
  }, [read, beat]);
  // The phone hears of nothing by itself, and a limit that resets says nothing either.
  const waits = Boolean(view?.switching || view?.limited || view?.back);
  useEffect(() => {
    if (!waits) return;
    const timer = setInterval(read, 3000);
    return () => clearInterval(timer);
  }, [waits, read]);
  /** `now`: what the user chose shows at once, also on a phone far away. */
  const act = async (work: () => Promise<LimitView>, now?: Partial<LimitView>) => {
    setError('');
    const mine = ++turn.current;
    if (now) setView((v) => v && { ...v, ...now });
    try {
      const next = await work();
      if (mine !== turn.current) return;
      setView(next);
      window.dispatchEvent(new Event(CHANGED));
    } catch (e) {
      setError((e as Error).message);
      if (now) read();
    }
  };
  return { view, error, act };
}

/** The three choices, and who may take over in which order. */
export function LimitChoices({ setting, helpers, change }: { setting: LimitSetting; helpers: LimitView['helpers']; change: (next: LimitSetting) => void }) {
  const on = setting.helpers;
  const order = [...on, ...helpers.map((h) => h.id).filter((h) => !on.includes(h))];
  const move = (id: LimitHelper, by: number) => {
    const next = [...on];
    const at = next.indexOf(id);
    next.splice(at, 1);
    next.splice(at + by, 0, id);
    change({ ...setting, helpers: next });
  };
  return (
    <div className="limit-choices" role="radiogroup" aria-label="When a limit is reached">
      {(Object.keys(limitChoiceText) as LimitChoice[]).map((choice) => (
        <div key={choice} className="limit-choice">
          <label>
            <input type="radio" name="limit-choice" checked={setting.choice === choice} onChange={() => change({ ...setting, choice })} />
            <span><strong>{limitChoiceText[choice].name}</strong><small>{limitChoiceText[choice].about}</small></span>
          </label>
          {choice === 'agents' && setting.choice === 'agents' && (
            <ul className="limit-helpers" aria-label="Who may take over, in this order">
              {order.map((id) => {
                const helper = helpers.find((h) => h.id === id);
                const at = on.indexOf(id);
                return (
                  <li key={id}>
                    <label>
                      <input type="checkbox" checked={at >= 0} onChange={(e) => change({ ...setting, helpers: e.target.checked ? [...on, id] : on.filter((h) => h !== id) })} />
                      <span>{at >= 0 ? `${at + 1}. ` : ''}{helperName[id]}{helper?.reason && <small>{helper.reason}</small>}</span>
                    </label>
                    {at >= 0 && on.length > 1 && (
                      <span className="limit-order">
                        <button type="button" aria-label={`${helperName[id]} earlier`} disabled={at === 0} onClick={() => move(id, -1)}><ArrowUp size={15} aria-hidden="true" /></button>
                        <button type="button" aria-label={`${helperName[id]} later`} disabled={at === on.length - 1} onClick={() => move(id, 1)}><ArrowDown size={15} aria-hidden="true" /></button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

/** What always holds, so that nobody has to guess. */
const Promises = () => <p className="muted">The next one gets the conversation so far and works in the same files. Your approvals stay as they are. Milo never moves to a second account of the same service, or to a key that costs money.</p>;

function LimitDialog({ chatId, close }: { chatId: string; close: () => void }) {
  const { view, error, act } = useLimits(chatId);
  const set = (setting: LimitSetting) => void act(() => request('limits.set', { chatId, setting }), { setting });
  const same = view && JSON.stringify(view.setting) === JSON.stringify(view.usual);
  const free = view && (view.setting.choice === 'free' || (view.setting.choice === 'agents' && view.setting.helpers.includes('free')));
  return (
    <Dialog title="When a limit is reached" close={close}>
      <div className="limit-dialog">
        <p>What happens in this conversation when its agent has used up its limit.</p>
        {view ? (
          <>
            <LimitChoices setting={view.setting} helpers={view.helpers} change={set} />
            {free && view.shares !== null && (
              <label className="limit-share">
                <input type="checkbox" role="switch" checked={view.shares} onChange={(e) => void act(() => request('limits.share', { chatId, share: e.target.checked }), { shares: e.target.checked })} />
                <span>Free services may learn from this project<small>Off: only free models that do not train on your work take over. Milo mode goes by the same choice for this project.</small></span>
              </label>
            )}
            <Promises />
            {!same && <Button type="button" onClick={() => void act(async () => { await request('limits.set', { chatId: null, setting: view.setting }); return request('limits.set', { chatId, setting: null }); })}>Use this in every conversation</Button>}
          </>
        ) : !error && <p role="status">Reading…</p>}
        {error && <p className="inline-error" role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}

/** In the message box of Work. */
export function LimitControl({ chatId, work, disabled }: { chatId: string; work: boolean; disabled?: boolean }) {
  const { view } = useLimits(work ? chatId : null, work ? chatId : '');
  const [open, setOpen] = useState(false);
  // A computer with an older Milo does not know this yet.
  if (!work || (onPhone && !view)) return null;
  const choice = view?.setting.choice || 'ask';
  return (
    <>
      <button type="button" className={`composer-plugin-button composer-limits${choice === 'ask' ? '' : ' is-on'}`} aria-haspopup="dialog" disabled={disabled}
        aria-label={`When a limit is reached: ${limitChoiceText[choice].name}`} title={`When a limit is reached: ${limitChoiceText[choice].name}`} onClick={() => setOpen(true)}>
        <LifeBuoy size={14} aria-hidden="true" />
      </button>
      {/* Outside of the message box's own form. */}
      {open && createPortal(<LimitDialog chatId={chatId} close={() => setOpen(false)} />, document.body)}
    </>
  );
}

/** In the conversation: its agent reached its limit, the next one is being looked for, or the first one can go on again. */
export function LimitNotice({ chatId, work, live, beat, said, pick, free = true, otherwise = null }: { chatId: string; work: boolean; live: boolean; beat: string; /** The agent's own words. */ said?: string; /** Shows the free models. */ pick: () => void; /** False where free models cannot answer, as in Side Chat. */ free?: boolean; /** What the conversation shows when no limit is the reason. */ otherwise?: ReactNode }) {
  const { view, error, act } = useLimits(chatId, beat);
  const [open, setOpen] = useState(false);
  if (live) return null;
  if (!view) return <>{otherwise}</>;
  const { limited, switching, back } = view;
  const again = back && (!back.until || Date.parse(back.until) <= Date.now());
  return (
    <>
      {switching ? (
        <ChatNotice tone="info" title={switching} role="status">
          <Button type="button" onClick={() => void act(() => request('limits.cancel', { chatId }))}>Stop</Button>
        </ChatNotice>
      ) : limited ? (
        <ChatNotice tone="error" title={`${limited.who} reached its limit.`} role="alert" limit>
          {said && <p>{said}</p>}
          {limited.until && <p>It can go on {time(limited.until)}.</p>}
          {view.note && <p>{view.note}</p>}
          {!work && <p>In Chat, Milo never changes the model by itself. {free ? 'You can choose a free one.' : 'You can choose another agent.'}</p>}
          <div className="limit-actions">
            {work && view.work && <Button type="button" variant="primary" onClick={() => void act(() => request('limits.go', { chatId }))}>{view.setting.choice === 'agents' ? 'Let the next one go on' : 'Go on with a free model'}</Button>}
            <Button type="button" variant={work ? undefined : 'primary'} onClick={pick}>{work ? 'Choose a model' : free ? 'Show the free models' : 'Choose another agent'}</Button>
            {work && view.work && <Button type="button" onClick={() => setOpen(true)}>When a limit is reached…</Button>}
          </div>
        </ChatNotice>
      ) : otherwise ? otherwise : back && again ? (
        <ChatNotice tone="info" title={`${back.who} can go on again.`} role="status">
          <p>It worked here before it reached its limit. Going back sends nothing.</p>
          <div className="limit-actions">
            <Button type="button" variant="primary" onClick={() => void act(() => request('limits.back', { chatId, stay: false }))}>Go back to {back.who}</Button>
            <Button type="button" onClick={() => void act(() => request('limits.back', { chatId, stay: true }))}>Stay here</Button>
          </div>
        </ChatNotice>
      ) : null}
      {error && <p className="history-error" role="alert">{error}</p>}
      {open && createPortal(<LimitDialog chatId={chatId} close={() => setOpen(false)} />, document.body)}
    </>
  );
}

/** Settings → AI & Agents: how it starts in new conversations. */
export function LimitSettings() {
  const { view, error, act } = useLimits(null);
  return (
    <SettingsGroup id="work-limits" icon={<Gauge size={20} />} title="When a limit is reached" description="Who goes on in Work when an agent has used up its limit. Each conversation can differ.">
      <div className="limit-dialog">
        {view && <LimitChoices setting={view.setting} helpers={view.helpers} change={(setting) => void act(() => request('limits.set', { chatId: null, setting }), { setting })} />}
        <Promises />
        <p className="muted">In Chat, Milo never changes the model by itself.</p>
        {error && <p className="inline-error" role="alert">{error}</p>}
      </div>
    </SettingsGroup>
  );
}
