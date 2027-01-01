import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { shown } from '../../../shared/rich';

export type PlotLine = { name: string; points: [number, number][] };
type Props = {
  kind: 'line' | 'bar' | 'scatter'; lines: PlotLine[]; xLabel: string; yLabel: string; title: string;
  /** Names of the places on the axis. The points then count 0, 1, 2 … */
  places?: string[]; height?: number;
};
/** Round steps for an axis: 1, 2 or 5 times a power of ten. */
function ticks(from: number, to: number, about: number): number[] {
  const rough = (to - from) / Math.max(1, about);
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * ten).find((n) => n >= rough * 0.999)!;
  const out: number[] = [];
  for (let k = Math.ceil(from / step - 1e-9); k * step <= to + step * 1e-9 && out.length < 40; k++) out.push(Number((k * step).toPrecision(12)));
  return out;
}
const short = (v: number) => (Math.abs(v) >= 10_000 && Math.abs(v) < 1e15 ? v.toLocaleString('en', { notation: 'compact', maximumFractionDigits: 2 }) : Number.isInteger(v) ? v.toLocaleString('en') : shown(v));

/** A graph in Milo's look. The pointer, a finger or the arrow keys read the numbers off it. */
export function RichPlot({ kind, lines, xLabel, yLabel, title, places, height = 260 }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const clip = useId().replace(/\W/g, '');
  const [width, setWidth] = useState(640);
  const [at, setAt] = useState<number | null>(null);
  useLayoutEffect(() => {
    const see = () => box.current && setWidth(Math.max(240, Math.round(box.current.clientWidth)));
    see();
    const o = new ResizeObserver(see);
    if (box.current) o.observe(box.current);
    return () => o.disconnect();
  }, []);
  useEffect(() => setAt(null), [lines.length, kind]);
  const good = useMemo(() => lines.map((l) => ({ ...l, points: l.points.filter((p) => p.every(Number.isFinite)) })), [lines]);
  const all = good.flatMap((l) => l.points);
  const ys = all.map((p) => p[1]), xs = all.map((p) => p[0]);
  const bar = kind === 'bar';
  let [y0, y1] = ys.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [Infinity, -Infinity]);
  let [x0, x1] = xs.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [Infinity, -Infinity]);
  if (!all.length) [x0, x1, y0, y1] = [0, 1, 0, 1];
  // Bars begin at nothing. A line that lies near nothing shows it too.
  if (bar || (y0 > 0 && y0 < y1 * 0.5)) y0 = Math.min(0, y0);
  if (bar || (y1 < 0 && y1 > y0 * 0.5)) y1 = Math.max(0, y1);
  if (y0 === y1) [y0, y1] = y0 === 0 ? [0, 1] : [Math.min(0, y0 * 1.2), Math.max(0, y1 * 1.2)];
  const yt = ticks(y0, y1 + (y1 - y0) * 0.02, height < 220 ? 3 : 5);
  const step = yt.length > 1 ? yt[1] - yt[0] : y1 - y0;
  if (y0 < yt[0] - step * 0.001) yt.unshift(yt[0] - step);
  if (y1 > yt.at(-1)! + step * 0.001) yt.push(yt.at(-1)! + step);
  [y0, y1] = [Math.min(y0, yt[0]), Math.max(y1, yt.at(-1)!)];
  if (places) [x0, x1] = [-0.5, places.length - 0.5];
  else if (bar) [x0, x1] = [x0 - 0.5, x1 + 0.5];
  else if (x0 === x1) [x0, x1] = [x0 - 1, x1 + 1];
  const left = Math.max(30, Math.max(...yt.map((t) => short(t).length)) * 7.2 + 12);
  const [top, right, bottom] = [10, 14, xLabel ? 44 : 26];
  const X = (x: number) => left + ((x - x0) / (x1 - x0)) * (width - left - right);
  const Y = (y: number) => top + ((y1 - y) / (y1 - y0)) * (height - top - bottom);
  const stops = useMemo(() => [...new Set(all.map((p) => p[0]))].sort((a, b) => a - b), [good]);
  const wide = places ? Math.max(...places.map((p) => Math.min(p.length, 14))) * 6.6 + 14 : 0;
  const every = places ? Math.max(1, Math.ceil(places.length / Math.max(1, Math.floor((width - left - right) / wide)))) : 1;
  const xt = places ? places.map((_p, i) => i).filter((i) => i % every === 0) : ticks(x0, x1, Math.max(2, Math.floor(width / 95)));
  const near = (px: number) => {
    const x = x0 + ((px - left) / (width - left - right)) * (x1 - x0);
    return stops.length ? stops.reduce((best, s, i) => (Math.abs(s - x) < Math.abs(stops[best] - x) ? i : best), 0) : null;
  };
  const here = at === null ? null : stops[at];
  const rows = here === null || here === undefined ? [] : good.flatMap((l, i) => l.points.filter((p) => p[0] === here).slice(0, 3).map((p) => ({ i, name: l.name, y: p[1] })));
  const where = here === null || here === undefined ? '' : places ? places[here] : `${xLabel ? `${xLabel} ` : ''}${shown(here)}`;
  const slot = stops.length > 1 && !places ? Math.min(...stops.slice(1).map((s, i) => s - stops[i])) : 1;
  const thick = Math.min(34, Math.max(2, ((X(slot) - X(0)) * 0.72) / lines.length - 2));
  const named = lines.length > 1;
  return (
    <div className="rich-plot" ref={box}>
      {named && (
        <ul className="rich-legend">
          {lines.map((l, i) => <li key={i}><i className={`rich-key is-${kind} series-${i + 1}`} />{l.name || `Series ${i + 1}`}</li>)}
        </ul>
      )}
      {yLabel && <p className="rich-axis">{yLabel}</p>}
      <svg
        width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" tabIndex={0} aria-label={`${title}. ${where ? `${where}: ${rows.map((r) => `${r.name} ${shown(r.y)}`).join(', ')}` : 'Arrow keys read the values.'}`}
        onPointerMove={(e) => setAt(near(e.clientX - e.currentTarget.getBoundingClientRect().left))} onPointerDown={(e) => setAt(near(e.clientX - e.currentTarget.getBoundingClientRect().left))}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
          if (!by || !stops.length) return;
          e.preventDefault();
          const far = Math.max(1, Math.round(stops.length / 40)) * by;
          setAt((now) => (now === null ? (by > 0 ? 0 : stops.length - 1) : Math.min(stops.length - 1, Math.max(0, now + far))));
        }}
      >
        <clipPath id={clip}><rect x={left} y={0} width={Math.max(0, width - left)} height={height - bottom + 1} /></clipPath>
        {yt.map((t) => <g key={t}><line className={t === 0 ? 'rich-base' : 'rich-grid'} x1={left} x2={width - right} y1={Y(t)} y2={Y(t)} /><text x={left - 8} y={Y(t) + 4} textAnchor="end">{short(t)}</text></g>)}
        {xt.map((t) => <text key={t} x={X(t)} y={height - bottom + 18} textAnchor="middle">{places ? (places[t].length > 14 ? `${places[t].slice(0, 13)}…` : places[t]) : short(t)}</text>)}
        {xLabel && <text x={(left + width - right) / 2} y={height - 6} textAnchor="middle">{xLabel}</text>}
        {here !== null && here !== undefined && !bar && <line className="rich-cross" x1={X(here)} x2={X(here)} y1={top} y2={height - bottom} />}
        <g clipPath={`url(#${clip})`}>
          {good.map((l, i) =>
            kind === 'line' ? (
              <path key={i} className={`rich-line series-${i + 1}`} d={lines[i].points.map((p, k, a) => (p.every(Number.isFinite) ? `${k === 0 || !a[k - 1].every(Number.isFinite) ? 'M' : 'L'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}` : '')).join('')} />
            ) : kind === 'bar' ? (
              <g key={i} className={`rich-fill series-${i + 1}`}>
                {l.points.map(([x, y]) => {
                  const from = X(x) - (lines.length * (thick + 2) - 2) / 2 + i * (thick + 2), high = Math.abs(Y(y) - Y(0)), r = Math.min(4, high, thick / 2), up = y >= 0, [a, b] = [Y(0), Y(y)], s = up ? 1 : -1;
                  return <path key={x} opacity={here === null || here === undefined || here === x ? 1 : 0.45} d={`M${from} ${a}V${b + s * r}Q${from} ${b} ${from + r} ${b}H${from + thick - r}Q${from + thick} ${b} ${from + thick} ${b + s * r}V${a}Z`} />;
                })}
              </g>
            ) : (
              <g key={i} className={`rich-dot series-${i + 1}`}>{l.points.map(([x, y], k) => <circle key={k} cx={X(x)} cy={Y(y)} r={here === x ? 6 : 4.5} />)}</g>
            ),
          )}
          {kind === 'line' && rows.map((r, k) => <circle key={k} className={`rich-dot series-${r.i + 1}`} cx={X(here!)} cy={Y(r.y)} r={5} />)}
        </g>
      </svg>
      {rows.length > 0 && (
        <div className="rich-tip" style={{ left: Math.min(width - 90, Math.max(90, X(here!))), top: (yLabel ? 24 : 0) + (named ? 30 : 0) }}>
          <b>{where}</b>
          {rows.map((r, k) => <span key={k}><i className={`rich-key is-${kind} series-${r.i + 1}`} />{named && <em>{r.name}</em>}<strong>{shown(r.y)}</strong></span>)}
        </div>
      )}
    </div>
  );
}
