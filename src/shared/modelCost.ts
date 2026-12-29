import type { AutoRuntime } from './auto';
import type { CliModel } from './runtimes';

/** What a turn takes of a plan: 0 nothing, 1 little, 2 a normal amount, 3 much, 4 so much that it is a last resort. */
export type Cost = 0 | 1 | 2 | 3 | 4;
/** The same in lists of models. */
export const COST = ['Free', 'Low cost', 'Moderate cost', 'High cost', 'Very high cost'] as const;
export const COST_WORDS = ['free', 'low', 'moderate', 'high', 'very high'] as const;
export function costOf(runtime: AutoRuntime, m: Pick<CliModel, 'id' | 'name' | 'isDefault'>): Cost {
  if (runtime === 'opencode') return 0;
  const words = `${m.id} ${m.name}`.replace(/[-_]/g, ' ').toLowerCase();
  if (runtime === 'claude-code') return /fable/.test(words) ? 4 : /opus/.test(words) ? 3 : /haiku/.test(words) ? 1 : 2;
  if (/\b(astra|ultra|max|pro)\b/.test(words)) return 4;
  if (/\b(luna|mini|nano|fast|lite|spark|small)\b/.test(words)) return 1;
  if (/\bterra\b/.test(words)) return 2;
  return /\bsol\b/.test(words) || m.isDefault ? 3 : 2;
}

/** Of one family only the newest version is offered: GPT-6.2-Sol, not also GPT-6-Sol and GPT-5.6-Sol. */
export function newest<M extends Pick<CliModel, 'id'>>(models: M[]): M[] {
  const read = (m: M) => /^gpt-(\d+(?:\.\d+)?)-([a-z]+)$/i.exec(m.id);
  const best = new Map<string, number>();
  for (const m of models) {
    const v = read(m);
    if (v) best.set(v[2], Math.max(best.get(v[2]) || 0, Number(v[1])));
  }
  return models.filter((m) => {
    const v = read(m);
    return !v || Number(v[1]) === best.get(v[2]);
  });
}

/** A paid model of an online service in the same words, from its price for a million words written (US dollars). */
export const costOfPrice = (output: number | null): Cost | null => (output === null ? null : output <= 0 ? 0 : output <= 2 ? 1 : output <= 8 ? 2 : output <= 25 ? 3 : 4);

const SHORT: Record<string, string> = { minimal: 'Min', medium: 'Med', xhigh: 'XHigh', 'extra-high': 'XHigh', maximum: 'Max' };
/** A thinking level as short as it fits on a button. */
export const shortEffort = (value: string) => SHORT[value.toLowerCase()] || value.charAt(0).toUpperCase() + value.slice(1);
