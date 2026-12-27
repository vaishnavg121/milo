import { Briefcase, CircleArrowUp, Laptop as LaptopIcon, MessageCircle, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ChatKind, ListedChat } from '../../src/shared/contracts';
import type { PhoneWork } from '../../src/shared/phone';
import { AgentLogo } from '../../src/renderer/src/components/AgentLogo';
import { ChatKindIcon, ChatKindSelect, KIND, ofKind, type ChatFilter } from '../../src/renderer/src/components/ChatKind';
import { Button } from '../../src/renderer/src/components/ui';
import { Milo } from '../../src/renderer/src/mascot/Milo';
import { request, useMilo } from '../../src/renderer/src/state';
import type { Page } from './App';
import { usePlace, useWatch } from './bridge';
import { useUpdate } from './update';

const STATE: Record<PhoneWork['state'], string> = { working: 'Working', asks: 'Needs you', waiting: 'Waiting', paused: 'Paused' };
/** Shown at once; the rest comes with a tap, so that a long history opens as fast as a short one. */
const FIRST = 60;

function dayOf(value: string) {
  const start = new Date().setHours(0, 0, 0, 0);
  const delta = Math.round((start - new Date(value).setHours(0, 0, 0, 0)) / 86_400_000);
  return delta <= 0 ? 'Today' : delta === 1 ? 'Yesterday' : delta < 7 ? 'Previous 7 days' : 'Older';
}

export function Home({ go }: { go: (page: Page) => void }) {
  const { data, attempt, refresh } = useMilo();
  const { host, link } = usePlace();
  const newer = useUpdate();
  const { value: working } = useWatch('phone.working', undefined);
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const ready = link.at === 'ready';
  const needle = query.trim().toLowerCase();
  const found = useMemo(
    () => data.chats.filter(ofKind(filter)).filter((c) => c.title.toLowerCase().includes(needle)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [data.chats, filter, needle],
  );
  const pinned = found.filter((c) => c.pinned);
  const recent = found.filter((c) => !c.pinned);
  const shown = all ? recent : recent.slice(0, FIRST);
  // Whoever needs the user comes first.
  const people = [...(working || [])].sort((a, b) => Number(b.state === 'asks') - Number(a.state === 'asks'));

  const begin = (kind: ChatKind) => {
    if (busy) return;
    setBusy(true);
    void attempt(async () => {
      const chat = await request('chat.create', { draft: true, fresh: true });
      if (kind !== 'chat') await request('chat.mode', { id: chat.id, mode: 'work' });
      if (kind === 'milo') await request('auto.open', { chatId: chat.id, open: true });
      await refresh();
      go({ page: 'chat', id: chat.id });
    }).finally(() => setBusy(false));
  };
  const row = (chat: ListedChat) => (
    <button key={chat.id} type="button" className="recent-item" aria-label={`${chat.title}, ${KIND[chat.kind].name}`} onClick={() => go({ page: 'chat', id: chat.id })}>
      <ChatKindIcon kind={chat.kind} size={17} />
      <span>{chat.title}</span>
    </button>
  );
  return (
    <div className="phone-home sidebar">
      <header className="phone-top">
        <Milo face size={2} />
        <span className="wordmark">Milo</span>
        <button type="button" className={`phone-host${ready ? ' is-on' : ''}`} aria-label={`${host?.name}: ${ready ? 'connected' : 'not connected'}`} onClick={() => go({ page: 'laptop' })}>
          <LaptopIcon size={15} aria-hidden="true" /> <span>{host?.name}</span>
        </button>
      </header>
      <main className="phone-scroll">
        <section className="phone-hello">
          <Milo size={6} move={people.some((p) => p.state === 'asks') ? 'ask' : people.some((p) => p.state === 'working') ? 'build' : 'idle'} />
          <h1>Build with Milo</h1>
          {newer.state !== 'none' && (
            <Button className="phone-newer" onClick={() => go({ page: 'laptop' })}><CircleArrowUp size={18} aria-hidden="true" /> {newer.state === 'downloading' ? 'Updating Milo' : 'Update Milo'}</Button>
          )}
          <div className="phone-new" role="group" aria-label="Start something new">
            <Button disabled={!ready || busy} onClick={() => begin('chat')}><MessageCircle size={18} aria-hidden="true" /> Chat</Button>
            <Button disabled={!ready || busy} onClick={() => begin('work')}><Briefcase size={18} aria-hidden="true" /> Work</Button>
            <Button variant="primary" disabled={!ready || busy} onClick={() => begin('milo')}><ChatKindIcon kind="milo" size={18} /> Milo</Button>
          </div>
        </section>
        {people.length > 0 && (
          <section className="phone-working" aria-label="Working now">
            <h2 className="sidebar-label">Right now</h2>
            {people.map((p) => (
              <button type="button" key={p.chatId} className={`agent-card phone-work is-${p.state}`} onClick={() => go({ page: 'chat', id: p.chatId })}>
                {p.runtime === 'milo' ? <span className="agent-logo"><Milo face size={2} /></span> : <AgentLogo runtime={p.runtime} model={p.who} size={36} busy={p.state === 'working'} />}
                <span>
                  <strong>{p.title}</strong>
                  <small>{p.runtime === 'milo' ? '' : `${p.who}: `}{p.doing}</small>
                </span>
                <b>{STATE[p.state]}</b>
              </button>
            ))}
          </section>
        )}
        <section className="phone-chats" aria-label="Conversations">
          <div className="phone-find">
            <label className="phone-search">
              <Search size={16} aria-hidden="true" />
              <input type="search" aria-label="Search conversations" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <ChatKindSelect chats={data.chats} value={filter} change={setFilter} />
          </div>
          {pinned.length > 0 && <h2 className="sidebar-label">Pinned</h2>}
          {pinned.map(row)}
          {shown.map((chat, i) => (
            <div key={chat.id}>
              {(!i || dayOf(shown[i - 1].updatedAt) !== dayOf(chat.updatedAt)) && <h2 className="sidebar-label">{dayOf(chat.updatedAt)}</h2>}
              {row(chat)}
            </div>
          ))}
          {recent.length > shown.length && <Button onClick={() => setAll(true)}>Show {recent.length - shown.length} more</Button>}
          {!found.length && <p className="sidebar-hint">{!ready ? 'Your conversations appear here once your computer answers.' : needle ? `Nothing matches “${query.trim()}”.` : filter === 'all' ? 'Your conversations appear here.' : KIND[filter].none}</p>}
        </section>
      </main>
    </div>
  );
}
