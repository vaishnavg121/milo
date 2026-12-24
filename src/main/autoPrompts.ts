import { AUTO_LIMITS, checkText, type AutoAttempt, type AutoCheckResult, type AutoRun, type AutoStep } from '../shared/auto';

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}\n[…]` : text);
const list = (items: string[]) => items.map((i) => `- ${i}`).join('\n');
const section = (title: string, text: string) => (text.trim() ? `# ${title}\n${text.trim()}` : '');
const join = (...parts: string[]) => parts.filter(Boolean).join('\n\n');

const CHECKS = `Checks prove that a step works. Milo runs them itself in the project folder, and a step is done only when they all pass.
- {"type":"command","command":"npm test"}: one simple command that ends by itself with exit code 0 when all is well. No &&, pipes, redirects, variables or single quotes, and nothing that keeps running, such as a server or a watcher. Only what an agent may run without the user: the project's own scripts and tests, for example "node --test", "npm run build", "python -m unittest". No inline code (node -e, python -c): put it in a test file that the step creates. Not npx: use the npm scripts "test" and "build".
- {"type":"file","path":"index.html"}: the file exists and is not empty.
Prefer checks that run the real behaviour. A file check alone is right only when nothing can be run. For a web page, plan its logic in a script file of its own that a Node test can load, and check that test too.`;

const POLICY = (installs: boolean) => `Nobody is there to approve anything. Milo refuses these, whoever asks: deleting files, pushing or publishing, anything outside the project folder, secrets and paid services${installs ? '. Installing packages by name from the npm registry is allowed' : ', and installing packages: use only what is already installed or built into the platform'}. When a command is rejected, that is one of these rules or a command Milo cannot read safely: do not repeat it, use a simpler command. Run one plain command at a time: its output and exit code come back by themselves. To rewrite a file, edit it in place with your edit tool: never delete it to add it again, and do not write files from the command line. No inline code (node -e, python -c) and no loops: put the code in a file and run that.${process.platform === 'win32' ? ' If npm does not start in PowerShell, call npm.cmd. Tests make no temporary folders inside the project (tempfile, mkdtemp): made in the sandbox, they stay locked for the user. Use memory, or a file with a fixed name in the test folder.' : ''}`;

const ASK = `Work without the user. When something is unclear, take the most sensible reading, note it in "assumptions" and go on; use a mock or a placeholder where a key or an account is missing. Only when nothing useful can be done without the user, answer with "ask": {"reason":"secret|payment|account|publish|delete|unclear","question":"…"} and leave the rest out or empty.`;

const ANSWER = 'Answer with one JSON object in a ```json block and nothing after it.';

const stepLine = (s: AutoStep, n: number) =>
  `${n + 1}. [${s.status}] ${s.title}: ${cut(s.goal, 600)}${s.checks.length ? ` Checks: ${s.checks.map(checkText).join('; ')}.` : ''}${s.verdict ? ` Result: ${cut(s.verdict, 400)}` : ''}`;
export const stepsText = (run: AutoRun) => run.steps.filter((s) => s.kind === 'build' && s.status !== 'replaced').map(stepLine).join('\n');

/** Everything a lead needs that has not heard about this project yet. */
export function leadBrief(run: AutoRun) {
  return join(
    'You are the lead agent in Milo Auto Mode. You turn a project statement into a finished prototype without the user. You read the project and think; other agents do the work. You plan the steps, write the complete prompt for each one, and judge the results. You cannot edit files yourself. Milo picks the agent and model for each step, runs the checks and keeps the limits.',
    POLICY(run.options.installs),
    ASK,
    section('Project statement', run.statement),
    section('What the user added since (newest last; it wins over the statement)', list(run.instructions)),
    section('The project so far', run.summary),
    section('Assumptions so far', list(run.assumptions)),
    section('Steps so far', stepsText(run)),
    section('Files of the finished steps', list(doneSteps(run))),
  );
}

const PROMPTS = `Prompts are for another agent that knows nothing of this conversation: say what exists, what to build, in which files, how it should behave and look, and how it is checked. Milo adds the finished steps with their files and, for a fix, what was tried and the output of the failed checks, so do not repeat those. Leave the choice of model to Milo.`;

