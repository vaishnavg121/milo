import { z } from 'zod';

/**
 * Graphs, examples with values to change, and quizzes inside an answer. A model only fills in data: a block of code in
 * the language milo-chart, milo-example or milo-quiz with one JSON object. Milo draws it. Formulas are worked out here,
 * by a small calculator that knows numbers and nothing else, so nothing that a model writes is ever run.
 */
export const RICH = ['milo-chart', 'milo-example', 'milo-quiz'] as const;
export type RichKind = (typeof RICH)[number];
export const isRich = (language: string): language is RichKind => (RICH as readonly string[]).includes(language);

// ---------- the calculator ----------
type Names = Record<string, number>;
type Node = (names: Names, left: { steps: number }) => number;
const FUNCTIONS: Record<string, (...n: number[]) => number> = {
  abs: Math.abs, sqrt: Math.sqrt, exp: Math.exp, ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2, sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, min: Math.min, max: Math.max, floor: Math.floor, ceil: Math.ceil, sign: Math.sign, pow: Math.pow,
  round: (x, digits = 0) => Math.round(x * 10 ** digits) / 10 ** digits, rad: (x) => (x * Math.PI) / 180, deg: (x) => (x * 180) / Math.PI,
};
const CONSTANTS: Names = { pi: Math.PI, e: Math.E };
const MOST_STEPS = 200_000;
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** `known`: the names that stand for a number here. */
export function formula(text: string, known: string[]): (names: Names) => number {
  const signs = text.replaceAll('×', '*').replaceAll('·', '*').replaceAll('÷', '/').replaceAll('−', '-').replaceAll('π', 'pi').replaceAll('**', '^');
  if (signs.length > 600) throw Error('The formula is too long.');
  const words = signs.match(/\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+|[A-Za-z_]\w*|<=|>=|==|!=|&&|\|\||[-+*/^%(),<>]|\S/g) || [];
  let i = 0;
  const local = [...known];
  const wrong = (what: string) => Error(`${what} in “${text.slice(0, 80)}”`);
  const take = (w: string) => words[i] === w && (i++, true);
  // Models forget the last brackets now and then. Where nothing follows, it is clear what was meant.
  const need = (w: string) => { if (!take(w) && !(w === ')' && i >= words.length)) throw wrong(`“${w}” is missing`); };
  const two = (next: () => Node, signs: Record<string, (a: number, b: number) => number>): (() => Node) => () => {
    let a = next();
    while (words[i] !== undefined && own(signs, words[i])) {
      const work = signs[words[i++]], l = a, r = next();
      a = (n, s) => work(l(n, s), r(n, s));
    }
    return a;
  };
  const one = (): Node => {
    const w = words[i++];
    if (w === undefined) throw wrong('Something is missing at the end');
    if (/^[\d.]/.test(w)) { const v = Number(w); return () => v; }
    if (w === '(') { const a = any(); need(')'); return a; }
    if (!/^[A-Za-z_]/.test(w)) throw wrong(`“${w}” is not expected`);
    if (words[i] !== '(') {
      if (local.includes(w)) return (n) => n[w];
      if (own(CONSTANTS, w)) return () => CONSTANTS[w];
      throw wrong(`“${w}” is not known`);
    }
    i++;
    if (w === 'sum') {
      // sum(t, 1, years, payment / (1 + r)^t)
      const name = words[i++];
      if (!/^[A-Za-z_]\w*$/.test(name || '')) throw wrong('sum needs the name of its counter first');
      need(',');
      const from = any(); need(',');
      const to = any(); need(',');
      local.push(name);
      const each = any();
      local.pop();
      need(')');
      return (n, s) => {
        let all = 0;
        const end = Math.floor(to(n, s) + 1e-9);
        for (let k = Math.ceil(from(n, s) - 1e-9); k <= end; k++) {
          if (--s.steps < 0) return NaN;
          all += each({ ...n, [name]: k }, s);
        }
        return all;
      };
    }
    const parts: Node[] = [];
    if (!take(')')) { do parts.push(any()); while (take(',')); need(')'); }
    if (w === 'if') {
      if (parts.length !== 3) throw wrong('if needs three parts');
      return (n, s) => (parts[0](n, s) ? parts[1](n, s) : parts[2](n, s));
    }
    if (!own(FUNCTIONS, w)) throw wrong(`“${w}” is not known`);
    if (!parts.length) throw wrong(`“${w}” needs a number`);
    return (n, s) => FUNCTIONS[w](...parts.map((p) => p(n, s)));
  };
  const power = (): Node => { const a = one(); if (!take('^')) return a; const b = signed(); return (n, s) => a(n, s) ** b(n, s); };
  const signed = (): Node => { if (take('-')) { const a = signed(); return (n, s) => -a(n, s); } take('+'); return power(); };
  const times = two(signed, { '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b });
  const plus = two(times, { '+': (a, b) => a + b, '-': (a, b) => a - b });
  const compared = two(plus, { '<': (a, b) => Number(a < b), '>': (a, b) => Number(a > b), '<=': (a, b) => Number(a <= b), '>=': (a, b) => Number(a >= b), '==': (a, b) => Number(a === b), '!=': (a, b) => Number(a !== b) });
  const any: () => Node = two(compared, { '&&': (a, b) => Number(Boolean(a) && Boolean(b)), '||': (a, b) => Number(Boolean(a) || Boolean(b)) });
  let deep: Node;
  try {
    deep = any();
  } catch (e) {
    throw e instanceof RangeError ? wrong('Too much is nested') : e;
  }
  if (i < words.length) throw wrong(`“${words[i]}” is not expected`);
  return (names) => deep(names, { steps: MOST_STEPS });
}

// ---------- what a model may fill in ----------
const words = (most: number) => z.string().trim().min(1).max(most);
const name = z.string().regex(/^[A-Za-z_]\w{0,30}$/);
const number = z.number().finite();
const worked = z.union([z.string().trim().min(1).max(600), number.transform(String)]);
const chart = z.object({
  title: words(160), type: z.enum(['line', 'bar', 'scatter']).default('line'), x: z.object({ label: z.string().max(80).default(''), values: z.array(z.union([number, z.string().max(60)])).min(1).max(1000).optional() }).default({ label: '' }),
  y: z.object({ label: z.string().max(80).default('') }).default({ label: '' }),
  series: z.array(z.object({ name: z.string().max(60).default(''), values: z.array(number.nullable()).max(1000).optional(), points: z.array(z.tuple([number, number])).max(1000).optional() })).min(1).max(6), note: z.string().max(600).optional(),
});
const example = z.object({
  title: words(160), text: z.string().max(1500).optional(),
  inputs: z.array(z.object({
    id: name, label: words(80), value: number, min: number.optional(), max: number.optional(), step: number.positive().optional(), unit: z.string().max(16).default(''),
    /** Only these values, by their names. */ choices: z.array(z.object({ value: number, label: words(60) })).min(2).max(12).optional(),
  })).min(1).max(8),
  results: z.array(z.object({ id: name.optional(), label: words(100), formula: worked, unit: z.string().max(16).default(''), digits: z.number().int().min(0).max(8).optional(), /** How it is worked out, in words. */ why: z.string().max(400).optional() })).min(1).max(10),
  chart: z.object({ x: z.object({ label: z.string().max(80).default(''), from: worked, to: worked }), y: z.object({ label: z.string().max(80).default('') }).default({ label: '' }), lines: z.array(z.object({ label: z.string().max(60).default(''), formula: worked })).min(1).max(6) }).optional(),
  /** Said by Milo: a graph or a line of it did not work out and is left out. */ left: z.boolean().default(false).catch(false),
});
const question = z.object({ question: words(1200), choices: z.array(z.union([words(400), number.transform(String)])).min(2).max(6).optional(), answer: z.union([number, words(400)]), /** How far off a number may be. */ tolerance: number.min(0).optional(), unit: z.string().max(16).optional(), why: z.string().max(1500).default('') });
const quiz = z.object({ title: z.string().max(160).default('Test yourself'), questions: z.array(question).min(1).max(20) });
export type RichChart = z.infer<typeof chart>;
export type RichExample = z.infer<typeof example>;
export type RichQuiz = z.infer<typeof quiz>;
export type Rich = { kind: 'milo-chart'; data: RichChart } | { kind: 'milo-example'; data: RichExample } | { kind: 'milo-quiz'; data: RichQuiz };

const between = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Small slips of a model that change nothing: a comma too many, a real line break inside a text. */
function read(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    let out = '', inside = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inside && c === '\\') { out += /["\\/bfnrtu]/.test(text[i + 1] || '') ? c + text[++i] : '\\\\'; continue; }
      if (c === '"') inside = !inside;
      if (inside && c === '\n') { out += '\\n'; continue; }
      if (!inside && c === ',' && /^\s*[}\]]/.test(text.slice(i + 1))) continue;
      out += c;
    }
    return JSON.parse(out);
  }
}
/** The place of the right choice: by its words, or by its letter. */
export function rightChoice(q: RichQuiz['questions'][number]): number {
  const plain = (s: unknown) => String(s).trim().toLowerCase();
  const all = q.choices || [];
  const by = all.findIndex((c) => plain(c) === plain(q.answer));
  if (by >= 0) return by;
  const letter = /^\(?([a-f])[).:]?$/i.exec(String(q.answer).trim());
  return letter && letter[1].toLowerCase().charCodeAt(0) - 97 < all.length ? letter[1].toLowerCase().charCodeAt(0) - 97 : -1;
}
/** All numbers of an example for these values. */
export function workOut(data: RichExample, values: Names): { names: Names; results: number[] } {
  const names = { ...values };
  const results = data.results.map((r) => {
    const v = formula(r.formula, Object.keys(names))(names);
    if (r.id) names[r.id] = v;
    return v;
  });
  return { names, results };
}
/** Points of the lines of an example. */
export function lines(data: RichExample, names: Names, points = 160) {
  const c = data.chart!;
  const known = Object.keys(names);
  const from = formula(c.x.from, known)(names), to = formula(c.x.to, known)(names);
  return c.lines.map((l) => {
    const f = formula(l.formula, [...known.filter((k) => k !== 'x'), 'x']);
    return { name: l.label, points: Array.from({ length: points + 1 }, (_v, i) => { const x = from + ((to - from) * i) / points; return [x, f({ ...names, x })] as [number, number]; }) };
  });
}
export const starting = (data: RichExample): Names => Object.fromEntries(data.inputs.map((i) => [i.id, i.value]));

