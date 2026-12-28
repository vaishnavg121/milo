import { onPhone } from '../device';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ExternalLink, FolderPlus, GraduationCap, Search, ShieldCheck, TriangleAlert } from 'lucide-react';
import type { AutoRun, AutoView } from '../../../shared/auto';
import type { ChatSkillsView, Skill, SkillsView, SkillText } from '../../../shared/skills';
import { request } from '../state';
import { SettingsGroup } from './SettingsControls';
import { Button, Dialog } from './ui';

const from = (s: Skill) =>
  s.origin === 'own' ? (s.source === 'This project' ? 'From this project' : `Yours, from ${s.source}`) : `${s.origin === 'approved' ? 'Approved before, from' : 'Found online,'} ${s.source}${s.installs ? `, ${s.installs.toLocaleString()} installs` : ''}${s.stars ? `, ${s.stars.toLocaleString()} stars` : ''}`;
const first = (text: string) => (/^.{20,220}?[.!?](?=\s|$)/.exec(text)?.[0] || (text.length > 220 ? `${text.slice(0, 220)}…` : text));

/** What Skills Directory's scan said, if that is where it is listed. A good grade is a sign, not proof. */
function Grade({ skill }: { skill: Skill }) {
  if (skill.grade === undefined) return null;
  return (
    <small className="skill-grade" title="Skills Directory scanned the text of this skill. A good grade means that few warning signs were found, not that it is safe.">
      <ShieldCheck size={13} aria-hidden="true" /> {skill.grade ? `Security grade ${skill.grade}, by Skills Directory` : 'Its security grade could not be read'}
    </small>
  );
}

/** The whole skill as an agent reads it. Plain text on purpose: a rendered page would hide comments. */
function SkillReader({ skill, chatId, close }: { skill: Skill; chatId: string | null; close: () => void }) {
  const [read, setRead] = useState<SkillText | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    void request('skills.text', { id: skill.id, chatId }).then((r) => live && setRead(r)).catch((e: Error) => live && setError(e.message));
    return () => void (live = false);
  }, [skill.id, chatId]);
  return <Dialog title={skill.name} close={close} wide><SkillText skill={skill} read={read} error={error} /></Dialog>;
}
function SkillText({ skill, read, error: failed }: { skill: Skill; read: SkillText | null; error: string }) {
  const [error, setError] = useState('');
  return (
    <div className="skill-reader">
      <p>{from(skill)}. This is the exact text that agents get.</p>
      <Grade skill={skill} />
      {skill.notes.length > 0 && <Notes skill={skill} />}
      {(failed || error) && <p className="inline-error" role="alert">{failed || error}</p>}
      {read && <pre tabIndex={0}>{read.text}</pre>}
      {read && read.files.length > 1 && (
        <details>
          <summary>{read.files.length} files</summary>
          <ul>{read.files.map((f) => <li key={f.path}>{f.path}{f.code ? ' (script)' : ''}</li>)}</ul>
        </details>
      )}
      {skill.url && <div><Button type="button" onClick={() => void request('link.open', { url: skill.url!, external: true }).catch((e: Error) => setError(e.message))}><ExternalLink size={14} aria-hidden="true" /> Open its page</Button></div>}
    </div>
  );
}
function Scripts({ count, checked, disabled, change }: { count: number; checked: boolean; disabled?: boolean; change: (on: boolean) => void }) {
  return (
    <label className="skill-scripts">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => change(e.target.checked)} />
      <span>Agents may also use its {count === 1 ? 'script' : `${count} scripts`}. {count === 1 ? 'It comes' : 'They come'} from strangers and would run on this computer.</span>
    </label>
  );
}
function Notes({ skill }: { skill: Skill }) {
  return (
    <ul className={`skill-notes${skill.risky ? ' is-risky' : ''}`}>
      {skill.notes.map((n) => <li key={n}>{skill.risky && <TriangleAlert size={14} aria-hidden="true" />}{n}</li>)}
    </ul>
  );
}

