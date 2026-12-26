import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FolderPlus, GraduationCap, TriangleAlert } from 'lucide-react';
import type { AutoRun, AutoView } from '../../../shared/auto';
import type { Skill, SkillsView, SkillText } from '../../../shared/skills';
import { request } from '../state';
import { SettingsGroup } from './SettingsControls';
import { Button, Dialog } from './ui';

const from = (s: Skill) =>
  s.origin === 'own' ? (s.source === 'This project' ? 'From this project' : `Yours, from ${s.source}`) : `${s.origin === 'approved' ? 'Approved before, from' : 'Found online,'} ${s.source}${s.installs ? `, ${s.installs.toLocaleString()} installs` : ''}`;
const first = (text: string) => (/^.{20,220}?[.!?](?=\s|$)/.exec(text)?.[0] || (text.length > 220 ? `${text.slice(0, 220)}…` : text));

/** The whole skill as an agent reads it. Plain text on purpose: a rendered page would hide comments. */
function SkillReader({ skill, chatId, close }: { skill: Skill; chatId: string | null; close: () => void }) {
  const [read, setRead] = useState<SkillText | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    void request('skills.text', { id: skill.id, chatId }).then((r) => live && setRead(r)).catch((e: Error) => live && setError(e.message));
    return () => void (live = false);
  }, [skill.id, chatId]);
  return (
    <Dialog title={skill.name} close={close} wide>
      <div className="skill-reader">
        <p>{from(skill)}. This is the exact text that agents get.</p>
        {skill.notes.length > 0 && <Notes skill={skill} />}
        {error && <p className="inline-error" role="alert">{error}</p>}
        {read && <pre tabIndex={0}>{read.text}</pre>}
        {read && read.files.length > 1 && (
          <details>
            <summary>{read.files.length} files</summary>
            <ul>{read.files.map((f) => <li key={f.path}>{f.path}{f.code ? ' (script)' : ''}</li>)}</ul>
          </details>
        )}
        {skill.url && <div><Button type="button" onClick={() => void request('link.open', { url: skill.url!, external: true }).catch((e: Error) => setError(e.message))}><ExternalLink size={14} aria-hidden="true" /> Open its page</Button></div>}
      </div>
    </Dialog>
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
              {k.notes.length > 0 && <Notes skill={k} />}
              {k.on && k.code > 0 && k.origin !== 'own' && (
                <label className="skill-scripts">
                  <input type="checkbox" checked={k.scripts} disabled={busy} onChange={(e) => change(k.id, { scripts: e.target.checked })} />
                  <span>Agents may also use its {k.code === 1 ? 'script' : `${k.code} scripts`}. {k.code === 1 ? 'It comes' : 'They come'} from strangers and would run on this computer.</span>
                </label>
              )}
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
    { title: 'Approved in a plan', none: 'None yet. Skills that you approve in a plan are kept here for your next projects.', skills: view?.skills.filter((s) => s.origin !== 'own') || [] },
  ];
  return (
    <SettingsGroup id="skills" icon={<GraduationCap size={20} />} title="Skills" description="Guides that make agents better at one kind of work. Milo mode picks the ones that fit and shows them in the plan.">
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
                <div><strong>{s.name}</strong><span>{first(s.about)}</span><small>{from(s)}</small></div>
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
