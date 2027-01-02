import { sure } from './Asks';
import { BookOpen, Folder, Pencil, RotateCcw, Pin, PinOff, Trash2, UserRound } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { ABOUT_MOST, MEMORY_LABEL, PAST_LABEL, memoryLine, type MainChange, type MemoryKind, type MemoryPage, type MemoryProposal, type PastLine, type ProjectMemoryChange, type UserMemoryChange } from '../../../shared/projectMemory';
import { request, useMilo } from '../state';
import { NotebookSection } from './NotebookSection';
import { RecipesSection } from './RecipesSection';
import { VaultSettings } from './VaultSettings';
import { Button } from './ui';
import { SettingsGroup, SettingsRow } from './SettingsControls';

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** One remembered line: read, change or forget it. */
export function MemoryLine({ text, about, edit, remove, value = text, extra, max = 400, name = text.slice(0, 40) }: { text: string; about?: string; value?: string; edit?: (text: string) => void; remove?: () => void; extra?: ReactNode; max?: number; /** What its buttons are called after. */ name?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== null && edit)
    return (
      <li>
        <form
          className="memory-form"
          onSubmit={(e) => {
            e.preventDefault();
            edit(draft);
            setDraft(null);
          }}
        >
          <input autoFocus aria-label="Change this line" maxLength={max} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <Button type="submit" disabled={!draft.trim()}>Save</Button>
          <Button type="button" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
        </form>
      </li>
    );
  return (
    <li>
      <span className="memory-text">
        {text}
        {about && <small className="muted">{about}</small>}
      </span>
      <span className="memory-tools">
        {extra}
        {edit && <Button type="button" variant="ghost" aria-label={`Change: ${name}`} title="Change" onClick={() => setDraft(value)}><Pencil size={16} aria-hidden="true" /></Button>}
        {remove && <Button type="button" variant="ghost" aria-label={`Forget: ${name}`} title="Forget" onClick={remove}><Trash2 size={16} aria-hidden="true" /></Button>}
      </span>
    </li>
  );
}
function Add({ label, placeholder, button, max, add }: { label: string; placeholder: string; button: string; max: number; add: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState('');
  return (
    <form
      className="memory-form"
      onSubmit={(e) => {
        e.preventDefault();
        void add(text).then((ok) => ok && setText(''));
      }}
    >
      <input aria-label={label} placeholder={placeholder} maxLength={max} value={text} onChange={(e) => setText(e.target.value)} />
      <Button type="submit" disabled={!text.trim()}>{button}</Button>
    </form>
  );
}
function Suggestions({ all, answer }: { all: MemoryProposal[]; answer: (id: string, yes: boolean) => void }) {
  if (!all.length) return null;
  return (
    <div className="memory-part">
      <h3>Suggested</h3>
      <ul className="memory-lines">
        {all.map((p) => (
          <li key={p.id}>
            <span className="memory-text">{p.text}<small className="muted">{p.by}, {new Date(p.at).toLocaleDateString()}</small></span>
            <span className="memory-tools">
              <Button type="button" variant="primary" onClick={() => answer(p.id, true)}>Remember it</Button>
              <Button type="button" onClick={() => answer(p.id, false)}>No</Button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Lines that agents no longer get. They stay until the user deletes them. */
function Past({ all, restore, drop }: { all: PastLine[]; restore: (id: string) => void; drop: (id: string) => void }) {
  const [search, setSearch] = useState('');
  if (!all.length) return null;
  const wanted = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all.filter((p) => wanted.every((w) => memoryLine(p.line).toLowerCase().includes(w)));
  return (
    <details className="notebook-conversation">
      <summary>Tidied out ({all.length >= 100 ? 'the last 100' : all.length})</summary>
      <p className="muted">Agents do not get these by themselves any more. Nothing is deleted until you do it.</p>
      {all.length > 8 && <input className="memory-search" type="search" aria-label="Search what was tidied out" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />}
      <ul className="memory-lines">
        {shown.map((p) => (
          <MemoryLine
            key={p.id}
            text={memoryLine(p.line)}
            about={`${PAST_LABEL[p.why]}, ${new Date(p.gone).toLocaleDateString()}`}
            remove={() => drop(p.id)}
            extra={<Button type="button" variant="ghost" aria-label={`Bring back: ${memoryLine(p.line).slice(0, 40)}`} title="Bring back" onClick={() => restore(p.id)}><RotateCcw size={16} aria-hidden="true" /></Button>}
          />
        ))}
      </ul>
    </details>
  );
}
const pin = (text: string, pinned: boolean | undefined, change: () => void) => (
  <Button type="button" variant="ghost" aria-pressed={Boolean(pinned)} aria-label={`${pinned ? 'Unpin' : 'Pin'}: ${text.slice(0, 40)}`} title={pinned ? 'Unpin' : 'Pin'} onClick={change}>
    {pinned ? <PinOff size={16} aria-hidden="true" /> : <Pin size={16} aria-hidden="true" />}
  </Button>
);

/** Settings → Memory: what the user wrote about themselves, and what Milo keeps for each project. */
export function MemorySettings() {
  const { notify } = useMilo();
  const [page, setPage] = useState<MemoryPage | null>(null);
  const [about, setAbout] = useState<string | null>(null);
  useEffect(() => {
    void request('memory.page', undefined).then(setPage).catch((e: Error) => notify(e.message));
  }, []);
  const act = (work: Promise<MemoryPage>) =>
    work.then((next) => (setPage(next), true)).catch((e: Error) => (notify(e.message), false));
  const user = (change: UserMemoryChange) => act(request('memory.user', change));
  const main = (change: MainChange) => act(request('memory.main', change));
  if (!page) return null;
  const me = page.user;
  const known = me.lines.length + (me.about ? 1 : 0);
  // Those with something in them first; the order of the rest stays.
  const projects = [...page.projects].sort((a, b) => Number(Boolean(b.entries.length + b.rules.length)) - Number(Boolean(a.entries.length + a.rules.length)));
  return (
    <div>
      <h3 className="page-list-title">Main notebook</h3>
      <SettingsGroup
        icon={<UserRound size={20} />}
        title="About you"
        id="memory-user"
        description="Every agent gets this at the start of a conversation, in every project."
        status={me.proposals.length ? `${count(me.proposals.length, 'suggestion')} to look at` : !me.enabled ? 'Off' : known ? 'In use in every project' : 'Tell Milo about yourself and how you like things done'}
      >
        <SettingsRow title="Use it in conversations" description="Off: agents hear nothing about you and suggest nothing.">
          <input role="switch" type="checkbox" aria-label="Use what Milo knows about you" checked={me.enabled} onChange={(e) => void user({ action: 'enable', enabled: e.target.checked })} />
        </SettingsRow>
        <div className="memory-part">
          <h3>In your words</h3>
          <textarea
            aria-label="About you"
            maxLength={ABOUT_MOST}
            placeholder="For example: I study computer science. Explain things simply. I like calm, uncluttered designs."
            value={about ?? me.about}
            onChange={(e) => setAbout(e.target.value)}
          />
          <div className="memory-actions">
            <Button
              type="button"
              variant="primary"
              disabled={about === null || about === me.about}
              onClick={() => void user({ action: 'about', text: about || '' }).then((ok) => {
                if (!ok) return;
                setAbout(null);
                notify('Saved.');
              })}
            >
              Save
            </Button>
            <small className="muted">Do not write passwords or keys here. It goes to the service of the agent you use.</small>
          </div>
        </div>
        <Suggestions all={me.proposals} answer={(id, yes) => void user({ action: 'answer', id, yes })} />
        <div className="memory-part">
          <h3>Also remembered</h3>
          <p className="muted">Agents suggest lines here. None is kept without your yes.</p>
          <ul className="memory-lines">
            {me.lines.map((l) => (
              <MemoryLine key={l.id} text={l.text} about={l.by === 'You' ? undefined : `Suggested by ${l.by}`} edit={(text) => void user({ action: 'edit', id: l.id, text })} remove={() => void user({ action: 'remove', id: l.id })} />
            ))}
          </ul>
          <Add label="New line about you" placeholder="For example: my weeks start on Monday" button="Add" max={400} add={(text) => user({ action: 'add', text })} />
        </div>
      </SettingsGroup>
      <SettingsGroup
        icon={<BookOpen size={20} />}
        title="Useful in every project"
        id="memory-main"
        description="Agents add to it after a run when something helps beyond one project. Each agent gets the lines that fit its task."
        status={page.main.lines.length ? `${count(page.main.lines.length, 'line')} remembered` : 'Fills itself while you work'}
      >
        <section className="memory-part" aria-label="Useful in every project">
          <h3>What helps everywhere</h3>
          <p className="muted">Pinned lines always go along.</p>
          <ul className="memory-lines">
            {[...page.main.lines].reverse().map((l) => (
              <MemoryLine
                key={l.id}
                text={l.text}
                about={[l.by === 'You' ? 'Added by you' : l.by, l.project && `from ${l.project}`, new Date(l.at).toLocaleDateString()].filter(Boolean).join(', ')}
                edit={(text) => void main({ action: 'edit', id: l.id, text })}
                remove={() => void main({ action: 'remove', id: l.id })}
                extra={pin(l.text, l.pinned, () => void main({ action: 'pin', id: l.id, pinned: !l.pinned }))}
              />
            ))}
          </ul>
          <Add label="New line for every project" placeholder="For example: this computer has no Docker" button="Add" max={400} add={(text) => main({ action: 'add', text })} />
        </section>
        {page.main.projects.length > 0 && (
          <section className="memory-part" aria-label="Your projects">
            <h3>Your projects at a glance</h3>
            <p className="muted">Agents get this in a conversation without a project, or when you ask about your projects.</p>
            <ul className="memory-lines">
              {page.main.projects.map((p) => (
                <li key={p.id}>
                  <span className="memory-text">{p.name}<small className="muted">{[p.about.replace(/\.$/, ''), p.state].filter(Boolean).join('. Now: ')}</small></span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Past all={page.main.past} restore={(id) => void main({ action: 'restore', id })} drop={(id) => void main({ action: 'drop', id })} />
      </SettingsGroup>
      <RecipesSection />
      <VaultSettings />
      <h3 className="page-list-title" id="memory-projects" tabIndex={-1}>Projects</h3>
      <SettingsRow title="Remember what agents learn" description="For each project, and for all of them. Kept on this computer.">
        <input role="switch" type="checkbox" aria-label="Remember what agents learn about projects" checked={page.enabled} onChange={(e) => void act(request('memory.configure', { enabled: e.target.checked }))} />
      </SettingsRow>
      {!projects.length && <p className="muted group-description">Nothing yet. A project appears here once an agent works in it.</p>}
      {projects.map((p) => {
        const change = (c: ProjectMemoryChange) => act(request('memory.project', { project: p.id, change: c }));
        return (
          <SettingsGroup
            key={p.id}
            id={`memory-${p.id}`}
            icon={<Folder size={20} />}
            title={p.name}
            description={p.folder}
            status={p.proposals.length ? `${count(p.proposals.length, 'suggestion')} to look at` : p.entries.length || p.rules.length ? [p.entries.length && `${count(p.entries.length, 'line')} remembered`, p.rules.length && count(p.rules.length, 'rule')].filter(Boolean).join(', ') : 'Nothing yet'}
          >
            <SettingsRow title="Share with your other projects" description="When you name this project somewhere else, its lines may help there. Off: this memory stays here, and nothing from other projects comes in.">
              <input role="switch" type="checkbox" aria-label={`Share the memory of ${p.name}`} checked={p.shared} onChange={(e) => void change({ action: 'share', shared: e.target.checked })} />
            </SettingsRow>
            <Suggestions all={p.proposals} answer={(id, yes) => void change({ action: 'answer', id, yes })} />
            <section className="memory-part" aria-label="Your rules">
              <h3>Your rules</h3>
              <p className="muted">Every agent in this project has to follow them.</p>
              <ul className="memory-lines">{p.rules.map((r) => <MemoryLine key={r.id} text={r.text} remove={() => void change({ action: 'rule-remove', id: r.id })} />)}</ul>
              <Add label="New rule" placeholder="For example: never edit generated/ by hand" button="Add rule" max={500} add={(text) => change({ action: 'rule-add', text })} />
            </section>
            <section className="memory-part" aria-label="What agents remember">
              <h3>What agents remember</h3>
              <p className="muted">Each agent gets the lines that fit its task. Pinned lines always go along.</p>
              {(Object.keys(MEMORY_LABEL) as MemoryKind[]).map((k) => [k, p.entries.filter((e) => e.kind === k)] as const).filter(([, all]) => all.length).map(([k, all]) => (
                <div key={k}>
                  <h4>{MEMORY_LABEL[k]}</h4>
                  <ul className="memory-lines">
                    {all.map((e) => (
                      <MemoryLine
                        key={e.id}
                        text={memoryLine(e)}
                        value={e.text}
                        about={`${e.by}, ${new Date(e.at).toLocaleDateString()}${e.edited ? ', changed by you' : ''}${e.vault ? ', from a conversation with notes of your vault' : ''}`}
                        edit={(text) => void change({ action: 'edit', id: e.id, text })}
                        remove={() => void change({ action: 'remove', id: e.id })}
                        extra={pin(memoryLine(e), e.pinned, () => void change({ action: 'pin', id: e.id, pinned: !e.pinned }))}
                      />
                    ))}
                  </ul>
                </div>
              ))}
              {p.entries.length > 0 ? (
                <Button type="button" data-tone="destructive" onClick={async () => void ((await sure(`Forget everything agents remember about ${p.name}?`, 'Forget it', 'Your rules stay.')) && change({ action: 'clear' }))}>Forget everything</Button>
              ) : <p className="muted">Nothing yet.</p>}
              <Past all={p.past} restore={(id) => void change({ action: 'restore', id })} drop={(id) => void change({ action: 'drop', id })} />
            </section>
            <NotebookSection project={p.id} />
          </SettingsGroup>
        );
      })}
    </div>
  );
}
