import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Repository } from './database';
import type { AutoRuntime } from '../shared/auto';
import { runCheck } from './autoChecks';
import type { PageLook } from './pageLook';

/**
 * What Milo knows about how well a model works, from two sources: one tiny task that every model gets, and the
 * steps it did in real projects. Jev and Milo's rules choose by it.
 */
export type ModelTest = { at: number; points: number; logic: number; page: number; tools: number; answer: number; seconds: number; note: string; /** How often it was tested. */ tries?: number };
export type ModelScore = { test?: ModelTest; /** Real steps: passed ones and all, older ones count less and less. */ good?: number; all?: number };

const KEY = 'auto.scores';
const DAY = 24 * 60 * 60_000;
/** Free models change behind their name; the ones that failed or were silent get another chance soon. */
const AGAIN = { free: 14 * DAY, freeFailed: DAY };
/** The tiny test weighs as much as this many real steps. */
const TEST_WEIGHT = 3;
const KEEP = 0.85;
/** Taken for the small test of a model that has only real steps to show. */
const UNTESTED = { free: 65, plan: 85 };

export class AutoScores {
  constructor(private repo: Pick<Repository, 'setting' | 'saveSetting'>) {}
  private all() {
    return this.repo.setting<Record<string, ModelScore>>(KEY, {});
  }
  get(runtime: AutoRuntime, model: string): ModelScore {
    return this.all()[`${runtime}/${model}`] || {};
  }
  private put(runtime: AutoRuntime, model: string, change: Partial<ModelScore>) {
    const all = this.all();
    all[`${runtime}/${model}`] = { ...all[`${runtime}/${model}`], ...change };
    this.repo.saveSetting(KEY, all);
  }
  /** One day says little about a free service: a new result counts half, and silence today only lowers what it once showed. */
  tested(runtime: AutoRuntime, model: string, test: ModelTest) {
    const before = this.get(runtime, model).test;
    if (before?.points) {
      const silent = !test.points && !test.seconds;
      const mix = (a: number, b: number) => Math.round(silent ? a * 0.75 : (a + b) / 2);
      test = {
        ...test, points: mix(before.points, test.points), logic: mix(before.logic, test.logic), page: mix(before.page, test.page), tools: mix(before.tools, test.tools), answer: mix(before.answer, test.answer),
        seconds: silent ? before.seconds : test.seconds,
      };
    }
    this.put(runtime, model, { test: { ...test, tries: (before?.tries || (before ? 1 : 0)) + 1 } });
  }
  /** Codex and Claude models are tested once, and once more on another day when it went badly, so that testing does not use up a plan. */
  due(runtime: AutoRuntime, model: string, now = Date.now()) {
    const { test } = this.get(runtime, model);
    if (!test) return true;
    if (runtime !== 'opencode') return test.points < 40 && (test.tries || 1) < 2 && now - test.at > DAY;
    return now - test.at > (test.points < 40 ? AGAIN.freeFailed : AGAIN.free);
  }
  /** A real step ended: hard ones say more than easy ones. */
  worked(runtime: AutoRuntime, model: string, passed: boolean, difficulty: 'easy' | 'normal' | 'hard') {
    const { good = 0, all = 0 } = this.get(runtime, model);
    const weight = { easy: 0.7, normal: 1, hard: 1.5 }[difficulty];
    this.put(runtime, model, { good: good * KEEP + (passed ? weight : 0), all: all * KEEP + weight });
  }
  /** 0 to 100, or null when nothing is known. */
  points(runtime: AutoRuntime, model: string): number | null {
    const { test, good = 0, all = 0 } = this.get(runtime, model);
    if (!test && !all) return null;
    // One step that went badly says little about a model that was never tested.
    const known = test ? test.points : UNTESTED[runtime === 'opencode' ? 'free' : 'plan'];
    return Math.round((known * TEST_WEIGHT + good * 100) / (TEST_WEIGHT + all));
  }
  /** One line for Jev. */
  words(runtime: AutoRuntime, model: string): string {
    const { test, all = 0, good = 0 } = this.get(runtime, model);
    return [
      test ? `Milo’s small test: ${test.points} of 100 points (logic ${test.logic}/45, page ${test.page}/25, uses its tools ${test.tools}/15, keeps to the answer format ${test.answer}/15), in ${test.seconds} s.` : 'Not tested by Milo yet, which says nothing against it.',
      all >= 2 ? `Real steps lately: ${Math.round((good / all) * 100)}% passed.` : all ? 'Too few real steps yet to judge by.' : '',
    ].filter(Boolean).join(' ');
  }
}

