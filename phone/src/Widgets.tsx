import { ArrowDown, ArrowUp, Folder, LayoutGrid, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { moved, WIDGETS, type HomeWidget } from '../../src/shared/home';
import type { ProjectChoice } from '../../src/shared/conversationProject';
import { ABOUT, Agents, Calendar, PlanUsage } from '../../src/renderer/src/components/HomeWidgets';
import { Button, Dialog, IconButton } from '../../src/renderer/src/components/ui';
import { request, useMilo } from '../../src/renderer/src/state';
import { useWatch } from './bridge';
import type { Page } from './pages';

const key = 'milo.phone.widgets';
function saved(): HomeWidget[] {
  try {
    const kinds: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(kinds)) return [...new Set(kinds)].filter((k) => WIDGETS.includes(k)).map((kind) => ({ kind, wide: false }));
  } catch {
    // A damaged preference should not keep the home screen from opening.
  }
  return [];
}

function Contributions() {
  const { value, error } = useWatch('phone.contributions', undefined);
  return value ? <Calendar graph={value} /> : <p className="home-quiet">{error || 'Looking up contributions…'}</p>;
}

function Recent({ go }: { go: (page: Page) => void }) {
  const { data } = useMilo();
  const [choices, setChoices] = useState<ProjectChoice | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    void request('project.choices', undefined).then((next) => live && setChoices(next), (e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, []);
  if (!choices) return <p className="home-quiet">{error || 'Looking for projects…'}</p>;
  const last = new Map(data.projects.map((p) => [p.id, p.updatedAt]));
  for (const c of data.chats) if (c.projectId && c.messageCount && c.updatedAt > (last.get(c.projectId) || '')) last.set(c.projectId, c.updatedAt);
  const projects = [...choices.projects].sort((a, b) => (last.get(b.id) || '').localeCompare(last.get(a.id) || ''));
  const recent = [...projects, ...choices.folders].slice(0, 4);
  return recent.length ? (
    <ul className="home-rows">
      {recent.map((p) => (
        <li key={p.path}>
          <button type="button" disabled={!p.available} onClick={() => go({ page: 'files', project: { path: p.path, name: p.name }, path: '' })}>
            <Folder size={20} /><span><strong>{p.name}</strong><small>{p.available ? 'Open files' : 'Folder unavailable'}</small></span>
          </button>
        </li>
      ))}
    </ul>
  ) : <p className="home-quiet">Open a project folder on your computer to see it here.</p>;
}

export function Widgets({ go, open, connected }: { go: (page: Page) => void; open: (id: string) => void; connected: boolean }) {
  const [items, setItems] = useState(saved);
  const [editing, setEditing] = useState(false);
  function change(next: HomeWidget[]) {
    setItems(next);
    localStorage.setItem(key, JSON.stringify(next.map((w) => w.kind)));
  }
  const add = WIDGETS.filter((kind) => !items.some((w) => w.kind === kind));
  return (
    <section className="phone-widgets" aria-label="Home widgets">
      <Button onClick={() => setEditing(true)}><LayoutGrid size={16} />{items.length ? 'Arrange widgets' : 'Add widgets'}</Button>
      {items.map(({ kind }) => (
        <article className="home-widget" key={kind}>
          <header>{ABOUT[kind].icon}<h3>{ABOUT[kind].name}</h3></header>
          <div className="home-widget-body">
            {!connected ? <p className="home-quiet">Waiting for your computer.</p>
              : kind === 'github' ? <Contributions />
              : kind === 'usage' ? <PlanUsage />
              : kind === 'agents' ? <Agents open={open} />
              : <Recent go={go} />}
          </div>
        </article>
      ))}
      {editing && (
        <Dialog title="Home widgets" close={() => setEditing(false)}>
          <div className="phone-arrange">
            {items.map(({ kind }, i) => {
              const { name, icon } = ABOUT[kind];
              return (
                <div key={kind}>
                  {icon}<strong>{name}</strong>
                  <IconButton label={`Move ${name} up`} disabled={!i} onClick={() => change(moved(items, kind, i - 1))}><ArrowUp size={18} /></IconButton>
                  <IconButton label={`Move ${name} down`} disabled={i === items.length - 1} onClick={() => change(moved(items, kind, i + 1))}><ArrowDown size={18} /></IconButton>
                  <IconButton label={`Remove ${name}`} onClick={() => change(items.filter((w) => w.kind !== kind))}><X size={18} /></IconButton>
                </div>
              );
            })}
            {add.map((kind) => <Button key={kind} onClick={() => change([...items, { kind, wide: false }])}>{ABOUT[kind].icon} Add {ABOUT[kind].name}</Button>)}
            <Button variant="primary" onClick={() => setEditing(false)}>Done</Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
