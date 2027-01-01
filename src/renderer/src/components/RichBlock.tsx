import { useMemo, useState, type ComponentType } from 'react';
import { Check, Maximize2, RotateCcw, Table2, X as Cross } from 'lucide-react';
import { asNumber, closeTo, lines, readRich, rightChoice, shown, starting, workOut, type RichChart, type RichExample, type RichKind, type RichQuiz } from '../../../shared/rich';
import { Dialog } from './ui';
import { RichPlot, type PlotLine } from './RichPlot';
import '../styles/rich.css';

type Text = ComponentType<{ content: string }>;
type Part<T> = { data: T; large?: boolean; Text: Text };
const words = (v: number, unit: string, digits?: number) => `${/^[$€£¥₹]$/.test(unit) ? unit : ''}${shown(v, digits)}${unit && !/^[$€£¥₹]$/.test(unit) ? `${unit === '%' || unit === '°' ? '' : ' '}${unit}` : ''}`;

/** A formula with the numbers in it, where that is easy to read. A long sum or a choice is not. */
const how = (formula: string, names: Record<string, number>) =>
  (/\b(sum|if)\s*\(|[<>=&|]/.test(formula) || formula.length > 90 ? '' : formula.replace(/[A-Za-z_]\w*(?!\w|\s*\()/g, (n) => (Object.prototype.hasOwnProperty.call(names, n) ? names[n].toLocaleString('en', { maximumFractionDigits: 2 }) : n)).replaceAll('**', '^').replace(/\s*([-+*/])\s*/g, (_m, s: string, at: number, all: string) => (/[(^,]$/.test(all.slice(0, at)) || !at ? s : ` ${{ '-': '−', '+': '+', '*': '×', '/': '÷' }[s]} `)));

function Chart({ data, large, Text }: Part<RichChart>) {
  const [table, setTable] = useState(false);
  // Years are names of places, and so are all other numbers of bars. A line between numbers keeps their distance.
  const places = data.x.values && (data.type === 'bar' || data.x.values.some((v) => typeof v === 'string')) ? data.x.values.map(String) : undefined;
  const plot: PlotLine[] = useMemo(() => data.series.map((s) => ({ name: s.name, points: s.points || (s.values || []).map((v, i) => [places ? i : Number(data.x.values?.[i] ?? i + 1), v ?? NaN]) })), [data]);
  const rows = [...new Set(plot.flatMap((l) => l.points.map((p) => p[0])))].sort((a, b) => a - b);
  return (
    <>
      {table ? (
        <div className="markdown-table"><table>
          <thead><tr><th>{data.x.label || ' '}</th>{plot.map((l, i) => <th key={i}>{l.name || data.y.label || 'Value'}</th>)}</tr></thead>
          <tbody>{rows.slice(0, 300).map((x) => <tr key={x}><td>{places ? places[x] : x}</td>{plot.map((l, i) => <td key={i}>{l.points.filter((p) => p[0] === x && Number.isFinite(p[1])).map((p) => p[1].toLocaleString('en', { maximumFractionDigits: 6 })).join(', ') || '–'}</td>)}</tr>)}</tbody>
        </table></div>
      ) : (
        <RichPlot kind={data.type} lines={plot} places={places} xLabel={data.x.label} yLabel={data.y.label} title={data.title} height={large ? 460 : 260} />
      )}
      {data.note && <div className="rich-words"><Text content={data.note} /></div>}
      <div className="rich-foot"><button type="button" aria-pressed={table} onClick={() => setTable(!table)}><Table2 size={14} aria-hidden="true" />{table ? 'Show the graph' : 'Show the numbers'}</button></div>
    </>
  );
}

function Example({ data, large, Text }: Part<RichExample>) {
  const [values, setValues] = useState(() => starting(data));
  /** What stands in a field while somebody types, such as "-" or "1.". */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const { names, results } = useMemo(() => workOut(data, values), [data, values]);
  const plot = useMemo(() => (data.chart ? lines(data, names) : null), [data, names]);
  const changed = data.inputs.some((i) => values[i.id] !== i.value);
  const put = (id: string, v: number) => setValues((all) => ({ ...all, [id]: v }));
  return (
    <>
      {data.text && <div className="rich-words"><Text content={data.text} /></div>}
      <div className="rich-inputs">
        {data.inputs.map((i) => {
          if (i.choices)
            return (
              <div className="rich-input has-choices" key={i.id}>
                <span>{i.label}</span>
                <div role="group" aria-label={i.label}>{i.choices.map((c) => <button type="button" key={c.value} aria-pressed={values[i.id] === c.value} onClick={() => put(i.id, c.value)}>{c.label}</button>)}</div>
              </div>
            );
          const min = i.min!, max = i.max!, step = i.step ?? Number(((max - min) / 200).toPrecision(1));
          return (
            <div className="rich-input" key={i.id}>
              <span id={`${i.id}-name`}>{i.label}</span>
              <input type="range" aria-label={i.label} min={min} max={max} step={step} value={values[i.id]} onChange={(e) => { put(i.id, Number(e.target.value)); setTyped(({ [i.id]: _gone, ...rest }) => rest); }} />
              <label><input inputMode="decimal" aria-label={`${i.label}, as a number`} value={typed[i.id] ?? String(values[i.id])}
                onChange={(e) => { setTyped({ ...typed, [i.id]: e.target.value }); const v = asNumber(e.target.value); if (Number.isFinite(v)) put(i.id, Math.min(max, Math.max(min, v))); }} onBlur={() => setTyped(({ [i.id]: _gone, ...rest }) => rest)} />{i.unit && <em>{i.unit}</em>}</label>
            </div>
          );
        })}
      </div>
      <dl className="rich-results" aria-live="polite">
        {data.results.map((r, k) => (
          <div key={k}>
            <dt>{r.label}</dt>
            <dd>{words(results[k], r.unit, r.digits)}</dd>
            {how(r.formula, names) && <p className="rich-how">{how(r.formula, names)}</p>}
            {r.why && <div className="rich-why"><Text content={r.why} /></div>}
          </div>
        ))}
      </dl>
      {plot && <RichPlot kind="line" lines={plot} xLabel={data.chart!.x.label} yLabel={data.chart!.y.label} title={data.title} height={large ? 420 : 240} />}
      {data.left && <p className="rich-how">A line of the graph did not work out, so it is not shown.</p>}
      {changed && <div className="rich-foot"><button type="button" onClick={() => { setValues(starting(data)); setTyped({}); }}><RotateCcw size={14} aria-hidden="true" />Back to the first values</button></div>}
    </>
  );
}

type Given = { choice?: number; text?: string; right: boolean };
function Quiz({ data, Text }: Part<RichQuiz>) {
  const [at, setAt] = useState(0);
  const [given, setGiven] = useState<Record<number, Given>>({});
  const [typed, setTyped] = useState('');
  const q = data.questions[at], mine = given[at], right = q.choices ? rightChoice(q) : -1;
  const done = Object.keys(given).length === data.questions.length, points = Object.values(given).filter((g) => g.right).length;
  const [end, setEnd] = useState(false);
  const go = (n: number) => { setAt(n); setTyped(''); setEnd(false); };
  const check = () => { const v = asNumber(typed); if (Number.isFinite(v)) setGiven({ ...given, [at]: { text: typed, right: closeTo(v, asNumber(q.answer), q.tolerance) } }); };
  if (end)
    return (
      <div className="rich-end" role="status">
        <p><b>{points} of {data.questions.length} right</b></p>
        <ol>{data.questions.map((x, i) => <li key={i}><button type="button" className={given[i]?.right ? 'is-right' : 'is-wrong'} onClick={() => go(i)}>{given[i]?.right ? <Check size={14} aria-label="Right" /> : <Cross size={14} aria-label="Wrong" />}<span>{x.question.replace(/[*`]/g, '').replace(/\$([^$]*[\\^_=][^$]*)\$/g, '$1')}</span></button></li>)}</ol>
        <div className="rich-foot"><button type="button" onClick={() => { setGiven({}); go(0); }}><RotateCcw size={14} aria-hidden="true" />Try it again</button></div>
      </div>
    );
  return (
    <>
      <div className="rich-steps" aria-label={`Question ${at + 1} of ${data.questions.length}`}>
        <span>Question {at + 1} of {data.questions.length}</span>
        {data.questions.map((_q, i) => <button type="button" key={i} aria-label={`Go to question ${i + 1}`} aria-current={i === at || undefined} className={given[i] ? (given[i].right ? 'is-right' : 'is-wrong') : ''} onClick={() => go(i)} />)}
      </div>
      <div className="rich-question"><Text content={q.question} /></div>
      {q.choices ? (
        <div className="rich-choices">
          {q.choices.map((c, i) => (
            <button type="button" key={i} aria-disabled={Boolean(mine)} className={!mine ? '' : i === right ? 'is-right' : i === mine.choice ? 'is-wrong' : 'is-past'} onClick={() => !mine && setGiven({ ...given, [at]: { choice: i, right: i === right } })}>
              <i>{mine && i === right ? <Check size={14} aria-label="Right" /> : mine && i === mine.choice ? <Cross size={14} aria-label="Wrong" /> : String.fromCharCode(65 + i)}</i><Text content={c} />
            </button>
          ))}
        </div>
      ) : (
        <form className="rich-answer" onSubmit={(e) => { e.preventDefault(); check(); }}>
          <label><input inputMode="decimal" aria-label="Your answer" placeholder="Your answer" value={mine?.text ?? typed} readOnly={Boolean(mine)} onChange={(e) => setTyped(e.target.value)} />{q.unit && <em>{q.unit}</em>}</label>
          {!mine && <button type="submit" disabled={!Number.isFinite(asNumber(typed))}>Check</button>}
        </form>
      )}
      <div role="status">
        {mine && (
          <div className={`rich-told ${mine.right ? 'is-right' : 'is-wrong'}`}>
            <b>{mine.right ? 'Right.' : q.choices ? 'Not quite.' : `Not quite. It is ${words(asNumber(q.answer), q.unit || '')}.`}</b>
            {q.why && <Text content={q.why} />}
          </div>
        )}
      </div>
      {mine && <div className="rich-foot">{done && <button type="button" onClick={() => setEnd(true)}>See the result</button>}{!done && <button type="button" onClick={() => go(data.questions.findIndex((_x, i) => !given[(i + at + 1) % data.questions.length]) >= 0 ? [...data.questions.keys()].map((i) => (i + at + 1) % data.questions.length).find((i) => !given[i])! : at)}>Next question</button>}</div>}
    </>
  );
}

/** A graph, an example or a quiz inside an answer. `Text` shows words with their formulas, as the answer around it does. */
export function RichBlock({ kind, source, Text }: { kind: RichKind; source: string; Text: Text }) {
  const read = useMemo(() => readRich(kind, source), [kind, source]);
  const [large, setLarge] = useState(false);
  if ('wrong' in read) {
    const what = { 'milo-chart': 'a graph', 'milo-example': 'an example', 'milo-quiz': 'a quiz' }[kind];
    if (read.half) return <div className="rich-card is-waiting" role="note">Here comes {what}…</div>;
    return <div className="rich-card is-waiting" role="note">The model wrote {what} that Milo cannot draw. {read.wrong}<details><summary>What it wrote</summary><pre>{source}</pre></details></div>;
  }
  const { rich } = read;
  const body = (big: boolean) => (rich.kind === 'milo-chart' ? <Chart data={rich.data} large={big} Text={Text} /> : rich.kind === 'milo-example' ? <Example data={rich.data} large={big} Text={Text} /> : <Quiz data={rich.data} Text={Text} />);
  return (
    <section className={`rich-card ${kind}`} aria-label={rich.data.title}>
      <header><h4>{rich.data.title}</h4>{kind !== 'milo-quiz' && <button type="button" aria-label="Large" title="Large" onClick={() => setLarge(true)}><Maximize2 size={14} aria-hidden="true" /></button>}</header>
      {body(false)}
      {large && <Dialog wide title={rich.data.title} className="rich-large" close={() => setLarge(false)}>{body(true)}</Dialog>}
    </section>
  );
}
