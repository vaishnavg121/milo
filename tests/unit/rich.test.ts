// Graphs, examples and quizzes inside an answer: the calculator, what is accepted, and who is told about them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { withRich } from '../../src/main/richAnswers';
import { DURATION } from '../fixtures/richReal';
import { RICH_NOTE, asNumber, closeTo, formula, isRich, lines, readRich, rightChoice, shown, starting, workOut, type RichExample, type RichQuiz } from '../../src/shared/rich';

const calc = (text: string, names: Record<string, number> = {}) => formula(text, Object.keys(names))(names);

test('the calculator knows the rules of arithmetic, and money and physics come out right', () => {
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) <= Math.abs(b) * 1e-9 + 1e-12, `${a} is not ${b}`);
  near(calc('1+2*3^2'), 19); near(calc('-2^2'), -4); near(calc('2^3^2'), 512); near(calc('2^-1'), 0.5); near(calc('10-4-3'), 3); near(calc('12/3/2'), 2); near(calc('(1+2)*-3'), -9); near(calc('1.5e3 + .5'), 1500.5);
  near(calc('P*(1+r/100)^n', { P: 1000, r: 5, n: 10 }), 1628.894626777442);
  near(calc('sum(t, 1, n, C/(1+r/100)^t) + F/(1+r/100)^n', { C: 50, F: 1000, r: 5, n: 10 }), 1000);
  near(calc('v^2*sin(2*rad(a))/9.81', { v: 21, a: 45 }), 441 / 9.81);
  near(calc('if(x > 3 && x <= 5, 1, 2)', { x: 5 }), 1); near(calc('round(2.345, 2)'), 2.35); near(calc('2 × 3 ÷ 4 − 1'), 0.5); near(calc('max(1, min(5, 3))'), 3); near(calc('x**2', { x: 3 }), 9);
});
test('nothing but arithmetic is possible in a formula, and none of them can hold Milo up', () => {
  for (const bad of ['process.exit()', 'constructor', 'x.y', 'toString(1)', '__proto__', 'valueOf()', 'alert(1)', '1+', '(1 2', '(1+', '1 2', 'sum(1, 2, 3, 4)', 'sqrt()', 'a=1', '"x"', '[1]', '`1`', 'if(1,2)', '1'.repeat(700), '('.repeat(500)]) assert.throws(() => calc(bad), Error, bad);
  const before = Date.now();
  assert.ok(Number.isNaN(calc('sum(a, 1, 1e9, sum(b, 1, 1e9, a*b))')));
  assert.ok(Date.now() - before < 2000);
});

