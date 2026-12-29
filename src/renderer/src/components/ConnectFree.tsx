import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CircleCheck, CircleX, ExternalLink, KeyRound, LoaderCircle } from 'lucide-react';
import { ONLINE_SOURCES, type FreeView, type OnlineSource } from '../../../shared/freeSources';
import { readKeys, shortKey, type FoundKey } from '../../../shared/freeKeys';
import { PRIVACY, privacyOf } from '../../../shared/workModels';
import { useAgent } from '../agentState';
import { request } from '../state';
import { KeyEnds } from './KeyEnds';
import { Button, Dialog } from './ui';

const ALSO = {
  media: 'Connected. Agents can also make pictures and speak texts with it, and it can write down what you say: see Voice typing in the settings.',
  pictures: 'Connected. Agents can also make pictures with it, but not for private projects.',
  video: 'Connected. Agents can also make short videos with it, but not for private projects.',
  voice: 'Connected. It can also write down what you say: see Voice typing in the settings.',
};
type At = { state: 'waits' | 'connected' | 'refused' | 'account' | 'failed'; words?: string };
const ON_PLAN = ONLINE_SOURCES.filter((s) => s.free === 'plan');
const listed = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/**
 * All services with free models in one place, one after another: their key pages open from here, every key goes into one
 * box, and Milo sorts, tries and hands them on. A key is held only until OpenCode has it, and is never shown again.
 */
