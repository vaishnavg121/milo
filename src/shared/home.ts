import type { AutoRuntime } from './auto';
import type { FreeServiceRow, RestingService } from './freeSources';
import type { CliRateLimit, CliRuntimeId } from './runtimes';

/** What the user can put on Milo's home, the first screen of a new conversation. */
export const WIDGETS = ['github', 'projects', 'usage', 'agents'] as const;
export type WidgetKind = (typeof WIDGETS)[number];
/** In the order the user gave them. `wide` takes the whole row. */
export type HomeWidget = { kind: WidgetKind; wide: boolean };

/** One agent at work anywhere in Milo, or a project that waits for the user. */
export type HomeAgent = {
  /** The conversation that shows it. A helper has one of its own, but the user looks at the main one. */
  chatId: string;
  key: string;
  title: string;
  runtime: AutoRuntime | CliRuntimeId | 'milo';
  who: string;
  /** Empty when the agent does not say. */
  doing: string;
  asks: boolean;
};
/** One signed-in account and what is used of its plan, as the service itself reports it. */
export type HomeUsage = { runtime: 'codex' | 'claude-code'; route: string; /** Only when there are several. */ name: string | null; plan: string | null; limits: CliRateLimit[] };

/** Settings, Usage & Limits: every connected account, with a number only where the service gives one. */
export type UsageView = {
  plans: { runtime: 'codex' | 'claude-code' | 'cursor'; route: string; name: string | null; plan: string | null; limits: CliRateLimit[]; /** When the service said so. */ readAt: string | null }[];
  /** `rests`: what is at its limit now, the whole service or single models. */
  free: (Omit<FreeServiceRow, 'rests'> & { rests: RestingService[] })[];
};

/** The user's own contributions on GitHub, day by day. */
export type GitHubDay = { date: string; count: number; /** 0 to 4, as GitHub sorts them. */ level: number };
export type GitHubGraph = { login: string; total: number; /** Oldest first. A week starts on Sunday. */ weeks: GitHubDay[][] };

export type HomeOperations = {
  'home.agents': { input: undefined; output: HomeAgent[] };
  'home.usage': { input: undefined; output: HomeUsage[] };
  'usage.view': { input: undefined; output: UsageView };
  'github.graph': { input: Record<string, never>; output: GitHubGraph };
};

/** Days in a row with a contribution. A day that is not over yet does not end it. */
export function streak(weeks: GitHubDay[][]) {
  const days = weeks.flat();
  let last = days.length - 1;
  if (last >= 0 && !days[last].count) last--;
  let n = 0;
  while (last - n >= 0 && days[last - n].count) n++;
  return n;
}
/** `list` with the widget `from` in the place of `to`. */
export function moved(list: HomeWidget[], from: WidgetKind, to: number) {
  const at = list.findIndex((w) => w.kind === from);
  if (at < 0) return list;
  const rest = list.filter((w) => w.kind !== from);
  rest.splice(Math.max(0, Math.min(to, rest.length)), 0, list[at]);
  return rest;
}