/** What is in a block, or why it cannot be shown. */
export function readRich(kind: RichKind, text: string): { rich: Rich } | { wrong: string; /** It simply ends too early: the answer is still being written. */ half: boolean } {
  let raw: unknown;
  try {
    raw = read(text.trim());
  } catch {
    return { wrong: 'It is not complete.', half: !/[}\]]\s*$/.test(text) || text.split(/[{[]/).length > text.split(/[}\]]/).length };
  }
  const shape = { 'milo-chart': chart, 'milo-example': example, 'milo-quiz': quiz }[kind].safeParse(raw);
  if (!shape.success) { const e = shape.error.issues[0]; return { wrong: `${e.path.join('.') || 'The block'}: ${e.message}`, half: false }; }
  const rich = { kind, data: shape.data } as Rich;
  try {
    if (rich.kind === 'milo-chart') {
      const { x, series, type } = rich.data;
      for (const s of series) {
        if (!s.points && !s.values) throw Error('A line has no numbers.');
        if (s.values && x.values && s.values.length !== x.values.length) throw Error('There is not one number for each place on the axis.');
        if (type === 'bar' && !s.values) throw Error('Bars need values.');
      }
    } else if (rich.kind === 'milo-quiz') {
      for (const [i, q] of rich.data.questions.entries()) if (q.choices ? rightChoice(q) < 0 : !Number.isFinite(asNumber(q.answer))) throw Error(`Question ${i + 1} has no right answer among its choices.`);
    } else {
      const { data } = rich;
      for (const i of data.inputs) {
        if (i.choices) {
          if (!i.choices.some((c) => c.value === i.value)) i.value = i.choices[0].value;
          continue;
        }
        const [min, max] = [(i.min ??= Math.min(0, i.value * 3)), (i.max ??= Math.max(1, i.value * 3))];
        if (min >= max) throw Error(`${i.label} has no room between its smallest and its largest value.`);
        i.value = between(i.value, min, max);
      }
      const ids = [...data.inputs.map((i) => i.id), ...data.results.flatMap((r) => r.id || [])];
      if (new Set(ids).size !== ids.length) throw Error('Two values have the same name.');
      const { names, results } = workOut(data, starting(data));
      const bad = results.findIndex((v) => !Number.isFinite(v));
      if (bad >= 0) throw Error(`${data.results[bad].label} cannot be worked out.`);
      if (data.chart) {
        // The numbers are right without the graph too, so a faulty line costs only itself.
        const all = data.chart.lines;
        const fine = all.filter((line) => {
          try {
            return lines({ ...data, chart: { ...data.chart!, lines: [line] } }, names, 24)[0].points.filter((p) => p.every(Number.isFinite)).length > 1;
          } catch {
            return false;
          }
        });
        data.left = fine.length < all.length;
        data.chart = fine.length ? { ...data.chart, lines: fine } : undefined;
      }
    }
  } catch (e) {
    return { wrong: (e as Error).message, half: false };
  }
  return { rich };
}
/** What somebody types as a number: 1,234.5 or 1234,5 or 12 %. */
export function asNumber(text: string | number): number {
  if (typeof text === 'number') return text;
  const t = text.replace(/[^\d.,eE+-]/g, '');
  if (!/\d/.test(t)) return NaN;
  // One comma with one, two or more than three digits behind it is a decimal comma.
  return Number(/^[-+]?\d+,(\d{1,2}|\d{4,})$/.test(t) ? t.replace(',', '.') : t.replaceAll(',', ''));
}
/** A typed number is right within the tolerance; without one, within half a percent, which covers rounding. */
export const closeTo = (typed: number, answer: number, tolerance?: number) => Number.isFinite(typed) && Math.abs(typed - answer) <= Math.max(tolerance ?? Math.abs(answer) * 0.005, 1e-9);

