import { useEffect, useState } from 'react';
import { CircleArrowUp } from 'lucide-react';
import type { CodingRuntime } from '../../src/shared/antigravity';
import type { PhoneWork } from '../../src/shared/phone';
import { AgentLogo } from '../../src/renderer/src/components/AgentLogo';
import { FreeNotices } from '../../src/renderer/src/components/FreeNotices';
import { Button } from '../../src/renderer/src/components/ui';
import { Milo } from '../../src/renderer/src/mascot/Milo';
import { request, useMilo } from '../../src/renderer/src/state';
import { ConnectButton } from './Away';
import { MenuButton } from './Bar';
import { ask, usePlace, useWatch } from './bridge';
import { WHY } from './Connect';
import type { Page } from './pages';
import { Widgets } from './Widgets';
import { useUpdate } from './update';

export const draftOf = (id: string) => `milo.draft/${id}`;
export const LAST_AGENT = 'milo.agent';
/**
 * A conversation without a message, which the computer keeps out of every list. This phone goes on with the same one
 * until something is sent, so that opening the app again and again does not leave empty ones behind.
 */
export async function unsent(key: string, milo: boolean, listed: { id: string }[]) {
  const kept = localStorage.getItem(key);
  if (kept && !listed.some((c) => c.id === kept)) {
    const chat = await ask('phone.chat', { chatId: kept, most: 1 }).catch(() => null);
    if (chat && !chat.messages.length && (chat.kind === 'milo') === milo) return kept;
  }
  const { id } = await request('chat.create', { draft: true, fresh: true });
  localStorage.setItem(key, id);
  // What was written while the computer was away moves along.
  const draft = kept && kept !== id && localStorage.getItem(draftOf(kept));
  if (draft && !listed.some((c) => c.id === kept)) {
    localStorage.setItem(draftOf(id), draft);
    localStorage.removeItem(draftOf(kept));
  }
  // Goes on with the agent that this phone used last. If that one is gone, the computer's own choice stays.
  const last = localStorage.getItem(LAST_AGENT) as CodingRuntime | null;
  if (last && !milo) await ask('phone.switch', { chatId: id, runtime: last }).catch(() => {});
  return id;
}
export function useUnsent(key: string, milo: boolean, computer: boolean, wanted: boolean) {
  const { data } = useMilo();
  // The one from last time is there at once. Whether it is still empty turns out when the computer answers.
  const [id, setId] = useState(() => localStorage.getItem(key));
  const [sure, setSure] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!wanted || sure) return;
    let on = true;
    setError('');
    void unsent(key, milo, data.chats).then((made) => on && (setId(made), setSure(true)), (e: Error) => on && setError(e.message));
    return () => void (on = false);
  }, [wanted, sure]);
  // It became something else in the meantime: a message was sent on the computer, or it turned into a Milo project.
  useEffect(() => {
    if (wanted && id && data.chats.some((c) => c.id === id)) setSure(false);
  }, [wanted]);
  return {
    id: computer ? id : null, error,
    used: () => {
      localStorage.removeItem(key);
      setId(null);
      setSure(false);
    },
  };
}

/** The computer this phone belongs to, on every first page. */
export function Host({ go }: { go: (page: Page) => void }) {
  const { host, link } = usePlace();
  const ready = link.at === 'ready';
  return (
    <button type="button" className={`phone-host${ready ? ' is-on' : ''}`} aria-label={host ? `${host.name}: ${ready ? 'connected' : 'not connected'}` : 'No computer connected'} onClick={() => go({ page: 'settings' })}>
      <i aria-hidden="true" /> <span>{host?.name || 'Not connected'}</span>
    </button>
  );
}
export function UpdateButton({ go }: { go: (page: Page) => void }) {
  const newer = useUpdate();
  if (newer.state === 'none') return null;
  return <Button className="phone-newer" onClick={() => go({ page: 'settings' })}><CircleArrowUp size={18} aria-hidden="true" /> {newer.state === 'downloading' ? 'Updating Milo' : 'Update Milo'}</Button>;
}

const STATE: Record<PhoneWork['state'], string> = { working: 'Working', asks: 'Needs you', waiting: 'Waiting', paused: 'Paused' };
export function WorkCard({ work: p, open }: { work: PhoneWork; open: (id: string) => void }) {
  const { data } = useMilo();
  const updated = data.chats.find((c) => c.id === p.chatId)?.updatedAt;
  return (
    <button type="button" className={`phone-work is-${p.state}`} onClick={() => open(p.chatId)}>
      {p.runtime === 'milo' ? <span className="agent-logo"><Milo face size={2} /></span> : <AgentLogo runtime={p.runtime} model={p.who} size={36} busy={p.state === 'working'} />}
      <span>
        <strong>{p.title}</strong>
        {updated && <time dateTime={updated}>{new Date(updated).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</time>}
        <small>{p.runtime === 'milo' ? '' : `${p.who}: `}{p.doing}</small>
      </span>
      <b>{STATE[p.state]}</b>
    </button>
  );
}
export function Home({ menu, open, go, connect }: { menu: () => void; open: (id: string) => void; go: (page: Page) => void; connect: () => void }) {
  const { host, link } = usePlace();
  const { value } = useWatch('phone.working', undefined);
  const work = link.at === 'ready' ? value || [] : [];
  const needs = work.filter((w) => w.state === 'asks');
  const projects = work.filter((w) => w.state !== 'asks' && (w.kind === 'milo' || w.state === 'working'));
  const group = (title: string, cards: PhoneWork[]) => cards.length > 0 && (
    <section className="phone-working" aria-label={title}>
      <h2 className="sidebar-label">{title}</h2>
      {cards.map((w) => <WorkCard key={w.chatId} work={w} open={open} />)}
    </section>
  );
  return (
    <div className="phone-page">
      <header className="phone-top">
        <MenuButton open={menu} />
        <h1>Home</h1>
        <Host go={go} />
      </header>
      <main className="phone-scroll phone-list">
        <UpdateButton go={go} />
        {!host && <ConnectButton connect={connect} />}
        {link.at === 'ready' && <FreeNotices onPhone />}
        {group('Needs you', needs)}
        {group('In progress', projects)}
        {host && <Widgets open={open} go={go} connected={link.at === 'ready'} />}
        {host && link.at === 'ready' && value && !needs.length && !projects.length && (
          <section className="phone-hello home-empty">
            <Milo size={6} />
            <h2>All caught up</h2>
            <Button onClick={() => go({ page: 'milo' })}>See Milo projects</Button>
          </section>
        )}
      </main>
    </div>
  );
}

/** The first page while there is no conversation to show: before a computer is connected, or before it answered the first time. */
export function Start({ menu, go, error, connect }: { menu: () => void; go: (page: Page) => void; error: string; connect: () => void }) {
  const { host, removed } = usePlace();
  return (
    <div className="phone-page">
      <header className="phone-top">
        <MenuButton open={menu} />
        <h1>Milo</h1>
        <Host go={go} />
      </header>
      <main className="phone-scroll phone-hello">
        <Milo size={7} />
        <h2>Build with Milo</h2>
        {!host && <p>{removed ? WHY.unknown : 'Talk to your agents and steer your projects from here. Everything runs on your computer.'}</p>}
        {!host && <ConnectButton connect={connect} />}
        <UpdateButton go={go} />
        {error && <p className="inline-error" role="alert">{error}</p>}
      </main>
    </div>
  );
}