export function planRequest(run: AutoRun) {
  const again = run.steps.some((s) => s.status === 'done');
  return join(
    again ? '# Now: plan what is left' : '# Now: plan the project',
    run.issues.length ? `The finished prototype was tested. Plan the fixes for these problems:\n${list(run.issues)}` : '',
    'Look at the project folder first. Then plan as few steps as the work really needs, each a complete piece that can be checked: a small project is one or two steps. Do not plan a separate testing step at the end, because Milo has the prototype tested by another agent.',
    again ? 'List only new steps. Work that is already done stays. When nothing needs to be built (the user only asked something), leave "steps" out and answer in "summary".' : '',
    CHECKS,
    PROMPTS,
    `${ANSWER}
{"summary":"${again ? 'the whole prototype as it will be after these steps' : 'what will be built'}, for the user, in plain words","assumptions":["…"],"howToRun":"how the user opens or starts the finished prototype itself, not its tests","steps":[{"title":"…","goal":"…","difficulty":"easy|normal|hard","checks":[…]}],"prompt":"the complete prompt for the first step"}
At most ${AUTO_LIMITS.steps} steps.`,
  );
}

const checkLine = (r: AutoCheckResult) => `- ${checkText(r.check)}: ${r.status}${r.detail && r.status !== 'passed' ? `\n${cut(r.detail, 3500)}` : ''}`;

export function reviewRequest(run: AutoRun, step: AutoStep, attempt: AutoAttempt, fixesLeft: number) {
  const next = run.steps.find((s) => s.status === 'waiting');
  return join(
    `# Now: judge the step “${step.title}”`,
    section('Goal', step.goal),
    `Done by ${attempt.pick.modelName}.`,
    attempt.problem ? `The turn had a problem: ${attempt.problem}` : '',
    section('Its report', cut(attempt.report || '(no report)', 5000)),
    attempt.files.length ? `Changed files: ${attempt.files.slice(0, 40).join(', ')}` : '',
    attempt.refused.length ? `Milo refused:\n${list(attempt.refused.slice(0, 10))}` : '',
    `Milo ran the checks:\n${attempt.checks.map(checkLine).join('\n')}`,
    'Read the changed files where you need to. Do not take the report’s word for it. This is a prototype: working and complete matters more than perfect.',
    `- "accept": all checks passed and the goal is met. ${next ? `Give the complete prompt for the next step, “${next.title}”.` : 'It was the last step, so no prompt is needed.'}`,
    fixesLeft > 0
      ? `- "fix": only for something that the goal asks for, or that a user would soon notice, such as a crash on something they can type or an error that does not say what is wrong. When every check passed and only polish or rare cases are left, accept, and mention them in "reason". Give the prompt for the fix: what is wrong and what to change. Another agent may get it; Milo adds the step’s goal, the last report and the failed output. ${fixesLeft} fix${fixesLeft === 1 ? '' : 'es'} left.`
      : '- "fix" is not possible any more for this step.',
    '- "replan": this way does not work. Give new "steps" that replace this step and everything after it, and the complete prompt for the first one.',
    'If a check itself is wrong (not the work), give the right "checks" for this step along with "accept"; Milo runs them and accepts only if they pass.',
    next || fixesLeft <= 0 ? CHECKS : '',
    `${ANSWER}
{"verdict":"accept|fix|replan","reason":"one or two sentences","prompt":"…","steps":[…only for replan…],"checks":[…only when the checks were wrong…],"assumptions":["…new ones…"],"howToRun":"…only if the way to open the prototype itself changed, never how to run its tests…"}`,
  );
}

const names = (files: string[], max = 15) => `${files.slice(0, max).join(', ')}${files.length > max ? ` and ${files.length - max} more` : ''}`;
const filesOf = (step: AutoStep) => [...new Set(step.attempts.flatMap((a) => a.files))];
const doneSteps = (run: AutoRun, except?: AutoStep) =>
  run.steps.filter((s) => s.kind === 'build' && s.status === 'done' && s !== except).map((s) => `${s.title}${filesOf(s).length ? `: ${names(filesOf(s))}` : ''}`);

/**
 * What passes from one agent to the next, in any direction between services. Milo writes it from its own
 * records, so it costs no extra model call and does not depend on what an agent remembers to say.
 * `since` is how many attempts at this step the agent has already seen: its own conversation holds those.
 */