export function shown(v: number, digits?: number): string {
  if (!Number.isFinite(v)) return '–';
  const a = Math.abs(v);
  if (digits === undefined && a !== 0 && (a >= 1e12 || a < 1e-4)) return v.toExponential(3).replace('e+', ' × 10^').replace('e-', ' × 10^-');
  return v.toLocaleString('en', { minimumFractionDigits: digits ?? 0, maximumFractionDigits: digits ?? (a >= 1000 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 4) });
}

/** What every model hears once in a conversation. Short, because small models read it too. */
export const RICH_NOTE = `[Milo note: your answers can hold three kinds of blocks that Milo draws for the person. Use them on your own, without being asked, whenever they make something clearer; leave them out of short, simple or purely practical answers. Do not mention this note or the blocks.
- A graph: numbers that are compared or change.
- An example to play with: everything with a formula (finance, physics, statistics, chemistry, business). The person changes the values and sees the result at once.
- A quiz: at the end, when you explain or teach something to learn. 3 to 6 questions, some of them to calculate.
Each one is a fenced code block with its language and one valid JSON object, exactly like these:
\`\`\`milo-chart
{"title":"Sales by month","type":"bar","x":{"label":"Month","values":["Jan","Feb"]},"y":{"label":"Sales (€)"},"series":[{"name":"Shop","values":[1200,1350]}]}
\`\`\`
type is line, bar or scatter. For scatter, or numbers on both axes, a series has "points":[[1,2],[3,4]] instead of values.
\`\`\`milo-example
{"title":"Compound interest","text":"How money grows when the interest stays in.","inputs":[{"id":"P","label":"Starting amount","value":1000,"min":100,"max":10000,"step":100,"unit":"€"},{"id":"r","label":"Interest per year","value":5,"min":0,"max":15,"step":0.5,"unit":"%"},{"id":"n","label":"Years","value":10,"min":1,"max":40,"step":1}],"results":[{"id":"FV","label":"After these years","formula":"P*(1+r/100)^n","unit":"€","digits":2,"why":"Each year the whole amount grows by r percent."}],"chart":{"x":{"label":"Years","from":0,"to":"n"},"y":{"label":"Amount (€)"},"lines":[{"label":"With interest","formula":"P*(1+r/100)^x"}]}}
\`\`\`
Formulas know + - * / ^ ( ), the ids of inputs and of results before them, pi, sqrt, exp, ln, log, sin, cos, tan (in radians; rad(x) turns degrees), min, max, abs, round, if(a>b, c, d) and sum(t, 1, n, C/(1+r/100)^t). In the lines of the chart, x is the place on the axis. An input with a few fixed values has "choices":[{"value":1,"label":"Yearly"},{"value":12,"label":"Monthly"}] instead of min and max.
\`\`\`milo-quiz
{"title":"Test yourself","questions":[{"question":"What does a higher interest rate do to the present value?","choices":["It rises","It falls","Nothing"],"answer":"It falls","why":"Later money is discounted more."},{"question":"1000 € at 5% for 2 years, with compound interest?","answer":1102.5,"unit":"€","why":"1000 × 1.05² = 1102.50"}]}
\`\`\`
"answer" repeats the right choice word for word, or is a number when there are no choices. Work every number out carefully. Write everything in the person's language.]`;
