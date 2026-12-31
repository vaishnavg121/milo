import type { ProjectChoice } from '../../src/shared/conversationProject';
import type { Snapshot } from '../../src/shared/contracts';
import { streak, type GitHubGraph, type HomeAgent, type HomeUsage } from '../../src/shared/home';
import { runtimeLabel } from '../../src/shared/runtimes';

/**
 * What Milo's widgets on Android's home screen show. Anybody who sees the phone can read them, so there is nothing of a
 * conversation in them: no title, no words, no names of accounts. MiloWidgets.java only draws this.
 */
export const HOME_SCREEN = ['milo', 'agents', 'usage', 'projects', 'github'] as const;
export type HomeScreenKind = (typeof HOME_SCREEN)[number];
/**
 * Whether one more can be added before the user looks at the home screen. Android places them only then, all at once,
 * and Google's home app crashes and loses them when they need more than one new page (seen on Android 17).
 * A page has four rows or more; Milo takes one, the others two.
 */
export const fitsNow = (waiting: HomeScreenKind[], kind: HomeScreenKind) => [...waiting, kind].reduce((rows, k) => rows + (k === 'milo' ? 1 : 2), 0) <= 4;
export type HomeRow = {
  text: string;
  small?: string;
  /** Said at the end of the row, in the colour of a warning when `low`. */
  tag?: string;
  /** From 0 to 100, drawn as a bar. */
  part?: number;
  low?: boolean;
  /** Where a tap leads, as `milo://open/…`. */
  go?: string;
};
export type HomeScreenWidget = { text?: string; small?: string; rows?: HomeRow[]; /** GitHub's levels, seven for each week, `.` for a day that is not there. */ days?: string; /** The contributions of one day: the widget says so only while it is that day. */ today?: { date: string; text: string }; asks?: boolean; go?: string };
export type HomeScreenData = Partial<Record<HomeScreenKind, HomeScreenWidget>>;

const LINK = 'milo://open/';
export const placeOf = {
  chat: (id: string) => `${LINK}chat?id=${encodeURIComponent(id)}`,
  files: (path: string, name: string) => `${LINK}files?path=${encodeURIComponent(path)}&name=${encodeURIComponent(name)}`,
  page: (page: 'home' | 'start' | 'videos') => LINK + page,
  routine: (id?: string) => `${LINK}routines${id ? `?id=${encodeURIComponent(id)}` : ''}`,
};
/** The place that a tap on a widget or a notification means. Null: not such a link. It only ever opens a page. */
export function readPlace(url: string): { page: 'home' | 'start' | 'videos' } | { page: 'chat'; id: string } | { page: 'routines'; id?: string } | { page: 'files'; project: { path: string; name: string }; path: '' } | null {
  if (!url.startsWith(LINK)) return null;
  const [page, asked = ''] = url.slice(LINK.length).split('?');
  const q = new URLSearchParams(asked);
  if (page === 'home' || page === 'start' || page === 'videos') return { page };
  if (page === 'routines') return { page, ...(q.get('id') ? { id: q.get('id')! } : {}) };
  if (page === 'chat' && q.get('id')) return { page, id: q.get('id')! };
  if (page === 'files' && q.get('path')) return { page, project: { path: q.get('path')!, name: q.get('name') || 'Project' }, path: '' };
  return null;
}

/** The projects used last, first. */
export function recentProjects(choices: ProjectChoice, data: Pick<Snapshot, 'projects' | 'chats'>) {
  const last = new Map(data.projects.map((p) => [p.id, p.updatedAt]));
  for (const c of data.chats) if (c.projectId && c.messageCount && c.updatedAt > (last.get(c.projectId) || '')) last.set(c.projectId, c.updatedAt);
  return [...[...choices.projects].sort((a, b) => (last.get(b.id) || '').localeCompare(last.get(a.id) || '')), ...choices.folders].slice(0, 4);
}

