/** Types for `notes.mjs`: the approved look of the diary, shared with the import of old chats. That file is not changed here. */
export type Block = Record<string, any>;
export type WebLink = { group?: string; name?: string; url: string; state?: string };
export type DayJson = { date: string; inShort: { text: string; part: number }[]; parts: { heading: string; projects?: string[]; learned?: string[]; blocks: Block[] }[]; open?: string[]; links?: WebLink[] };
export type ProjectJson = { name: string; state: string; inShort: string[]; todo?: string[]; chart?: Block | null; story: { date: string; blocks: Block[] }[]; learned?: string[]; links?: WebLink[] };
export type LearnedJson = { name: string; inShort: string[]; blocks: Block[]; example: Block[]; days?: string[]; projects?: string[]; links?: WebLink[] };
export type Context = { root: string; by: string; before?: string | null; after?: string | null; notes: Map<string, string>; projects?: string[]; learned?: string[] };
export type Source = { id: string; you: boolean; text: string };
type Page = { text: string; problems: string[] };
export function renderDay(json: DayJson, ctx: Context): Page;
export function renderProject(json: ProjectJson, ctx: Context): Page;
export function renderLearned(json: LearnedJson, ctx: Context): Page;
export function checkFacts(json: unknown, messages: Source[], kind?: 'day' | 'project' | 'learned'): { problems: string[]; details: number; kept: number };
export function safe(text: string): string;
export function cleanName(text: string): string;
export function longDay(day: string): string;
export function they(text: string): string;
export function mend<T>(json: T, source: string): T;
export function paths(root: string): { day: (d: string) => string; project: (n: string) => string; learned: (n: string) => string };
type Say = (problem: string) => void;
/** The building blocks that all pages are made of. */
export const kit: {
  link: (path: string, name: string) => string;
  box: (type: string, title: string, body: string) => string;
  day: (date: string, options: Intl.DateTimeFormatOptions) => string;
  top: (properties: Record<string, string | boolean>) => string;
  blocks: (list: Block[], ctx: Context & { known?: [path: string, name: string][]; seen?: Set<string | null> }, say: Say) => string;
  short: (list: (string | { text: string; link?: string })[], say: Say, extra?: string) => string;
  open: (title: string, list: string[]) => string;
  linkBox: (json: { links?: WebLink[] }, pages: string[], say: Say) => string;
  chart: (chart: Block, say: Say) => string;
  safe: (text: string) => string;
  autoLink: (text: string, ctx: { known?: [path: string, name: string][] }, seen: Set<string | null>) => string;
  line: (text: string) => string;
};