/** The skills of a plan, before the user approves it: what each is for, where it comes from, and a switch. */
export function PlanSkills({ run, chatId, busy, act }: { run: AutoRun; chatId: string; busy: boolean; act: (work: () => Promise<AutoView>) => Promise<boolean> }) {
  const [reading, setReading] = useState<string | null>(null);
  const steps = run.steps.filter((s) => s.status === 'waiting');
  const skills = (run.skills || []).filter((k) => steps.some((s) => s.skills?.includes(k.id)));
  if (!skills.length) return null;
  const open = skills.find((s) => s.id === reading);
  const change = (id: string, to: { on?: boolean; scripts?: boolean }) => void act(() => request('auto.skill', { chatId, id, ...to }));
  return (
    <div className="plan-skills" role="group" aria-label="Skills">
      <h4>Skills</h4>
      <p>Guides that show agents how to do a kind of work well. Approving the plan approves the ones that are on.</p>
      <ul className="plan-skill-list">
        {skills.map((k) => (
          <li key={k.id} className={k.on ? '' : 'is-off'}>
            <input type="checkbox" role="switch" aria-label={`Use ${k.name}`} checked={k.on} disabled={busy} onChange={(e) => change(k.id, { on: e.target.checked })} />
            <div>
              <strong>{k.name}</strong>
              <span>{k.why || first(k.about)}</span>
              <small>For {steps.filter((s) => s.skills?.includes(k.id)).map((s) => `“${s.title}”`).join(' and ')}</small>
              <small>{from(k)}</small>
              <Grade skill={k} />
              {k.notes.length > 0 && <Notes skill={k} />}
              {k.on && k.code > 0 && k.origin !== 'own' && (onPhone ? <small>Choose whether to allow scripts on your computer.</small> : <Scripts count={k.code} checked={k.scripts} disabled={busy} change={(on) => change(k.id, { scripts: on })} />)}
            </div>
            <Button type="button" aria-label={`Read ${k.name}`} onClick={() => setReading(k.id)}>Read</Button>
          </li>
        ))}
      </ul>
      {open && <SkillReader skill={open} chatId={chatId} close={() => setReading(null)} />}
    </div>
  );
}

/** Which skills a step works with. */
export function StepSkills({ run, ids }: { run: AutoRun; ids: string[] | undefined }) {
  const names = (run.skills || []).filter((s) => s.on && ids?.includes(s.id)).map((s) => s.name);
  return names.length ? <small className="step-skills"><GraduationCap size={13} aria-hidden="true" /> {names.length === 1 ? 'Skill' : 'Skills'}: {names.join(', ')}</small> : null;
}

/** In the message box of Work mode: the skills of this conversation, and those that could help. */
export function SkillControl({ chatId, draft, work, disabled }: { chatId: string; draft: string; work: boolean; disabled?: boolean }) {
  const [view, setView] = useState<ChatSkillsView | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!work) return setView(null);
    let live = true;
    const timer = setTimeout(() => void request('skills.chat', { chatId, draft: draft.slice(-4000) }).then((v) => live && setView(v)).catch(() => {}), view ? 700 : 0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, draft, work, open]);
  if (!work) return null;
  const fit = view?.known.find((s) => s.id === view.fit);
  const on = view?.on.length || 0;
  return (
    <>
      <button
        type="button"
        className={`composer-plugin-button composer-skills${fit ? ' has-fit' : ''}`}
        aria-label={`Skills for this conversation: ${on} on${fit ? `. ${fit.name} fits your message` : ''}`}
        aria-haspopup="dialog"
        disabled={disabled}
        title={fit ? `The skill “${fit.name}” fits what you are writing` : 'Skills: guides that show the agent how to do this kind of work well'}
        onClick={() => setOpen(true)}
      >
        <GraduationCap size={14} aria-hidden="true" />
        {fit ? <span>{fit.name}?</span> : on || ''}
      </button>
      {/* Outside of the message box's own form. */}
      {open && createPortal(<ChatSkillsDialog chatId={chatId} first={view} change={setView} close={() => setOpen(false)} />, document.body)}
    </>
  );
}