/** One small job with everything a real step needs: exact rules, two files, a page, and an answer in a fixed form. */
export const TRYOUT = `Build a very small web page in this folder. Write exactly two files, "split.js" and "index.html", and nothing else.

split.js is a plain browser script, without import or export statements. It defines one global function, splitBill(totalCents, people, tipPercent), and ends with this line: if (typeof module !== 'undefined') module.exports = { splitBill };
- It returns an array with one whole number of cents for each person. The tip is added to the total and the sum is rounded to a whole cent.
- The parts add up to exactly that sum. They differ by one cent at most, and the larger parts come first.
- people that is not a whole number of at least 1, or a negative totalCents or tipPercent, throws a RangeError.

index.html loads split.js with a script element and shows a form with labelled fields for the total, the number of people and the tip, a button "Split", and the result as text below it. A wrong value shows a short message instead of an error. Its styles stand in the page. It looks tidy and works at 390 and at 1280 pixels wide, without anything from the internet.

Write both with your tool for writing or editing files, not from the command line, and do not run anything. When both files are written, answer with one JSON object in a \`\`\`json block and nothing after it: {"done":true,"files":["split.js","index.html"],"note":"one sentence"}`;

const CHECK = `const { splitBill } = require('./split.js');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fails = (...a) => { try { splitBill(...a); return false; } catch (e) { return e instanceof RangeError; } };
const tests = [
  () => same(splitBill(10000, 4, 10), [2750, 2750, 2750, 2750]),
  () => same(splitBill(1000, 3, 0), [334, 333, 333]),
  () => same(splitBill(101, 2, 0), [51, 50]),
  () => { const r = splitBill(9999, 7, 12.5), sum = Math.round(9999 * 1.125); return r.length === 7 && r.reduce((a, b) => a + b, 0) === sum && r[0] - r[6] <= 1 && r.every((x, i) => Number.isInteger(x) && (!i || r[i - 1] >= x)); },
  () => same(splitBill(0, 2, 20), [0, 0]),
  () => same(splitBill(2, 3, 0), [1, 1, 0]),
  () => fails(100, 0, 10) && fails(100, 2.5, 10),
  () => fails(-1, 2, 10) && fails(100, 2, -5),
  () => fails(100, NaN, 0),
];
let good = 0;
for (const t of tests) try { if (t()) good++; } catch {}
console.log('GOOD ' + good + ' OF ' + tests.length);
`;

/** Measures what a model left in its folder. Milo runs its own hidden tests; the model's words count only for their form. */
export async function judge(folder: string, said: string, seconds: number, options: { look?: (folder: string) => Promise<PageLook | null>; env?: NodeJS.ProcessEnv; signal?: AbortSignal }): Promise<ModelTest> {
  const there = new Set(await readdir(folder).catch(() => []));
  const script = there.has('split.js');
  const page = there.has('index.html');
  const notes: string[] = [];
  let logic = 0;
  if (script) {
    await writeFile(path.join(folder, 'milo-check.js'), CHECK);
    const r = await runCheck(folder, { type: 'command', command: 'node milo-check.js' }, { installs: false, timeoutMs: 15_000, env: options.env, signal: options.signal });
    const [, good, of] = /GOOD (\d+) OF (\d+)/.exec(r.detail) || [];
    if (good) {
      logic = Math.round((Number(good) / Number(of)) * 45);
      if (good !== of) notes.push(`${good} of ${of} rules right`);
    } else notes.push('its script does not run');
  }
  let shown = 0;
  if (page) {
    const seen = options.look ? await options.look(folder).catch(() => null) : null;
    shown = seen ? Math.max(0, 25 - 8 * seen.faults.length) : 12;
    if (seen?.faults.length) notes.push(`${seen.faults.length} fault${seen.faults.length === 1 ? '' : 's'} in its page`);
  }
  if (!script || !page) notes.push(there.size ? 'not every file was written' : 'no file was written');
  const tools = (script ? 8 : 0) + (page ? 7 : 0);
  // Only a form that needs no mending is worth the points: it saves whole turns later.
  let answer = 0;
  const block = /```json\s*\n([\s\S]*?)\n\s*```\s*$/.exec(said.trim())?.[1];
  try {
    const v = JSON.parse(block ?? said.slice(said.indexOf('{'), said.lastIndexOf('}') + 1));
    if (v?.done === true && Array.isArray(v.files)) answer = block ? 15 : 9;
  } catch {}
  if (!answer) notes.push('did not keep to the answer format');
  return { at: Date.now(), points: logic + shown + tools + answer, logic, page: shown, tools, answer, seconds: Math.round(seconds), note: notes.join(', ') };
}

/** Weak models like to say that they are done. A real step would send them back too, so they hear it once here. */
export async function reminder(folder: string) {
  const there = new Set(await readdir(folder).catch(() => []));
  const lost = ['split.js', 'index.html'].filter((f) => !there.has(f));
  return lost.length ? `${lost.join(' and ')} ${lost.length === 1 ? 'is' : 'are'} not in the folder. Write ${lost.length === 1 ? 'it' : 'them'} now with your write tool, complete and as described. Then give the JSON answer again.` : '';
}

export const noAnswer = (note: string): ModelTest => ({ at: Date.now(), points: 0, logic: 0, page: 0, tools: 0, answer: 0, seconds: 0, note });

/** An empty folder for tryouts, Milo's own and outside every project. */
export async function tryoutFolder(base: string) {
  await rm(base, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  await mkdir(base, { recursive: true });
  return base;
}