export function handoff(run: AutoRun, step: AutoStep, since: number, name: (pick: AutoAttempt['pick']) => string) {
  const fresh = since === 0;
  const seen = step.attempts.slice(since);
  const tries = seen.map((a, i) => {
    const latest = i === seen.length - 1;
    const failed = a.checks.filter((c) => c.status !== 'passed');
    return [
      `${since + i + 1}. ${name(a.pick)}${a.interrupted ? ' started and was interrupted' : ''}.${a.files.length ? ` Changed: ${names(a.files)}.` : ' No changed files were seen.'}${a.problem ? ` Problem: ${cut(a.problem, 300)}` : ''}`,
      a.report ? `Its report: ${cut(a.report, latest ? 1800 : 300)}` : '',
      failed.length ? `Checks that did not pass:\n${failed.map((c) => `- ${checkText(c.check)}: ${c.status}${latest && c.detail ? `\n${c.detail.slice(-1500)}` : ''}`).join('\n')}` : '',
      latest && a.refused.length ? `Milo refused: ${a.refused.slice(0, 5).map((r) => cut(r, 160)).join('; ')}` : '',
    ].filter(Boolean).join('\n');
  });
  const body = join(
    fresh && step.attempts.length ? `The step is “${step.title}”: ${cut(step.goal, 1500)}` : '',
    fresh && doneSteps(run, step).length ? `Finished before this step, with their files:\n${list(doneSteps(run, step))}` : '',
    tries.length ? `${fresh ? 'Other agents already worked on this step' : 'Since your last turn, other agents worked on this step'}. Go on from what is in the folder instead of starting over:\n${tries.join('\n')}` : '',
  );
  return body && `# Handoff, from Milo’s own records\n${body}`;
}

/** What every working agent hears after the lead's prompt. */
export function workerRules(run: AutoRun, step: AutoStep) {
  return join(
    '---',
    `You work in the project folder without the user. ${POLICY(run.options.installs)} If something is refused, find another way.`,
    `Finish the whole step now. Milo then runs these checks itself:\n${list(step.checks.map(checkText))}\nRun them yourself first and fix what fails. Never weaken or fake a test to make it pass. Stop every server or other program that you start.`,
    run.instructions.length ? `The user also said:\n${list(run.instructions.slice(-10))}` : '',
    'End with a short report: what you did, what you checked with which result, and what is not done or not certain.',
  );
}

export const stepPrompt = (run: AutoRun, step: AutoStep) =>
  join(section('Project', run.summary || run.statement), section(`This step: ${step.title}`, step.goal));

const TEST_ANSWER = `${ANSWER}
{"works":true,"summary":"what you tried and what happened","issues":[{"title":"…","detail":"how to see it, and what should happen instead","severity":"blocker|minor"}],"untested":["what you could not try, and why"]}
"works" is false only if you found that something a user would do does not work. A blocker is something the user asked for that is missing, or that is broken or misleading in ordinary use; everything else is minor. Something that you could not try is neither an issue nor a reason for "works": false: judge it from the code and its tests, and list it in "untested".`;
export function testRequest(run: AutoRun, page: string | null = null) {
  return join(
    'You are the tester in Milo Auto Mode. Other agents say that this prototype is finished. Find out whether that is true, as a critical user would.',
    section('Project statement', run.statement),
    section('What the user added since', list(run.instructions)),
    section('What was built', run.summary),
    section('How to run it', run.howToRun),
    section('Assumptions the team made (not problems by themselves)', list(run.assumptions)),
    section('The page in a browser (facts from Milo; you have no browser yourself)', page || ''),
    section('Steps', stepsText(run)),
    `Read the code, run the tests and really use the prototype where you can, also with wrong and unusual input; for a web page that saves data, also what happens when it is open in two tabs. You may add tests, as real ones that belong to the project and pass: files cannot be deleted afterwards, so leave no trial files. Do not change the program itself: report the problems. ${POLICY(run.options.installs)} Stop every program that you start.`,
    TEST_ANSWER,
  );
}

export const unreadable = (error: string) => `Milo could not read that answer: ${error}\n\nGive the whole answer again. ${ANSWER} Escape quotes and line breaks inside strings.`;
export const goOn = 'The user is not there, and this can be decided without them. Take the most sensible assumption, list it in "assumptions", and give the complete answer now, without "ask".';