export function ConnectFree({ view, setView, close }: { view: FreeView; setView: (v: FreeView) => void; close: () => void }) {
  const { state, workspace, run } = useAgent();
  const [at, setAt] = useState<Record<string, At>>({});
  const [skipped, setSkipped] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [notes, setNotes] = useState<string[]>([]);
  /** Keys that wait for the user's word: which service, or which account. */
  const [asks, setAsks] = useState<string[]>([]);
  const [cloud, setCloud] = useState<string | null>(null);
  const [account, setAccount] = useState('');
  const [working, setWorking] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const live = useRef(true);
  const waitsForSignIn = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      if (waitsForSignIn.current) void request('free.signInCancel', {}).catch(() => {});
    };
  }, []);

  const ready = Boolean(workspace && state && ['ready', 'setup-required'].includes(state.phase));
  // OpenCode keeps the keys, so it has to run. Milo starts it without a further click.
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState('');
  const start = () => {
    setStarting(true);
    setProblem('');
    void (async () => {
      const id = workspace?.id || (await request('workspace.open', {}))?.activeId;
      if (!id) throw Error('Choose a folder first, so that OpenCode can start.');
      const next = await run(() => request('agent.connect', { workspaceId: id }));
      if (!next || !['ready', 'setup-required'].includes(next.phase)) throw Error(next?.error || 'OpenCode did not start.');
    })()
      .catch((e: Error) => live.current && setProblem(e.message))
      .finally(() => live.current && setStarting(false));
  };
  useEffect(() => { if (!ready) start(); }, []);

  const connected = (id: string) => at[id]?.state === 'connected' || (!at[id] && Boolean(ready && state!.catalogue.providers.find((p) => p.id === id)?.auth === 'configured'));
  const left = ONLINE_SOURCES.filter((s) => !connected(s.id) && !skipped.includes(s.id));
  const next = left[0];
  const mark = (id: string, now: At) => live.current && setAt((all) => ({ ...all, [id]: now }));

  const told = (id: string, r: { state: 'connected' | 'refused' | 'account'; sure: boolean; also?: keyof typeof ALSO; view: FreeView }, key?: string) => {
    if (r.view) setView(r.view);
    if (r.state === 'account') setCloud(key ?? null);
    mark(id, r.state === 'connected' ? { state: 'connected', words: r.sure ? r.also && ALSO[r.also] : 'Milo could not try the key, so the first message will show whether it works.' }
      : r.state === 'refused' ? { state: 'refused', words: 'The service does not know this key, so Milo did not keep it. Copy it again, or make a new one.' }
      : { state: 'account', words: 'This key also needs the number of your Cloudflare account.' });
  };
  async function connect(keys: FoundKey[]) {
    setWorking(true);
    for (const k of keys) mark(k.service, { state: 'waits', words: 'Trying the key…' });
    // One after another: some of them start OpenCode again.
    for (const k of keys)
      try {
        told(k.service, await request('free.connect', { workspaceId: workspace!.id, service: k.service, key: k.key, ...(k.account ? { account: k.account } : {}) }), k.key);
      } catch (e) {
        mark(k.service, { state: 'failed', words: (e as Error).message });
      }
    if (live.current) setWorking(false);
  }
  function take(pasted: string) {
    const found = readKeys(pasted);
    const none = !found.keys.length && !found.unknown.length && !found.refused.length;
    if (none && found.account && cloud) { const key = cloud; setText(''); setCloud(null); return void connect([{ service: 'cloudflare-workers-ai', key, account: found.account }]); }
    setNotes(none ? ['Milo found no key in that. Paste each key as the service shows it, one on each line.'] : found.refused.map((r) => r.why));
    if (none) return;
    // The box is empty again at once: no key stays on the screen.
    setText('');
    setAsks((old) => [...new Set([...old, ...found.unknown])]);
    if (found.keys.length) void connect(found.keys);
  }
  const signIn = () => {
    setSigningIn(true);
    waitsForSignIn.current = true;
    mark('openrouter', { state: 'waits', words: 'Say yes on OpenRouter’s page in your browser. Milo waits for it here.' });
    void request('free.signIn', { workspaceId: workspace!.id })
      .then((r) => told('openrouter', r))
      .catch((e: Error) => mark('openrouter', { state: 'failed', words: e.message }))
      .finally(() => { waitsForSignIn.current = false; if (live.current) setSigningIn(false); });
  };
  const page = (s: OnlineSource) => void request('free.page', { source: s.id }).catch((e: Error) => mark(s.id, { state: 'failed', words: e.message }));
  const allFree = ON_PLAN.every((s) => view.plans.includes(s.id));
  const plans = async (on: boolean) => {
    try {
      for (const s of ON_PLAN) setView(await request('free.plan', { provider: s.id, on }));
    } catch (e) {
      setNotes([(e as Error).message]);
    }
  };
  const count = ONLINE_SOURCES.filter((s) => connected(s.id)).length;

  // On the page itself: the settings give everything inside them margins of their own.
  return createPortal(
    <Dialog title="Connect all free services" close={close}>
      <div className="connect-free">
        <p>Open the pages one after another, copy a key from each, and paste them here. Milo sees which service a key belongs to, asks that service whether it works, and gives it to OpenCode, which keeps it. You make the accounts yourself, and you can skip any service.</p>
        {!ready && (starting ? <p role="status"><LoaderCircle className="spin" size={15} aria-hidden="true" /> Starting OpenCode, which keeps the keys…</p>
          : <p role="alert" className="inline-error">{problem || 'OpenCode is not running.'} <Button onClick={start}>Try again</Button></p>)}
        <form className="connect-free-box" onSubmit={(e) => (e.preventDefault(), take(text))}>
          <textarea
            aria-label="Your keys" rows={3} autoComplete="off" spellCheck={false} disabled={!ready || working} value={text}
            placeholder="Paste your keys here, one or all at once"
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => { const pasted = e.clipboardData.getData('text'); if (!text.trim() && pasted.trim()) { e.preventDefault(); take(pasted); } }}
          />
          <div className="connect-free-go">
            {next && <Button type="button" variant={text.trim() ? undefined : 'primary'} onClick={() => page(next)}><ExternalLink size={14} aria-hidden="true" /> Open {next.name}’s key page</Button>}
            {text.trim() && <Button type="submit" variant="primary" disabled={!ready || working} aria-busy={working}><KeyRound size={14} aria-hidden="true" /> Connect</Button>}
          </div>
        </form>
        {notes.map((n) => <p key={n} role="alert" className="inline-error">{n}</p>)}
        {asks.map((key) => (
          <label className="connect-free-ask" key={key}>
            <span>Which service is <code>{shortKey(key)}</code> from?</span>
            <select value="" disabled={!ready || working} onChange={(e) => { const service = e.target.value; setAsks((old) => old.filter((k) => k !== key)); if (service !== 'none') void connect([{ service, key }]); }}>
              <option value="" disabled>Choose…</option>
              {ONLINE_SOURCES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              <option value="none">None of these, leave it out</option>
            </select>
          </label>
        ))}
        {cloud && (
          <form className="connect-free-ask" onSubmit={(e) => { e.preventDefault(); const key = cloud; setCloud(null); void connect([{ service: 'cloudflare-workers-ai', key, account: account.trim().toLowerCase() }]); }}>
            <input aria-label="Cloudflare account number" autoComplete="off" spellCheck={false} placeholder="Cloudflare account number, 32 letters and digits" value={account} onChange={(e) => setAccount(e.target.value)} />
            <Button type="submit" variant="primary" disabled={!/^[0-9a-f]{32}$/i.test(account.trim())}>Go on</Button>
          </form>
        )}
        <ul className="connect-free-list" aria-label="Free services">
          {ONLINE_SOURCES.map((s) => {
            const now = at[s.id];
            const done = connected(s.id);
            const skip = !done && skipped.includes(s.id);
            const label = privacyOf(`${s.id}/`);
            return (
              <li key={s.id} className={skip ? 'is-skipped' : undefined} aria-current={next?.id === s.id ? 'step' : undefined}>
                <span className={`connect-free-mark is-${done ? 'done' : now?.state || 'open'}`} aria-hidden="true">
                  {done ? <CircleCheck size={18} /> : now?.state === 'waits' ? <LoaderCircle className="spin" size={18} /> : now && now.state !== 'account' ? <CircleX size={18} /> : <span />}
                </span>
                <div>
                  <h3>{s.name}<span className={`free-label is-${label}`} title={PRIVACY[label].about}>{PRIVACY[label].name}</span></h3>
                  <p role={now ? 'status' : undefined}>{now?.words || (done ? 'Connected' : skip ? 'Skipped' : s.data)}</p>
                  {!done && !skip && <p className="connect-free-steps">{s.steps}</p>}
                  {done && <KeyEnds source={s} view={view} setView={setView} failed={(why) => setNotes([why])} />}
                </div>
                <span className="free-actions">
                  {done && <Button variant="ghost" aria-label={`Get a new key from ${s.name}`} onClick={() => page(s)}><ExternalLink size={14} aria-hidden="true" /> New key</Button>}
                  {!done && !skip && s.id === 'openrouter' && !signingIn && <Button disabled={!ready || working} onClick={signIn}>Sign in</Button>}
                  {!done && !skip && signingIn && s.id === 'openrouter' && <Button onClick={() => void request('free.signInCancel', {}).catch(() => {})}>Stop</Button>}
                  {!done && !skip && !(signingIn && s.id === 'openrouter') && <Button variant="ghost" aria-label={`Get a key from ${s.name}`} onClick={() => page(s)}><ExternalLink size={14} aria-hidden="true" /> Get a key</Button>}
                  {!done && !(signingIn && s.id === 'openrouter') && <Button variant="ghost" aria-label={`${skip ? 'Do not skip' : 'Skip'} ${s.name}`} onClick={() => setSkipped((all) => (skip ? all.filter((x) => x !== s.id) : [...all, s.id]))}>{skip ? 'Undo' : 'Skip'}</Button>}
                </span>
              </li>
            );
          })}
        </ul>
        <label className="free-plan">
          <span className="control-value"><input type="checkbox" role="switch" checked={allFree} onChange={(e) => void plans(e.target.checked)} /></span>
          <span>My keys from {listed(ON_PLAN.map((s) => s.name))} are on their free plans <small>These services also sell. Without your word Milo mode leaves them out, so that nothing can cost you money.</small></span>
        </label>
        <div className="connect-free-end">
          <span role="status">{count} of {ONLINE_SOURCES.length} connected</span>
          <Button variant="primary" onClick={close}>Done</Button>
        </div>
      </div>
    </Dialog>,
    document.body,
  );
}
