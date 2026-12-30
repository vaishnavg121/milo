import { useEffect, useState, type ReactNode } from 'react';
import { MessagesSquare, Zap } from 'lucide-react';
import { AUTO_AGENTS, AUTO_BUDGET, type AutoTeam } from '../../../shared/auto';
import type { ConversationProjectView } from '../../../shared/conversationProject';
import { onPhone } from '../device';
import { request } from '../state';
import { Milo, useHomeSize } from '../mascot/Milo';
import { useActor, readTyping, type Short } from '../mascot/reactions';
import { PROJECT_CHANGED, ProjectChip } from './ProjectPicker';
import { GitHubStart, type GitHubChoice } from './GitHubStart';
import { Button, Dialog } from './ui';
import type { AutoView } from '../../../shared/auto';
import type { Picker } from '../../../shared/jev';

export type { Short };
export { readTyping };

/** How a project in Milo mode is set up, filled in as last time. */
export type Answers = { /** Free services that may learn from this project may work in it. */ share: boolean; discuss: boolean; free: boolean; openCode: boolean; git: boolean; installs: boolean; findSkills: boolean; budget: number; together: number; github: GitHubChoice };
export const USUAL: Answers = { share: false, discuss: true, free: false, openCode: true, git: true, installs: false, findSkills: true, budget: AUTO_BUDGET, together: AUTO_AGENTS, github: 'off' };
const KEPT = 'milo-start-answers';
export function keptAnswers(): Answers {
  try {
    const saved = JSON.parse(localStorage.getItem(KEPT) || 'null');
    // Public is never the usual answer: it is chosen each time.
    if (saved && saved.github !== 'private') delete saved.github;
    // Every new project starts private: only its own folder remembers this one.
    if (saved) delete saved.share;
    return saved && typeof saved === 'object' ? { ...USUAL, ...Object.fromEntries(Object.entries(saved).filter(([k, v]) => k in USUAL && typeof v === typeof USUAL[k as keyof Answers])) } : USUAL;
  } catch {
    return USUAL;
  }
}
export const keepAnswers = ({ share: _own, ...a }: Answers) => localStorage.setItem(KEPT, JSON.stringify(a));

/** Conversations that are set up and wait for the project itself, for as long as Milo is open. */
const ready = new Set<string>();
export function useSetUp(chatId: string): [boolean, (on: boolean) => void] {
  const [, again] = useState(0);
  return [
    ready.has(chatId),
    (on) => {
      if (on) ready.add(chatId);
      else ready.delete(chatId);
      again((n) => n + 1);
    },
  ];
}

export const WAY = {
  discuss: { name: 'Discuss first', icon: MessagesSquare, about: 'We talk about your idea until it is clear. Then I show you the plan. Nothing is built before you say yes.' },
  quick: { name: 'Quick', icon: Zap, about: 'You tell me the idea, I decide the details and build a first version.' },
} as const;
export const wayName = (discuss: boolean | undefined) => WAY[discuss ? 'discuss' : 'quick'];