const example = (more = {}) => JSON.stringify({ title: 'Interest', inputs: [{ id: 'P', label: 'Start', value: 1000, min: 0, max: 5000, unit: '€' }, { id: 'n', label: 'Years', value: 99, min: 1, max: 40, step: 1 }], results: [{ id: 'F', label: 'End', formula: 'P*1.05^n' }, { label: 'Won', formula: 'F-P' }], chart: { x: { label: 'Years', from: 0, to: 'n' }, lines: [{ label: 'Money', formula: 'P*1.05^x' }] }, ...more });
test('the examples in the note are all right themselves', () => {
  const found = [...RICH_NOTE.matchAll(/```(milo-\w+)\n([\s\S]*?)\n```/g)];
  assert.deepEqual(found.map((f) => f[1]), ['milo-chart', 'milo-example', 'milo-quiz']);
  for (const [, kind, text] of found) assert.ok(isRich(kind) && 'rich' in readRich(kind, text), kind);
  assert.ok(RICH_NOTE.length < 4400, 'small models read it too');
});
test('an example is worked out from its values, and its lines follow', () => {
  const r = readRich('milo-example', example());
  assert.ok('rich' in r);
  const data = r.rich.data as RichExample;
  assert.equal(data.inputs[1].value, 40, 'kept within its limits');
  const { names, results } = workOut(data, { ...starting(data), n: 2 });
  assert.ok(Math.abs(results[0] - 1102.5) < 1e-9 && Math.abs(results[1] - 102.5) < 1e-9);
  const [line] = lines(data, names, 10);
  assert.deepEqual([line.points.length, line.points[0], line.points[10][0]], [11, [0, 1000], 2]);
});
test('what a free model really wrote is shown, with its list to choose from', () => {
  const r = readRich('milo-example', DURATION);
  assert.ok('rich' in r, JSON.stringify(r));
  const data = r.rich.data as RichExample;
  const at = (v: Record<string, number>) => Object.fromEntries(workOut(data, { ...starting(data), ...v }).results.map((n, i) => [data.results[i].id, n]));
  assert.ok(Math.abs(at({}).price - 1000) < 1e-6 && Math.abs(at({}).modDur - 7.7217) < 1e-3);
  assert.ok(Math.abs(at({ freq: 2 }).modDur - 7.7946) < 1e-3, 'paid twice a year');
  assert.deepEqual([data.inputs[4].choices!.length, data.chart!.lines.length, data.left], [3, 2, false]);
  const faulty = readRich('milo-example', example({ chart: { x: { from: 0, to: 9 }, lines: [{ formula: 'nobody*x' }, { formula: 'P*x' }] } }));
  assert.ok('rich' in faulty && (faulty.rich.data as RichExample).left && (faulty.rich.data as RichExample).chart!.lines.length === 1);
});
test('slips that change nothing are overlooked, and what is wrong is said', () => {
  assert.ok('rich' in readRich('milo-quiz', '{"questions":[{"question":"Is\n2 + 2 = 4?","choices":["Yes","No",],"answer":"yes","why":"\\(2+2\\)",},]}'));
  const half = readRich('milo-example', example().slice(0, 120));
  assert.ok('wrong' in half && half.half);
  const wrong = (kind: 'milo-example' | 'milo-quiz' | 'milo-chart', text: string) => { const r = readRich(kind, text); assert.ok('wrong' in r && !r.half, text); return r.wrong; };
  assert.match(wrong('milo-example', example({ results: [{ label: 'End', formula: 'Q*2' }] })), /“Q” is not known/);
  assert.match(wrong('milo-example', example({ results: [{ label: 'End', formula: '1/0' }] })), /End cannot be worked out/);
  assert.match(wrong('milo-quiz', '{"questions":[{"question":"?","choices":["a1","b1"],"answer":"c1"}]}'), /Question 1 has no right answer/);
  assert.match(wrong('milo-chart', '{"title":"x","x":{"label":"","values":["a","b"]},"series":[{"values":[1]}]}'), /one number for each place/);
});
test('the right choice and typed numbers are found the way people write them', () => {
  const q = (choices: string[], answer: string | number) => rightChoice({ question: '?', choices, answer, why: '' } as RichQuiz['questions'][number]);
  assert.deepEqual([q(['1', '2', '3'], 2), q(['Up', 'Down'], ' down'), q(['Up', 'Down'], 'B'), q(['Up', 'Down'], 'C'), q(['B', 'A'], 'A')], [1, 1, 1, -1, 1]);
  assert.deepEqual(['1,234.5', '1234,5', '12 %', '€ 1,000', '-3', 'x', '1,102.50 €'].map(asNumber), [1234.5, 1234.5, 12, 1000, -3, NaN, 1102.5]);
  assert.ok(closeTo(1102, 1102.5) && !closeTo(1100, 1100.5, 0.1) && !closeTo(NaN, 0) && !closeTo(1, 0));
  assert.deepEqual([shown(1628.894), shown(1628.894, 2), shown(0.04567), shown(NaN)], ['1,629', '1,628.89', '0.0457', '–']);
});
test('each agent is told once, and again when it lost what it knew; agents that build are not', async () => {
  const kept = new Map<string, unknown>();
  const repo = { setting: (k: string, or: unknown) => (kept.has(k) ? kept.get(k) : or), saveSetting: (k: string, v: unknown) => void kept.set(k, v) } as never;
  let told = 0;
  const other = async () => ({ text: 'Notes.', files: ['a'], delivered: () => void told++ });
  const first = await withRich(repo, 'c', 'codex', false, other());
  assert.ok(first!.text!.startsWith('Notes.') && first!.text!.includes('milo-quiz') && first!.files[0] === 'a');
  assert.ok((await withRich(repo, 'c', 'codex', false, other()))!.text!.includes('milo-quiz'), 'it did not arrive yet');
  first!.delivered();
  assert.equal(told, 1);
  assert.equal(await withRich(repo, 'c', 'codex', false, Promise.resolve(null)), null);
  assert.ok((await withRich(repo, 'c', 'opencode', false, Promise.resolve(null)))!.text);
  assert.ok((await withRich(repo, 'c', 'codex', true, Promise.resolve(null)))!.text, 'after a change of agents');
  kept.set('chat.compacted/c/codex', 'now');
  assert.ok((await withRich(repo, 'c', 'codex', false, Promise.resolve(null)))!.text);
  kept.set('auto.parent/step', 'c');
  assert.equal(await withRich(repo, 'step', 'codex', false, Promise.resolve(null)), null);
});
