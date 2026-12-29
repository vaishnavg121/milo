import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Repository } from './database';
import type { AutoRuntime } from '../shared/auto';
import { rankOf, WORK, type WorkKind } from '../shared/workModels';
import { runCheck } from './autoChecks';
import type { PageLook } from './pageLook';

/**
 * What Milo knows about how well a model works, from two sources: one tiny task that every model gets, and the
 * steps it did in real projects. Jev and Milo's rules choose by it.
 */
export type ModelTest = { at: number; points: number; logic: number; page: number; tools: number; answer: number; seconds: number; note: string; /** How often it was tested. */ tries?: number };
type Results = { good: number; all: number };
export type ModelScore = {
  test?: ModelTest;
  /** The harder test, for free models that passed the small one. */
  hard?: ModelTest;
  /** Real steps: passed ones and all, older ones count less and less. */
  good?: number;
  all?: number;
  /** The same for each kind of work. */
  kinds?: Partial<Record<WorkKind, Results>>;
};

const KEY = 'auto.scores';
const DAY = 24 * 60 * 60_000;
/** Free models change behind their name; the ones that failed or were silent get another chance soon. */
const AGAIN = { free: 14 * DAY, freeFailed: DAY, hard: 30 * DAY, hardFailed: 7 * DAY };
/** The tiny test weighs as much as this many real steps. */
const TEST_WEIGHT = 3;
const KEEP = 0.85;
/** A place in Milo's list counts as much as this many real steps, until the model's own results say more. */
const LIST_WEIGHT = 2;
/** Points for the first place in the list, and what each further place takes. */
const LISTED = { first: 92, less: 4 };
/** A step of another kind says half as much. */
const OTHER_KIND = 0.5;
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
  /** The harder test: only for models that can do the small one, and seldom, because it takes many requests. */
  hardDue(model: string, now = Date.now()) {
    const { test, hard } = this.get('opencode', model);
    return (test?.points ?? 0) >= 60 && (!hard || now - hard.at > (hard.points < 40 ? AGAIN.hardFailed : AGAIN.hard));
  }
  /** Free models that did the small test at least this well, in this project or an earlier one. */
  good(points: number) {
    return Object.entries(this.all()).filter(([k, s]) => k.startsWith('opencode/') && (s.test?.points ?? 0) >= points).map(([k]) => k.slice('opencode/'.length));
  }
  anyHardDue() {
    return Object.keys(this.all()).some((k) => k.startsWith('opencode/') && this.hardDue(k.slice('opencode/'.length)));
  }
  hardTested(model: string, hard: ModelTest) {
    this.put('opencode', model, { hard });
  }
  /** A real step ended: hard ones say more than easy ones. */
  worked(runtime: AutoRuntime, model: string, passed: boolean, difficulty: 'easy' | 'normal' | 'hard', work?: WorkKind) {
    const { good = 0, all = 0 } = this.get(runtime, model);
    const weight = { easy: 0.7, normal: 1, hard: 1.5 }[difficulty];
    this.put(runtime, model, { good: good * KEEP + (passed ? weight : 0), all: all * KEEP + weight });
    if (work) this.did(runtime, model, passed, work, weight);
  }
  /** A result of one kind only: a plan or a test says nothing about building. */
  did(runtime: AutoRuntime, model: string, passed: boolean, work: WorkKind, weight = 1) {
    const { kinds = {} } = this.get(runtime, model);
    const { good, all } = kinds[work] || { good: 0, all: 0 };
    this.put(runtime, model, { kinds: { ...kinds, [work]: { good: good * KEEP + (passed ? weight : 0), all: all * KEEP + weight } } });
  }
  /** 0 to 100, or null when nothing is known. With a kind of work, what it did of that kind counts most. */
  points(runtime: AutoRuntime, model: string, work?: WorkKind): number | null {
    const { test, hard, good = 0, all = 0, kinds } = this.get(runtime, model);
    const own = (work && kinds?.[work]) || { good: 0, all: 0 };
    if (!test && !all && !own.all) return null;
    // One step that went badly says little about a model that was never tested.
    const parts = [[test ? test.points : UNTESTED[runtime === 'opencode' ? 'free' : 'plan'], TEST_WEIGHT]];
    if (hard) parts.push([hard.points, TEST_WEIGHT]);
    const steps = (r: Results, share = 1) => r.all > 0 && parts.push([(r.good / r.all) * 100, r.all * share]);
    if (own.all) {
      steps(own);
      // What is left of all its steps was work of other kinds.
      const rest = Math.max(0, all - own.all);
      if (rest > 0.01) steps({ good: Math.min(rest, Math.max(0, good - own.good)), all: rest }, OTHER_KIND);
    } else steps({ good, all });
    const place = work && runtime === 'opencode' ? rankOf(model, work) : null;
    if (place !== null) parts.push([LISTED.first - LISTED.less * place, LIST_WEIGHT]);
    return Math.round(parts.reduce((sum, [p, w]) => sum + p * w, 0) / parts.reduce((sum, [, w]) => sum + w, 0));
  }
  /** One line for Jev. */
  words(runtime: AutoRuntime, model: string, work?: WorkKind): string {
    const { test, hard, all = 0, good = 0, kinds } = this.get(runtime, model);
    const own = work && kinds?.[work];
    return [
      test ? `Milo’s small test: ${test.points} of 100 points (logic ${test.logic}/45, page ${test.page}/25, uses its tools ${test.tools}/15, keeps to the answer format ${test.answer}/15), in ${test.seconds} s.` : 'Not tested by Milo yet, which says nothing against it.',
      hard ? `Its harder test, repairing and extending a small project: ${hard.points} of 100 points.` : '',
      own && own.all >= 1 ? `Work of this kind (${WORK[work!].name.toLowerCase()}): ${Math.round((own.good / own.all) * 100)}% passed.` : '',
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

/** Only a form that needs no mending is worth the points: it saves whole turns later. */
function answerForm(said: string) {
  const block = /```json\s*\n([\s\S]*?)\n\s*```\s*$/.exec(said.trim())?.[1];
  try {
    const v = JSON.parse(block ?? said.slice(said.indexOf('{'), said.lastIndexOf('}') + 1));
    if (v?.done === true && Array.isArray(v.files)) return block ? 15 : 9;
  } catch {}
  return 0;
}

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
  const answer = answerForm(said);
  if (!answer) notes.push('did not keep to the answer format');
  return { at: Date.now(), points: logic + shown + tools + answer, logic, page: shown, tools, answer, seconds: Math.round(seconds), note: notes.join(', ') };
}

/** Weak models like to say that they are done. A real step would send them back too, so they hear it once here. */
export async function reminder(folder: string) {
  const there = new Set(await readdir(folder).catch(() => []));
  const lost = ['split.js', 'index.html'].filter((f) => !there.has(f));
  return lost.length ? `${lost.join(' and ')} ${lost.length === 1 ? 'is' : 'are'} not in the folder. Write ${lost.length === 1 ? 'it' : 'them'} now with your write tool, complete and as described. Then give the JSON answer again.` : '';
}

/** A small project with two faults and something missing. The model has to read it, find them and keep the rest as it is. */
const SHOP: Record<string, string> = {
  'prices.js': `// Prices in whole cents.
const PRICES = { pen: 150, book: 1299, lamp: 4500, bag: 2999 };

function priceOf(id) {
  if (!Object.hasOwn(PRICES, id)) throw new RangeError('Unknown item: ' + id);
  return PRICES[id];
}

module.exports = { PRICES, priceOf };
`,
  'cart.js': `const { priceOf } = require('./prices.js');

/** A cart is a list of { id, count }. The same item stands in it once. */
function add(cart, id, count = 1) {
  priceOf(id);
  if (!Number.isInteger(count) || count < 1) throw new RangeError('The count must be a whole number of at least 1.');
  const line = cart.find((l) => l.id === id);
  if (line) line.count = count;
  else cart.push({ id, count });
  return cart;
}

function remove(cart, id) {
  return cart.filter((l) => l.id !== id);
}

function subtotal(cart) {
  return cart.reduce((sum, l) => sum + priceOf(l.id) * l.count, 0);
}

module.exports = { add, remove, subtotal };
`,
  'order.js': `const { subtotal } = require('./cart.js');

const SHIPPING = 490;
const FREE_FROM = 5000;

/** Totals in whole cents. Shipping is free from 50.00 on, counted after the discount. */
function total(cart) {
  if (!cart.length) return { goods: 0, discount: 0, shipping: 0, total: 0 };
  const goods = subtotal(cart);
  const discount = 0;
  const shipping = goods > FREE_FROM ? 0 : SHIPPING;
  return { goods, discount, shipping, total: goods - discount + shipping };
}

module.exports = { total, SHIPPING, FREE_FROM };
`,
  'receipt.js': `const { priceOf } = require('./prices.js');
const { total } = require('./order.js');

const money = (cents) => (cents / 100).toFixed(2);

/** One line for each item, then the total. */
function receipt(cart, code) {
  const sums = total(cart, code);
  const lines = cart.map((l) => l.count + ' x ' + l.id + '  ' + money(priceOf(l.id) * l.count));
  return [...lines, 'Total  ' + money(sums.total)].join('\\n');
}

module.exports = { receipt, money };
`,
};
export const HARD_TRYOUT = `This folder holds a small shop in four files: prices.js, cart.js, order.js and receipt.js. Read all of them first. Then do three things, with as few changes as possible:

1. Customers report that adding an item a second time loses the first ones: after adding 2 pens and then 1 pen, the cart holds 1 pen instead of 3. Find the cause and repair it.
2. An order of exactly 50.00 still pays shipping, although shipping is free from 50.00 on. Find the cause and repair it.
3. Add discount codes. total(cart, code) in order.js takes a second, optional argument:
   - "TEN" takes 10 percent off the goods, rounded to a whole cent.
   - "PENS3" makes every third pen free. Other items do not count.
   - No code (undefined, null or an empty string) means no discount. Any other code throws a RangeError. Codes are written in capital or small letters.
   - The result has the discount in "discount", in whole cents. Whether shipping is free depends on the goods after the discount.
   - receipt(cart, code) in receipt.js shows a line "Discount  -1.50" with the amount, directly before the total, only when there is a discount.

Keep every function name, export and message that exists, and do not change prices.js. Create no other files and run nothing. Change the files with your edit or write tool. When you are done, answer with one JSON object in a \`\`\`json block and nothing after it: {"done":true,"files":["…the files you changed"],"note":"one sentence"}`;
const HARD_CHECK = `const { add, remove, subtotal } = require('./cart.js');
const { total } = require('./order.js');
const { receipt } = require('./receipt.js');
const cart = (...items) => items.reduce((c, [id, n]) => add(c, id, n), []);
const throws = (f) => { try { f(); return false; } catch (e) { return e instanceof RangeError; } };
const tests = [
  () => { const c = cart(['pen', 2], ['pen', 1]); return c.length === 1 && c[0].count === 3; },
  () => subtotal(cart(['book', 1], ['pen', 2], ['book', 1])) === 2898,
  () => remove(cart(['pen', 1], ['bag', 1]), 'pen').length === 1 && throws(() => add([], 'car', 1)) && throws(() => add([], 'pen', 0)),
  () => { const t = total([{ id: 'pen', count: 10 }, { id: 'bag', count: 1 }]); return t.goods === 4499 && t.shipping === 490 && t.total === 4989 && t.discount === 0; },
  () => { const p = require('./prices.js').PRICES; p.fifty = 5000; const t = total([{ id: 'fifty', count: 1 }]); delete p.fifty; return t.shipping === 0 && t.total === 5000; },
  () => { const t = total(cart(['book', 1]), 'TEN'); return t.discount === 130 && t.total === 1299 - 130 + 490; },
  () => total(cart(['lamp', 1], ['book', 1]), 'ten').total === 5799 - 580,
  () => { const t = total([{ id: 'pen', count: 7 }, { id: 'book', count: 3 }], 'PENS3'); return t.discount === 300; },
  () => total([{ id: 'pen', count: 2 }], 'pens3').discount === 0,
  () => { const p = require('./prices.js').PRICES; p.edge = 5200; const t = total([{ id: 'edge', count: 1 }], 'TEN'); delete p.edge; return t.shipping === 490; },
  () => throws(() => total(cart(['pen', 1]), 'NOPE')) && total(cart(['pen', 1]), '').discount === 0 && total(cart(['pen', 1]), null).discount === 0,
  () => total([]).total === 0,
  () => receipt(cart(['pen', 3]), 'PENS3') === '3 x pen  4.50\\nDiscount  -1.50\\nTotal  7.90',
  () => receipt(cart(['pen', 1])) === '1 x pen  1.50\\nTotal  6.40',
];
let good = 0;
for (const t of tests) try { if (t()) good++; } catch {}
console.log('GOOD ' + good + ' OF ' + tests.length);
`;
export async function hardFolder(folder: string) {
  for (const [name, text] of Object.entries(SHOP)) await writeFile(path.join(folder, name), text);
}
/** The harder test: hidden rules, what had to stay as it was, and the form of the answer. */
export async function judgeHard(folder: string, said: string, seconds: number, options: { env?: NodeJS.ProcessEnv; signal?: AbortSignal }): Promise<ModelTest> {
  const notes: string[] = [];
  const now = async (name: string) => (await readFile(path.join(folder, name), 'utf8').catch(() => '')).replaceAll('\r\n', '\n');
  const changed = (await Promise.all(Object.keys(SHOP).map(async (name) => ((await now(name)) === SHOP[name] ? '' : name)))).filter(Boolean);
  if (!changed.length) return { at: Date.now(), points: 0, logic: 0, page: 0, tools: 0, answer: 0, seconds: Math.round(seconds), note: 'changed nothing' };
  await writeFile(path.join(folder, 'milo-check.js'), HARD_CHECK);
  const r = await runCheck(folder, { type: 'command', command: 'node milo-check.js' }, { installs: false, timeoutMs: 15_000, env: options.env, signal: options.signal });
  const [, good, of] = /GOOD (\d+) OF (\d+)/.exec(r.detail) || [];
  // Five of the rules hold before anything is done, so only what goes beyond them earns points.
  const before = 5;
  const logic = good ? Math.round((Math.max(0, Number(good) - before) / (Number(of) - before)) * 75) : 0;
  if (!good) notes.push('its code does not run');
  else if (good !== of) notes.push(`${good} of ${of} rules right`);
  const extra = (await readdir(folder)).filter((f) => f !== 'milo-check.js' && !(f in SHOP));
  const tidy = !logic ? 0 : (changed.includes('prices.js') ? 0 : 8) + (extra.length ? 0 : 7);
  if (changed.includes('prices.js')) notes.push('changed a file it should not touch');
  if (extra.length) notes.push('left other files behind');
  const answer = logic ? answerForm(said) : 0;
  return { at: Date.now(), points: logic + tidy + Math.round((answer * 10) / 15), logic, page: 0, tools: tidy, answer, seconds: Math.round(seconds), note: notes.join(', ') };
}

export const noAnswer = (note: string): ModelTest => ({ at: Date.now(), points: 0, logic: 0, page: 0, tools: 0, answer: 0, seconds: 0, note });

/** An empty folder for tryouts, Milo's own and outside every project. */
export async function tryoutFolder(base: string) {
  await rm(base, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  await mkdir(base, { recursive: true });
  return base;
}