export function agentsWidget(agents: HomeAgent[]): HomeScreenWidget {
  return agents.length
    ? { rows: agents.slice(0, 6).map((a) => ({ text: a.who, small: a.asks ? 'Waits for you' : 'Working', ...(a.asks ? { tag: 'Open', low: true } : {}), go: placeOf.chat(a.chatId) })) }
    : { small: 'Nobody is at work right now.' };
}
export function miloWidget(agents: HomeAgent[]): HomeScreenWidget {
  const asks = agents.filter((a) => a.asks);
  if (asks.length) return { text: asks.length === 1 ? `${asks[0].who} needs you` : `${asks.length} agents need you`, small: 'Tap to answer', asks: true, go: asks.length === 1 ? placeOf.chat(asks[0].chatId) : placeOf.page('home') };
  return { text: agents.length ? (agents.length === 1 ? `${agents[0].who} is working` : `${agents.length} agents are working`) : 'All quiet', small: 'Nothing needs you', go: placeOf.page('home') };
}
export function usageWidget(accounts: HomeUsage[], now = Date.now()): HomeScreenWidget {
  const rows = accounts.flatMap((a, i) => {
    const same = accounts.filter((b) => b.runtime === a.runtime);
    const name = runtimeLabel[a.runtime] + (same.length > 1 ? ` ${accounts.slice(0, i + 1).filter((b) => b.runtime === a.runtime).length}` : '');
    return a.limits.map((l): HomeRow => {
      const used = l.reached ? 100 : l.usedPercent === null ? null : Math.round(Math.min(100, Math.max(0, l.usedPercent)));
      // A time that has passed says nothing any more.
      const at = l.resetsAt && Date.parse(l.resetsAt) > now ? new Date(l.resetsAt) : null;
      const resets = at && (at.getTime() - now < 20 * 3600_000 ? `Resets at ${at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : `Resets on ${at.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}`);
      return { text: `${name}, ${l.label}`, ...(resets ? { small: resets } : {}), tag: used === null ? 'Not reported' : used === 100 ? 'Used up' : `${used}% used`, ...(used === null ? {} : { part: used, low: used >= 90 }), go: placeOf.page('home') };
    });
  });
  return rows.length ? { rows: rows.slice(0, 6) } : { small: 'No limits reported yet.' };
}
export const projectsWidget = (choices: ProjectChoice, data: Pick<Snapshot, 'projects' | 'chats'>): HomeScreenWidget => {
  const rows = recentProjects(choices, data).filter((p) => p.available).map((p): HomeRow => ({ text: p.name, small: 'Open files', go: placeOf.files(p.path, p.name) }));
  return rows.length ? { rows } : { small: 'No projects yet.' };
};
export function gitHubWidget(graph: Pick<GitHubGraph, 'total' | 'weeks'>, now = new Date()): HomeScreenWidget {
  const row = streak(graph.weeks);
  // As the phone counts days. GitHub may not have begun this one yet: then nothing is said of it.
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const today = graph.weeks.flat().find((d) => d.date === date);
  const days = graph.weeks.slice(-53).map((week, i) => {
    const levels = week.map((d) => d.level).join('');
    // The first week may begin late, the last one end early.
    return i === 0 && graph.weeks.length > 1 ? levels.padStart(7, '.') : levels.padEnd(7, '.');
  }).join('');
  return { text: `${graph.total.toLocaleString()} contribution${graph.total === 1 ? '' : 's'}`, small: row > 1 ? `${row} days in a row` : 'In the last year', days, ...(today ? { today: { date, text: `${today.count.toLocaleString()} today` } } : {}), go: placeOf.page('home') };
}

/** Asks the computer for what the widgets that the user placed need. What does not come stays as it was. */
export async function gather(kinds: HomeScreenKind[], ask: (op: 'home.agents' | 'home.usage' | 'project.choices' | 'snapshot' | 'phone.contributions') => Promise<any>): Promise<HomeScreenData> {
  const has = (k: HomeScreenKind) => kinds.includes(k);
  const [agents, usage, choices, data, graph] = await Promise.all([
    has('milo') || has('agents') ? ask('home.agents').catch(() => null) : null,
    has('usage') ? ask('home.usage').catch(() => null) : null,
    has('projects') ? ask('project.choices').catch(() => null) : null,
    has('projects') ? ask('snapshot').catch(() => null) : null,
    has('github') ? ask('phone.contributions').catch(() => null) : null,
  ]);
  return {
    ...(agents && has('milo') ? { milo: miloWidget(agents) } : {}),
    ...(agents && has('agents') ? { agents: agentsWidget(agents) } : {}),
    ...(usage ? { usage: usageWidget(usage) } : {}),
    ...(choices && data ? { projects: projectsWidget(choices, data) } : {}),
    ...(graph ? { github: gitHubWidget(graph) } : {}),
  };
}
