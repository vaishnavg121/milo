import type { AutoRun, AutoView } from '../../../shared/auto';
import { plainly } from '../../../shared/doing';
import type { Lasting, Short } from './reactions';

/** One small scene on Milo's stage. It only ever shows something that really happened, or happens right now. */
export type Scene = {
  id: string;
  /** The agent he goes to, by its conversation; null: he stays where the project stands. */
  at: string | null;
  line: string;
  /** The reason, in smaller words. */
  why?: string;
  /** What the agent does right now, as its answer. */
  reply?: string;
  part: Lasting;
  react?: Short;
};
export type Score = { name: string; points: number };

const SCORED = /^Small test: (.+) got (\d+) of 100 points/;
const GIVEN = /^“(.+)” goes to ([^.]+(?:\.\d[^.]*)*)\. ?(.*)$/s;
const LED = /^(.+?) is the primary agent\. ?(.*)$/s;
const JUDGED = /^“(.+)” (is done|needs a fix)[.:] ?(.*)$/s;
/** A name to call someone by: how hard it thinks is said elsewhere. */
const call = (who: string) => who.replace(/ \([a-z]+\)$/, '');
const short = (text: string, most = 110) => (text.length > most ? `${text.slice(0, most).replace(/\s+\S*$/, '')}…` : text);

/** What the small tests said about each model, best first. */
export function scoresOf(log: AutoRun['log']): Score[] {
  const best = new Map<string, number>();
  for (const { text } of log) {
    const m = SCORED.exec(text);
    if (m) best.set(m[1], Number(m[2]));
  }
  return [...best].map(([name, points]) => ({ name, points })).sort((a, b) => b.points - a.points);
}

/** A line of the project's log as a scene; most lines are none. */
export function sceneOf(entry: { at: string; text: string }, run: AutoRun): Scene | null {
  const id = `${entry.at}${entry.text}`;
  const chatOf = (title: string) => run.steps.find((s) => s.title === title)?.attempts.at(-1)?.chatId || null;
  let m = SCORED.exec(entry.text);
  if (m) return { id, at: null, line: `${m[1]} gets ${m[2]} of 100 points.`, part: 'judging', react: Number(m[2]) >= 70 ? 'impressed' : undefined };
  if (/^Milo gives \d+ models? a tiny task/.test(entry.text)) return { id, at: null, line: 'A tiny task for everyone. Let me see who is good at what.', part: 'judging' };
  m = LED.exec(entry.text);
  if (m) return { id, at: run.lead?.chatId || null, line: `${call(m[1])}, you lead this project.`, why: short(m[2]), part: 'meeting', react: 'chosen' };
  m = GIVEN.exec(entry.text);
  if (m) return { id, at: chatOf(m[1]), line: `${call(m[2])}, “${m[1]}” is yours.`, why: short(m[3]), part: 'handing' };
  m = JUDGED.exec(entry.text);
  if (m && m[2] === 'is done') return { id, at: chatOf(m[1]), line: `“${m[1]}” is done. Well done!`, why: short(m[3]), part: 'meeting', react: 'done' };
  if (m) return { id, at: chatOf(m[1]), line: `“${m[1]}” needs a fix.`, why: short(m[3]), part: 'meeting', react: 'wondering' };
  if (/^All \d+ checks passed/.test(entry.text)) return { id, at: null, line: entry.text, part: 'testing', react: 'impressed' };
  m = /^.+ planned (\d+) steps?\.$/.exec(entry.text);
  if (m) return { id, at: null, line: `The plan has ${m[1]} step${m[1] === '1' ? '' : 's'}.`, part: 'planning', react: 'impressed' };
  return null;
}

/** The last things that happened, in a few words each, newest first. */
export function newsOf(log: AutoRun['log'], most = 4) {
  return log
    .filter((l) => l.text.length > 12 && !SCORED.test(l.text))
    .slice(-most)
    .reverse()
    .map((l) => {
      const given = GIVEN.exec(l.text);
      const first = given ? `${call(given[2])} takes “${given[1]}”` : l.text.split(/(?<=[a-z”)\d])[.:] /)[0].replace(/\.$/, '');
      return { at: l.at, text: short(first, 90) };
    });
}

/** Milo's rounds while nothing new happens: he looks in on everyone at work, one after another. */
export function visit(run: AutoRun, view: AutoView, turn: number): Scene | null {
  const all = view.live;
  // Every now and then he goes back to where the project stands.
  const n = turn % (all.length + 1);
  if (!all.length || n === all.length) return null;
  const l = all[n];
  const step = run.steps.find((s) => s.id === l.stepId);
  const doing = short(plainly(l.doing).words, 70);
  const name = call(l.who);
  const lead = {
    discuss: `${name}, what do we need to know about this project?`, plan: `${name}, how do we split this up?`, review: step ? `${name}, is “${step.title}” good enough?` : `${name}, what do you think of it?`,
    polish: `${name}, how does the whole thing look?`,
  } as Partial<Record<AutoRun['phase'], string>>;
  const asks = ['How is it going', 'What are you on', 'All good here'];
  const line =
    l.role === 'lead' ? lead[run.phase] || `${name}, what do you think?` : l.role === 'tryout' ? `${name} does its tiny task. I keep the score.` : l.role === 'reader' ? `${name}, can we trust this skill?` : l.role === 'tester' ? `${name}, try to break it!` : `${asks[turn % asks.length]}, ${name}?`;
  return { id: `visit-${l.chatId}-${turn}`, at: l.chatId, line, reply: doing, part: l.role === 'tryout' ? 'judging' : 'meeting' };
}
