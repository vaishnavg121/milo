import { autoLabel, type AutoLive, type AutoPick, type AutoRun, type AutoStep } from './auto';
import { spell, standOf, stepsOf, timeIn, timeOn, whyWaits } from './autoProgress';

/** Where a project stands, from Milo's own records only: for the agent that answers the user, and for the user when none can. */
const STATUS: Record<AutoRun['status'], string> = { working: 'the team is working', waiting: 'waiting, goes on by itself', 'needs-you': 'waiting for the user', paused: 'paused', finished: 'finished, ready to try', stopped: 'stopped by the user' };
const PHASE: Record<AutoRun['phase'], string> = { discuss: 'talk about the project', plan: 'planning', work: 'building', check: 'checking', review: 'judging', polish: 'looking at the whole product', test: 'the final test', finish: 'finishing' };
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);
const list = (lines: string[]) => lines.map((l) => `- ${l}`).join('\n');
const filesOf = (s: AutoStep) => [...new Set(s.attempts.flatMap((a) => a.files))];

const used = (run: AutoRun) =>
  Object.entries(run.spent || {}).map(([runtime, s]) => `${autoLabel[runtime as keyof typeof autoLabel]}: ${s!.known ? `about ${s!.week}% of a week’s plan, ` : ''}${s!.turns} turn${s!.turns === 1 ? '' : 's'}`);
const works = (run: AutoRun, live: AutoLive[]) =>
  live.map((l) => {
    const step = run.steps.find((s) => s.id === l.stepId);
    const on = step ? `on “${step.title}”` : l.role === 'lead' ? 'as the primary agent' : l.role === 'tryout' ? 'on a small test' : l.role === 'reader' ? 'reading a skill before anyone may use it' : 'on the final test';
    return `${l.who} ${on}${l.doing ? `: ${cut(l.doing, 160)}` : ''}`;
  });
const waits = (run: AutoRun) => (run.logins || []).filter((l) => l.state === 'open').map((l) => `The user’s sign-in to ${l.service}`);

/** Everything an agent needs to answer questions about the work. */
export function projectFacts(run: AutoRun, live: AutoLive[], name: (pick: AutoPick) => string, now = Date.now()) {
  const part = (title: string, lines: string[]) => (lines.length ? `${title}:\n${list(lines)}` : '');
  const all = stepsOf(run);
  const done = all.filter((s) => s.status === 'done').length;
  const stand = standOf(run) || (all.length ? (done === all.length ? `All ${done} steps done` : `${done} of ${all.length} steps done`) : '');
  return [
    `Status: ${STATUS[run.status]}${run.status === 'working' ? ` (${PHASE[run.phase]})` : ''}.${run.note ? ` ${cut(run.note, 400)}` : ''}${stand ? ` ${stand}.` : ''} ${spell(timeIn(run, now))} ${run.clock ? 'of work, pauses not counted' : 'since the start, pauses included'}.${run.until && run.status === 'waiting' ? ` Next try: ${run.until}.` : ''}`,
    run.summary ? `The product: ${cut(run.summary, 800)}` : '',
    part('At work right now', works(run, live)),
    part('Steps', all.map((s, i) => {
      const last = s.attempts.at(-1);
      const took = timeOn(s, now);
      const state = s.status === 'waiting' ? `waiting, ${whyWaits(run, s)}` : s.status;
      return [
        `${i + 1}. “${s.title}” (${state}${last ? `, ${name(last.pick)}` : ''}${took === null ? '' : `, ${spell(took)}`}${s.attempts.length > 1 ? `, ${s.attempts.length} turns` : ''}). ${cut(s.goal, 240)}`,
        s.verdict ? `Judged: ${cut(s.verdict, 300)}` : '',
        filesOf(s).length ? `Changed: ${filesOf(s).slice(0, 12).join(', ')}` : '',
        s.status !== 'done' && last ? last.checks.filter((c) => c.status !== 'passed').map((c) => `Did not pass: ${cut(c.check.type === 'command' ? c.check.command : c.check.path, 80)}`).join('; ') : '',
      ].filter(Boolean).join(' ');
    })),
    part('Waits for', waits(run)),
    part('The user’s files', (run.sources || []).map((x) => cut(x.text, 300))),
    part('Known problems', run.issues.map((i) => cut(i, 300))),
    part('Not tested', (run.untested || []).map((u) => cut(u, 200))),
    part('What the user asked for since the start', run.instructions.slice(-12).map((i) => cut(i, 400))),
    part('Said by the user and not yet read by the lead', run.feedback.map((i) => cut(i, 200))),
    part('Assumptions', run.assumptions.slice(-10).map((a) => cut(a, 200))),
    run.howToRun ? `How to run it: ${cut(run.howToRun, 500)}` : '',
    part('Used so far', [...used(run), ...(run.options.budget ? [`The user allows ${run.options.budget}% of a week’s plan per service`] : [])]),
    run.git?.on ? `Every finished step is saved in Git on this computer, on the branch ${run.git.branch}.` : '',
    run.github ? (run.github.full ? `When it was last finished, Milo pushed it to GitHub: ${run.github.full}.` : `It is not on GitHub: ${cut(run.github.note, 300)}`) : '',
    part('What happened last, newest last', run.log.slice(-20).map((l) => cut(l.text, 240))),
  ].filter(Boolean).join('\n');
}

/** The same in a few lines for the user. */
export function projectNews(run: AutoRun, live: AutoLive[]) {
  const all = stepsOf(run);
  const done = all.filter((s) => s.status === 'done');
  return list([
    run.status === 'working' ? `Working, ${PHASE[run.phase]}.` : cut(run.note || STATUS[run.status], 300),
    ...works(run, live),
    ...(all.length ? [`${done.length} of ${all.length} steps done${done.length ? `: ${done.map((s) => `“${s.title}”`).join(', ')}` : ''}.`] : []),
    ...all.filter((s) => s.status === 'waiting').slice(0, 4).map((s) => `“${s.title}” ${whyWaits(run, s)}.`),
    ...run.issues.slice(0, 3).map((i) => `Known problem: ${cut(i.split('\n')[0], 200)}`),
    ...used(run),
  ]);
}
