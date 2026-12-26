import type { AutoRecap, AutoRun, AutoSource } from './auto';
import { stepsOf } from './autoProgress';

/** How a message begins that orders what was ticked in the summary. */
export const ORDER = 'Please do this:\n';

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
/** The first line, without what only an agent needs. */
const plain = (text: string) => cut(text.split('\n')[0].replace(/[`*]/g, '').trim(), 220);
const once = (lines: string[]) => [...new Set(lines.map(plain).filter(Boolean))];

/** What the user can order about a document. */
const order = (s: AutoSource) => (s.state === 'missing' ? { text: `Add what is missing from ${s.file}`, kind: 'problem' as const } : { text: `Compare the project with ${s.file} once more`, kind: 'unchecked' as const });

/** What the user reads at the end. `tested`: the final test gave a result. */
export function recapOf(run: AutoRun, full: string, tested = true): AutoRecap {
  const sources = run.sources || [];
  const missing = sources.some((s) => s.state === 'missing');
  const unchecked = !tested || sources.some((s) => s.state === 'unchecked');
  const serious = Boolean(run.serious);
  // What a document lacks stands with the document already.
  const issues = run.issues.filter((i) => !/^Not everything in references\//.test(i));
  return {
    title: missing ? 'Built, but parts are missing' : unchecked ? 'Built, but not fully checked' : serious ? 'Built, with known problems' : 'Ready to try',
    complete: !missing && !unchecked && !serious,
    done: once(run.features?.length ? run.features : stepsOf(run).filter((s) => s.status === 'done').map((s) => s.title)).slice(0, 8),
    sources,
    open: [
      ...sources.filter((x) => x.state !== 'whole').map(order),
      ...(tested ? [] : [{ text: 'The final test gave no result, so nobody has used the whole product yet.', kind: 'unchecked' as const }]),
      ...once(issues).map((text) => ({ text, kind: 'problem' as const })),
      ...once(run.untested || []).map((text) => ({ text, kind: 'unchecked' as const })),
    ].slice(0, 12),
    ideas: once(run.ideas || []).slice(0, 4),
    full,
  };
}

/** The same as a short message in the conversation. */
export function recapText(recap: AutoRecap, howToRun = '') {
  const part = (title: string, lines: string[], most: number) =>
    lines.length ? `**${title}**\n${lines.slice(0, most).map((l) => `- ${l}`).join('\n')}${lines.length > most ? `\n- and ${lines.length - most} more` : ''}` : '';
  // The documents stand at the top already.
  const documents = recap.sources.map((s) => order(s).text);
  const open = recap.open.filter((o) => !documents.includes(o.text));
  return [
    recap.complete ? '**The prototype is ready for you to try.**' : `**${recap.title}.** You can try it already.`,
    recap.sources.map((s) => (s.state === 'whole' ? s.text : `**${s.text}**`)).join('\n\n'),
    part('Done', recap.done, 6),
    part('Known problems', open.filter((o) => o.kind === 'problem').map((o) => o.text), 5),
    part('Not checked', open.filter((o) => o.kind === 'unchecked').map((o) => o.text), 4),
    part('Could come next', recap.ideas, 4),
    howToRun && `**How to run it**\n\n${cut(howToRun, 400)}`,
    'Tell me what should change or be fixed, and Milo goes on from here.',
  ].filter(Boolean).join('\n\n');
}