/** Milo above the box where a project starts. He watches you write. */
export function SetupMilo({ typing }: { typing: { n: number; what: Short } }) {
  const [act, react] = useActor('idle');
  useEffect(() => {
    const t = setTimeout(() => react('hello'), 500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (typing.n) react(typing.what);
  }, [typing.n]);
  return <Milo size={useHomeSize()} {...act} />;
}

/** The first choice of a project: talk about it, or go ahead. */
export function ChooseWay({ choose }: { choose: (discuss: boolean) => void }) {
  return (
    <div className="start-ways" role="group" aria-label="How Milo starts">
      {(['discuss', 'quick'] as const).map((k) => {
        const Icon = WAY[k].icon;
        return (
          <button key={k} type="button" className="start-way" onClick={() => choose(k === 'discuss')}>
            <Icon size={22} aria-hidden="true" />
            <strong>{WAY[k].name}</strong>
            <span>{WAY[k].about}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Whether the project has its folder: the chosen one, or the one open in the tools, as in Work mode. "new": Milo makes one when the project starts. Null: not known yet. */
function useFolder(chatId: string) {
  const [project, setProject] = useState<ConversationProjectView | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => void request('project.forChat', { chatId }).then((p) => live && setProject(p)).catch(() => {});
    load();
    const changed = (e: Event) => (e as CustomEvent<{ chatId: string }>).detail?.chatId === chatId && load();
    window.addEventListener(PROJECT_CHANGED, changed);
    return () => {
      live = false;
      window.removeEventListener(PROJECT_CHANGED, changed);
    };
  }, [chatId]);
  if (!project) return null;
  if (project.kind === 'folder') return project.available;
  return project.source === 'default' && project.toolsPath ? true : 'new';
}

export const TEAM: Record<AutoTeam, { name: string; about: string }> = {
  helped: { name: 'Codex and Claude, helped by free models', about: 'Codex and Claude plan and do the hard parts. Free models do small ones, and go on when a plan is used up.' },
  free: { name: 'Only free models', about: 'Uses none of your plans, also not when every free limit is used up. It is slower, and results vary more.' },
  paid: { name: 'Only Codex and Claude', about: 'Your work goes to no other provider. This uses more of your plan, and waits when it is used up.' },
};
export const SHARE = { name: 'Also use services that may learn from it', about: 'More and stronger free models, such as Kimi and GLM. Their providers may use your prompts and code to improve their models. Off: this project stays private.' };

/** Jev or Milo: a choice of each project, which can change at any time. */
export function PickerChoice({ view, busy, choose }: { view: Pick<AutoView, 'picker' | 'jevKey'>; busy: boolean; choose: (picker: Picker) => void }) {
  // A phone with an older Milo on the computer: there is no choice yet.
  if (!view.picker) return null;
  return (
    <label className="start-row">
      <span>Who picks the agents<small>{view.picker === 'jev' ? 'Jev weighs the options that I list. Each choice is billed by your Jev provider.' : `I pick by test results, cost and what is left of your plans.${view.jevKey ? '' : ' Jev is optional and needs a key, in Settings under AI & Agents on your computer.'}`}</small></span>
      <select aria-label="Who picks the agents" value={view.picker} disabled={busy} onChange={(e) => choose(e.target.value as Picker)}>
        <option value="milo">Milo</option>
        <option value="jev" disabled={!view.jevKey}>{view.jevKey ? 'Jev' : 'Jev (needs a key)'}</option>
      </select>
    </label>
  );
}

/** Everything Milo has to know before a project, in one place and filled in as last time. */
export function SetupDialog({ chatId, a, set, hasOpenCode, picker, shares, close, done }: { chatId: string; a: Answers; set: (next: Partial<Answers>) => void; hasOpenCode: boolean; /** The choice between Jev and Milo. */ picker: ReactNode; /** Milo on the computer knows the choice about privacy. */ shares: boolean; close: () => void; done: () => void }) {
  const free = a.free && hasOpenCode;
  const folder = useFolder(chatId);
  const [error, setError] = useState('');
  async function chooseFolder() {
    try {
      if (!(await request('project.chooseFolder', { chatId }))) return;
      setError('');
      window.dispatchEvent(new CustomEvent(PROJECT_CHANGED, { detail: { chatId } }));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog title="Set up your project" close={close}>
      <div className="start-questions">
        <Milo size={3} move="talk" />
        <div className="start-page">
          <div className="start-rows">
            <div className="start-row">
              <span>Project folder<small>{folder === 'new' ? 'I make a new one in Documents > Milo Projects, named after your project. Agents work only inside it.' : 'Agents work only inside it.'}</small></span>
              {folder !== true && folder !== null && !onPhone ? <Button type="button" variant={folder === 'new' ? undefined : 'primary'} onClick={() => void chooseFolder()}>Choose a folder</Button> : <ProjectChip chatId={chatId} mode="work" />}
            </div>
          </div>
          {error && <p className="inline-error" role="alert">{error}</p>}
          {hasOpenCode && (
            <fieldset className="start-group">
              <legend>Which models work?</legend>
              <div className="start-rows">
                <Choice name="who" checked={!free && a.openCode} set={() => set({ free: false, openCode: true })} title={TEAM.helped.name}>{TEAM.helped.about}</Choice>
                <Choice name="who" checked={free} set={() => set({ free: true, openCode: true })} title={TEAM.free.name}>{TEAM.free.about}</Choice>
                <Choice name="who" checked={!free && !a.openCode} set={() => set({ free: false, openCode: false })} title={TEAM.paid.name}>{TEAM.paid.about}</Choice>
              </div>
              {/* A yes or no of its own, not a fourth choice of the three. */}
              {shares && a.openCode && <div className="start-rows"><Switch checked={a.share} set={(share) => set({ share })} title={SHARE.name}>{SHARE.about}</Switch></div>}
            </fieldset>
          )}
          <div className="start-rows">{picker}</div>
          <details className="start-more">
            <summary>More settings</summary>
            <div className="start-rows">
              {!free && (
                <label className="start-row">
                  <span>How much of your plan it may use<small>Of each service. I ask before I go over.</small></span>
                  <select value={a.budget} onChange={(e) => set({ budget: Number(e.target.value) })}>
                    {[5, 10, 15, 25, 40, 60].map((n) => <option key={n} value={n}>{n}% of a week</option>)}
                    <option value={0}>No limit</option>
                  </select>
                </label>
              )}
              <label className="start-row">
                <span>Agents at the same time<small>{a.together > 1 && !a.git ? 'More than one needs “Save each step in Git”.' : 'Only on parts that do not depend on each other.'}</small></span>
                <select value={a.together} onChange={(e) => set({ together: Number(e.target.value) })}>
                  {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n === 1 ? 'One' : `Up to ${n}`}</option>)}
                </select>
              </label>
              <Switch checked={a.git} set={(on) => set({ git: on })} title="Save each step in Git">{onPhone ? 'On your computer.' : 'On this computer.'}</Switch>
              {!onPhone && <GitHubStart value={a.github} git={a.git} set={(github) => set({ github })} />}
              {!onPhone && <Switch checked={a.installs} set={(on) => set({ installs: on })} title="Agents may install npm packages">Packages run code from the internet on this computer.</Switch>}
              {a.discuss && <Switch checked={a.findSkills} set={(on) => set({ findSkills: on })} title="Look online for skills and plugins that fit">I search with a few general words and show you what I found in the plan. Agents get it only after your yes.</Switch>}
            </div>
            {onPhone && <p className="auto-quiet">Use your computer for new folders, sign-ins, keys, approval levels, terminal commands, npm installs and GitHub publishing.</p>}
            {!a.discuss && <p className="auto-quiet">I may use skills from the internet that pass all my checks, without their scripts. You can switch that off in Settings, under Skills.</p>}
            <p className="auto-quiet">Agents never delete files, push to GitHub or use paid extras.</p>
          </details>
        </div>
        <footer>
          <small>{folder === false ? onPhone ? 'Choose a project to go on.' : 'Choose a folder to go on.' : `${wayName(a.discuss).name}. Next, you tell me about the project.`}</small>
          <Button type="button" onClick={close}>Back</Button>
          <Button type="button" variant="primary" disabled={!folder} onClick={done}>Continue</Button>
        </footer>
      </div>
    </Dialog>
  );
}

function Choice({ name, checked, set, title, children }: { name: string; checked: boolean; set: () => void; title: string; children: ReactNode }) {
  return (
    <label className="check-row auto-installs">
      <input type="radio" name={name} checked={checked} onChange={set} aria-label={title} />
      <span>{title} <small>{children}</small></span>
    </label>
  );
}
export function Switch({ checked, set, title, children, disabled = false }: { checked: boolean; set: (on: boolean) => void; title: string; children: ReactNode; disabled?: boolean }) {
  return (
    <label className="check-row auto-installs">
      <input type="checkbox" disabled={disabled} checked={checked} onChange={(e) => set(e.target.checked)} />
      <span>{title} <small>{children}</small></span>
    </label>
  );
}
