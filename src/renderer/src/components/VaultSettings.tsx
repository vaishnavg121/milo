import { sure } from './Asks';
import { ExternalLink, NotebookText, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DiaryView, VaultAnswer, VaultView } from '../../../shared/vault';
import { request, useMilo } from '../state';
import { Button } from './ui';
import { SettingsGroup, SettingsRow } from './SettingsControls';

const count = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : more}`;
const ANSWER: Record<VaultAnswer, string> = { ask: 'Ask me', yes: 'Allowed', no: 'Not allowed' };

const STATE = { written: 'Written', part: 'Partly written', waiting: 'Waiting' } as const;
const dayName = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
/** The diary of the user's conversations: when, by whom, and how the last days went. */
function Diary({ view, act }: { view: DiaryView; act: (work: Promise<VaultView>) => void }) {
  const set = (change: { on?: boolean; time?: string; writer?: DiaryView['writer']; there?: boolean }) => act(request('vault.diary', change));
  return (
    <section className="memory-part" aria-label="Diary">
      <SettingsRow title="Diary of your conversations" description="Every night Milo saves a copy of each conversation, and free models sort what happened into pages by topic, with a short diary for each month that leads there. If the computer was off or no model had room, it is made up for later. Your own words and ticks on a page stay.">
        <input role="switch" type="checkbox" aria-label="Write a diary into the vault" checked={view.on} onChange={(e) => set({ on: e.target.checked })} />
      </SettingsRow>
      {view.on && (
        <>
          <SettingsRow title="Time" description="Milo must be running then, or it writes at the next start.">
            <input type="time" aria-label="Time of the diary" key={view.time} defaultValue={view.time} onBlur={(e) => e.target.value && e.target.value !== view.time && set({ time: e.target.value })} />
          </SettingsRow>
          <SettingsRow title="Who writes" description="Services that may learn from your conversations never get them.">
            <select aria-label="Who writes the diary" value={view.writer} onChange={(e) => set({ writer: e.target.value as DiaryView['writer'] })}>
              <option value="free">Free models that don’t learn from it</option>
              <option value="here">Only models on this computer</option>
            </select>
          </SettingsRow>
          {view.imported !== 'none' && (
            <SettingsRow title="Go on in your imported notes" description={view.imported === 'changing' ? 'Your imported notes are still being changed to the new form. After that you can switch this on.' : 'Milo then adds to your pages in Topics, Diary and Projects at the top of your vault, not only in its folder “Milo”. It keeps every line that is there, and a copy of each page before its first change.'}>
              <input role="switch" type="checkbox" aria-label="Go on in the imported notes" disabled={view.imported === 'changing'} checked={view.there} onChange={(e) => set({ there: e.target.checked })} />
            </SettingsRow>
          )}
          <SettingsRow title="Today" description={view.running ? `${view.running}…` : 'Writes what is there until now. The night adds the rest.'}>
            <Button type="button" disabled={Boolean(view.running)} onClick={() => act(request('vault.diaryNow', undefined))}>{view.running ? 'Writing' : 'Write today now'}</Button>
          </SettingsRow>
          {view.days.length > 0 && (
            <ul className="memory-lines" aria-label="The last days">
              {view.days.map((d) => (
                <li key={d.date}>
                  <span className="memory-text">{dayName(d.date)}<small className="muted">{[STATE[d.state], d.why, d.until && `Next try ${new Date(d.until).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`].filter(Boolean).map((t) => String(t).replace(/\.$/, '')).join('. ')}</small></span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/** Settings → Memory → Your vault: what Milo may read in the user's Obsidian vault, who may get it, and what Milo writes there. */
export function VaultSettings() {
  const { notify } = useMilo();
  const [view, setView] = useState<VaultView | null>(null);
  useEffect(() => {
    const read = () => void request('vault.view', undefined).then(setView).catch(() => {});
    read();
    return window.milo?.onPush?.((p) => p.type === 'vault' && read());
  }, []);
  const act = (work: Promise<VaultView>) => void work.then(setView).catch((e: Error) => {
    notify(e.message);
    void request('vault.view', undefined).then(setView).catch(() => {});
  });
  if (!view) return null;
  // Shown at once; the answer then brings what the folders hold.
  const pick = (path: string, on: boolean) => {
    setView({ ...view, folders: view.folders.map((f) => ({ ...f, on: f.path === path ? on : f.on, within: f.path.startsWith(`${path}/`) ? on : f.within })) });
    act(request('vault.read', { path, on }));
  };
  const write = (change: { projects?: boolean; chats?: boolean }) => {
    setView({ ...view, write: { ...view.write, ...change } });
    act(request('vault.write', change));
  };
  const chosen = view.folders.filter((f) => f.on);
  const n = view.notes;
  // Why a note in a chosen folder is not used: each reason in its own words.
  const left = [n.private && `${count(n.private, 'private note')} left alone`, n.unreadable && `${count(n.unreadable, 'note')} that Milo cannot read`].filter(Boolean).join(', ');
  return (
    <SettingsGroup
      icon={<NotebookText size={20} />}
      title="Your vault"
      id="memory-vault"
      description="Milo looks for notes that fit your message in your Obsidian vault, and writes down what your projects learned in the folder “Milo” there."
      status={!view.folder ? 'Connect your Obsidian vault' : view.problem || (n.other ? `${count(n.other, 'note has', 'notes have')} a format that Milo does not know` : view.suggestions.length ? `${count(view.suggestions.length, 'suggestion')} to look at` : chosen.length ? `${count(n.ready, 'note')} in use` : 'Choose the folders that Milo may read')}
    >
      <SettingsRow title={view.folder ? 'Vault' : 'Connect a vault'} description={view.folder || 'The folder that you open in Obsidian. Milo reads nothing in it until you choose folders.'}>
        <Button type="button" variant={view.folder ? undefined : 'primary'} onClick={() => act(request('vault.choose', undefined))}>{view.folder ? 'Change' : 'Choose your vault'}</Button>
        {view.folder && <Button type="button" variant="ghost" onClick={async () => (await sure('Disconnect the vault?', 'Disconnect', 'Milo forgets what it read there. Your notes and the folder “Milo” stay as they are.')) && act(request('vault.forget', undefined))}>Disconnect</Button>}
      </SettingsRow>
      {view.folder && (
        <>
          {view.problem && <p className="inline-error" role="alert">{view.problem}</p>}
          <section className="memory-part" aria-label="Folders that Milo may read">
            <h3>Folders that Milo may read</h3>
            <p className="muted">Milo uses only notes that say “private: false”. Notes with “private: true”, and notes that do not say it, stay closed.</p>
            <ul className="vault-folders">
              {view.folders.map((f) => (
                <li key={f.path} style={{ paddingInlineStart: `${f.depth * 24}px` }}>
                  <label className="check-row">
                    <input type="checkbox" checked={f.on || f.within} disabled={f.within} onChange={(e) => pick(f.path, e.target.checked)} />
                    <span>{f.path.split('/').at(-1)}</span>
                  </label>
                </li>
              ))}
            </ul>
            {!view.folders.length && !view.problem && <p className="muted">This vault has no folders yet.</p>}
            {chosen.length > 0 && <p className="muted" role="status">{view.reading ? 'Milo is reading them now.' : [`${count(n.ready, 'note')} can be used.`, left && `${left}.`].filter(Boolean).join(' ')}</p>}
            {n.other > 0 && <p className="inline-error" role="alert">{count(n.other, 'note has', 'notes have')} a format that this version of Milo does not know, so Milo does not read {n.other === 1 ? 'it' : 'them'}. Milo knows format 1.</p>}
          </section>
          <section className="memory-part" aria-label="Who may get your notes">
            <h3>Who may get your notes</h3>
            <p className="muted">Models on this computer and services that do not learn from what they get may have them. Services that may learn, or do not say, never get them, and neither does a conversation with such notes. Milo asks once for each Claude and ChatGPT account.</p>
            {view.accounts.map((a) => (
              <SettingsRow key={a.key} title={a.name}>
                <select aria-label={`Notes for ${a.name}`} value={a.answer} onChange={(e) => act(request('vault.account', { key: a.key, answer: e.target.value as VaultAnswer }))}>
                  {(Object.keys(ANSWER) as VaultAnswer[]).map((k) => <option key={k} value={k}>{ANSWER[k]}</option>)}
                </select>
              </SettingsRow>
            ))}
          </section>
          {view.diary && <Diary view={view.diary} act={act} />}
          <SettingsRow title="Write down what projects learned" description="One note for each project in “Milo”: decisions, where the work stands, what worked and what did not. What you add around Milo’s part stays.">
            <input role="switch" type="checkbox" aria-label="Write project notes into the vault" checked={view.write.projects} onChange={(e) => write({ projects: e.target.checked })} />
          </SettingsRow>
          <SettingsRow title="Save finished conversations" description="From now on, a conversation goes into “Milo” after a day without a new message. Keys and passwords are left out.">
            <input role="switch" type="checkbox" aria-label="Save finished conversations into the vault" checked={view.write.chats} onChange={(e) => write({ chats: e.target.checked })} />
          </SettingsRow>
          {view.written && <p className="muted">Milo last wrote there on {new Date(view.written).toLocaleString()}.</p>}
          {view.suggestions.length > 0 && (
            <section className="memory-part" aria-label="Suggested changes">
              <h3>Suggested changes</h3>
              <p className="muted">Milo changes only its own folder. If one of these is right, change the note yourself.</p>
              <ul className="memory-lines">
                {view.suggestions.map((s) => (
                  <li key={s.id}>
                    <span className="memory-text">{s.text}<small className="muted">{s.title}, {s.by}, {new Date(s.at).toLocaleDateString()}</small></span>
                    <span className="memory-tools">
                      <Button type="button" variant="ghost" aria-label={`Open the note ${s.title}`} title="Open in Obsidian" onClick={() => void request('vault.open', { id: s.id }).catch((e: Error) => notify(e.message))}><ExternalLink size={16} aria-hidden="true" /></Button>
                      <Button type="button" variant="ghost" aria-label={`Put away the suggestion for ${s.title}`} title="Put away" onClick={() => act(request('vault.suggestion', { id: s.id }))}><X size={16} aria-hidden="true" /></Button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </SettingsGroup>
  );
}