type Reading = { skill: Skill; hash: string | null; text: SkillText | null };
function ChatSkillsDialog({ chatId, first: start, change, close }: { chatId: string; first: ChatSkillsView | null; change: (v: ChatSkillsView) => void; close: () => void }) {
  const [view, setView] = useState(start);
  const [words, setWords] = useState(start?.words || '');
  const [found, setFound] = useState<{ skills: Skill[]; problem: string } | null>(null);
  const [looking, setLooking] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const [scripts, setScripts] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => void (live.current = false);
  }, []);
  const act = async (name: string, work: () => Promise<void>) => {
    setBusy(name);
    setError('');
    try {
      await work();
    } catch (e) {
      if (live.current) setError((e as Error).message);
    } finally {
      if (live.current) setBusy('');
    }
  };
  const search = async (text: string) => {
    if (text.trim().length < 2) return;
    setLooking(true);
    setFound(null);
    const result = await request('skills.search', { chatId, words: text.trim() }).catch((e: Error) => ({ skills: [], problem: e.message }));
    if (!live.current) return;
    setFound(result);
    setLooking(false);
  };
  // Milo looks by itself, with general words that it suggested, never with the user's own.
  useEffect(() => {
    if (start?.words && !start.blocked) void search(start.words);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const set = (v: ChatSkillsView) => {
    setView(v);
    change(v);
  };
  const read = (skill: Skill) => void act(skill.id, async () => {
    const got = skill.origin === 'online' ? await request('skills.fetch', { chatId, id: skill.id }) : { skill, hash: null, text: await request('skills.text', { id: skill.id, chatId }) };
    if (!live.current) return;
    setScripts(skill.origin === 'own');
    setReading(got);
  });
  const use = (skill: Skill, hash: string | null, withScripts: boolean) => void act(skill.id, async () => {
    set(await request('skills.use', { chatId, id: skill.id, hash, scripts: withScripts }));
    setFound((f) => f && { ...f, skills: f.skills.filter((s) => s.id !== skill.id) });
    setReading(null);
  });
  const row = (s: Skill, action: React.ReactNode, fits = false) => (
    <li key={s.id}>
      <GraduationCap size={16} aria-hidden="true" />
      <div>
        <strong>{s.name}</strong>
        <span>{first(s.about)}</span>
        <small>{fits ? 'Fits your message. ' : ''}{from(s)}</small>
        <Grade skill={s} />
      </div>
      <span className="skill-actions">{action}</span>
    </li>
  );
  const readButton = (s: Skill) => <Button type="button" variant="ghost" aria-label={`Read ${s.name}`} disabled={Boolean(busy)} onClick={() => read(s)}>{busy === s.id ? 'Opening…' : 'Read'}</Button>;
  const known = (list: Skill[]) => <ul className="skill-list">{list.map((s) => row(s, <>{readButton(s)}<Button type="button" aria-label={`Use ${s.name}`} disabled={Boolean(busy)} onClick={() => use(s, null, s.origin === 'own')}>Use</Button></>, s.id === view?.fit))}</ul>;
  if (reading)
    return (
      <Dialog title={reading.skill.name} close={close} wide>
        <SkillText skill={reading.skill} read={reading.text} error={error} />
        {reading.skill.code > 0 && reading.skill.origin !== 'own' && <Scripts count={reading.skill.code} checked={scripts} change={setScripts} />}
        <div className="skill-answer">
          <Button type="button" variant="ghost" onClick={() => (setError(''), setReading(null))}><ArrowLeft size={14} aria-hidden="true" /> Back</Button>
          {!view?.on.some((s) => s.id === reading.skill.id) && <Button type="button" variant="primary" disabled={Boolean(busy)} onClick={() => use(reading.skill, reading.hash, scripts)}>Use it in this conversation</Button>}
        </div>
      </Dialog>
    );
  return (
    <Dialog title="Skills for this conversation" close={close} wide>
      <div className="chat-skills">
        <p>Guides that show the agent how to do a kind of work well. It gets them once, with your next message. Each one uses a little of your plan, so choose only what fits.</p>
        {view?.blocked && <p role="status">{view.blocked}</p>}
        {error && <p className="inline-error" role="alert">{error}</p>}
        {view && !view.blocked && (
          <>
            {view.on.length > 0 && (
              <section aria-label="In use">
                <h3>In use</h3>
                <ul className="skill-list">{view.on.map((s) => row(s, <>{readButton(s)}<Button type="button" aria-label={`Stop using ${s.name}`} disabled={Boolean(busy)} onClick={() => void act(s.id, async () => set(await request('skills.unuse', { chatId, id: s.id })))}>Remove</Button></>))}</ul>
              </section>
            )}
            <section aria-label="Your skills">
              <h3>Your skills</h3>
              {!view.known.length && <p className="muted">{view.on.length ? 'No others.' : 'None yet. Add a folder with skills in Settings, or use one from the internet.'}</p>}
              {known(view.known.slice(0, 4))}
              {view.known.length > 4 && <details><summary>{view.known.length - 4} more</summary>{known(view.known.slice(4))}</details>}
            </section>
            <section aria-label="From the internet">
              <h3>From the internet</h3>
              <form className="skill-search" onSubmit={(e) => (e.preventDefault(), e.stopPropagation(), void search(words))}>
                <input type="search" aria-label="Kind of work" placeholder="Kind of work, such as dashboard design" maxLength={60} value={words} onChange={(e) => setWords(e.target.value)} />
                <Button type="submit" disabled={looking || words.trim().length < 2}><Search size={14} aria-hidden="true" /> Search</Button>
              </form>
              <p className="muted">Only these words are sent, to skills.sh and Skills Directory. You read a skill before the agent gets it.</p>
              {looking && <p role="status">Looking for skills…</p>}
              {found && !found.skills.length && <p role="status">{found.problem ? `Milo could not look for skills: ${found.problem}.` : 'Nothing found that enough people use. Try other words.'}</p>}
              {found && <ul className="skill-list">{found.skills.map((s) => row(s, <Button type="button" aria-label={`Read ${s.name} before you use it`} disabled={Boolean(busy)} onClick={() => read(s)}>{busy === s.id ? 'Opening…' : 'Read first'}</Button>))}</ul>}
            </section>
          </>
        )}
      </div>
    </Dialog>
  );
}

/** Settings → AI & Agents → Skills. */
export function SkillSettings() {
  const [view, setView] = useState<SkillsView | null>(null);
  const [error, setError] = useState('');
  const [reading, setReading] = useState<string | null>(null);
  const act = useCallback((work: Promise<SkillsView | null>) => {
    setError('');
    void work.then((v) => v && setView(v)).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => act(request('skills.view', {})), [act]);
  const open = view?.skills.find((s) => s.id === reading);
  const lists = [
    { title: 'Yours', none: 'None yet. Milo also looks in the usual skill folders of Claude Code, Codex and OpenCode.', skills: view?.skills.filter((s) => s.origin === 'own') || [] },
    { title: 'Approved by you', none: 'None yet. Skills from the internet that you approve are kept here for your next projects.', skills: view?.skills.filter((s) => s.origin !== 'own') || [] },
  ];
  return (
    <SettingsGroup id="skills" icon={<GraduationCap size={20} />} title="Skills" description="Guides that make agents better at one kind of work. Milo mode picks the ones that fit and shows them in the plan. In Work, choose them in the message box.">
      <div className="free-part">
        <div className="free-part-head">
          <h3>Your folders</h3>
          <Button onClick={() => act(request('skills.addFolder', {}))}><FolderPlus size={14} aria-hidden="true" /> Add a folder</Button>
        </div>
        <p className="muted">Choose a folder with skills in it, or a project that has some. Milo reads them there and changes nothing.</p>
        {view?.folders.map((f) => (
          <div className="free-source" key={f.path}>
            <div className="free-source-head">
              <div><h3>{f.path}</h3><p>{f.count === 1 ? 'One skill' : `${f.count} skills`}</p></div>
              <Button variant="ghost" aria-label={`Remove ${f.path} from the list`} onClick={() => act(request('skills.removeFolder', { path: f.path }))}>Remove</Button>
            </div>
          </div>
        ))}
      </div>
      {lists.map((l) => (
        <div className="free-part" key={l.title}>
          <div className="free-part-head"><h3>{l.title}</h3></div>
          {view && !l.skills.length && <p className="muted">{l.none}</p>}
          <ul className="skill-list" aria-label={l.title}>
            {l.skills.map((s) => (
              <li key={s.id}>
                <input type="checkbox" role="switch" aria-label={`Agents may use ${s.name}`} checked={s.on} onChange={(e) => act(request('skills.set', { id: s.id, on: e.target.checked }))} />
                <div><strong>{s.name}</strong><span>{first(s.about)}</span><small>{from(s)}</small><Grade skill={s} /></div>
                <span className="skill-actions">
                  <Button variant="ghost" aria-label={`Read ${s.name}`} onClick={() => setReading(s.id)}>Read</Button>
                  {s.origin === 'approved' && <Button variant="ghost" aria-label={`Remove ${s.name}`} onClick={() => act(request('skills.remove', { id: s.id }))}>Remove</Button>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {error && <p role="alert" className="inline-error">{error}</p>}
      {open && <SkillReader skill={open} chatId={null} close={() => setReading(null)} />}
    </SettingsGroup>
  );
}
