import type { Catalogue, CatalogueItem } from '../shared/catalogue';
import { repoOf } from '../shared/catalogue';
import { aboutLook, skillId, type Skill } from '../shared/skills';
import data from '../shared/catalogue.json' with { type: 'json' };

export const CATALOGUE = data as Catalogue;
const HELD = ['held', 'unknown', 'missing'];
const same = (a: string | null, b: string) => Boolean(a) && a!.toLowerCase() === b.toLowerCase();

/** The entry that a skill belongs to: by its own name, or by the project it comes from. */
export function entryOf(id: string, source: string): CatalogueItem | null {
  const here = CATALOGUE.items.filter((i) => same(repoOf(i.source), source));
  return here.find((i) => skillId(i.name) === id || i.lead === id) ?? here.find((i) => !HELD.includes(i.state)) ?? here[0] ?? null;
}
/** Why Milo leaves it alone, or null. */
export function heldBack(id: string, source: string): string | null {
  const i = entryOf(id, source);
  return i && HELD.includes(i.state) ? `Milo’s catalogue holds it back: ${(i.check || i.note || 'nobody could look inside').replace(/\.$/, '')}.` : null;
}
/** A pack holds guides for many jobs, so its own job says nothing about one of them. */
const PACKS = ['collection', 'workflow', 'code-method'];
/** What a skill does in a step. Null: nothing that another one could get in the way of. */
export function jobOf(s: Pick<Skill, 'id' | 'name' | 'about' | 'source' | 'teaches'>): string | null {
  const i = entryOf(s.id, s.source);
  // Where one project has several entries, the job of one says nothing about its neighbours.
  const own = i && (i.lead === s.id || skillId(i.name) === s.id || CATALOGUE.items.filter((x) => same(repoOf(x.source), s.source)).length === 1);
  if (own && !PACKS.includes(i.job)) return i.job;
  return /\b(animat|motion|transition)\w*/i.test(s.name) ? 'motion' : aboutLook(s) ? 'look' : null;
}
/** Two that must not meet in one step: they do the same job, or are known to fight. */
export function clash(a: Parameters<typeof jobOf>[0], b: Parameters<typeof jobOf>[0]): boolean {
  if (a.id === b.id) return false;
  const job = jobOf(a);
  if (job && job === jobOf(b)) return true;
  const [x, y] = [a, b].map((s) => entryOf(s.id, s.source)?.name ?? '');
  return CATALOGUE.never.some((p) => p.includes(x) && p.includes(y) && x !== y);
}

/** Which words of a search belong to which job. What is not here is only taken when the user names it. */
const WORDS: Record<string, RegExp> = {
  look: /\b(design|ui|ux|websites?|landing|web ?(page|site|app)s?|dashboards?|interfaces?|look|styl(e|ing))\b/i,
  motion: /\b(animat\w*|motion|transitions?|micro ?-?interactions?)\b/i,
  'motion-engine': /\b(gsap|scroll\w*|timelines?)\b/i,
  '3d-guide': /\b(3d|three\.?js|webgl)\b/i,
  poster: /\b(posters?|flyers?|book covers?)\b/i,
  charts: /\b(charts?|graphs?|plots?)\b/i,
  'code-method': /\b(secur\w*|hardening|typescript|test.driven)\b/i,
  'text-polish': /\b(humani[sz]\w*|proofread\w*|text polish\w*)\b/i,
  marketing: /\b(marketing|sales pages?|seo|newsletters?|copywriting)\b/i,
  linkedin: /\blinkedin\b/i,
  diagrams: /\b(diagrams?|flow ?charts?)\b/i,
  'floor-plan': /\bfloor ?plans?\b/i,
  obsidian: /\bobsidian\b/i,
  'job-search': /\b(job search|job applications?|resumes?)\b/i,
  'code-map': /\b(codebase|code map)\b/i,
  hosting: /\bcloudflare\b/i,
  'learn-style': /\b(design tokens?|copy a style)\b/i,
};
const usable = (i: CatalogueItem) => (i.state === 'ready' || i.state === 'part') && Boolean(repoOf(i.source));
/** Entries whose own guides are worth a look for these words, the leading ones first. */
export function fitting(need: string): CatalogueItem[] {
  const words = need.toLowerCase().split(/[^a-z0-9.]+/).filter((w) => w.length > 2);
  const score = (i: CatalogueItem) => (i.lead ? 2 : 0) + words.filter((w) => `${i.name} ${i.for}`.toLowerCase().includes(w)).length;
  return CATALOGUE.items.filter((i) => usable(i) && WORDS[i.job]?.test(need)).sort((a, b) => score(b) - score(a)).slice(0, 2);
}

/** Names that are also ordinary words, so writing them does not mean the thing. */
const ORDINARY = /^(agents|harness|motion|layers|strix|headroom|prism|blood language|impeccable|emergent|caveman|ponytail)$/i;
/** What the user named themselves: it wins over what Milo would choose. */
export function namedIn(text: string): CatalogueItem[] {
  return CATALOGUE.items.filter((i) => {
    const name = i.name.replace(/\s*\(.*\)$/, '');
    if (name.length < 4 || i.state === 'idea') return false;
    const plain = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]+');
    return new RegExp(`(^|[^\\w])${plain}${ORDINARY.test(name) ? '[\\s-]+(skills?|plugins?|library|mcp)' : ''}($|[^\\w])`, ORDINARY.test(name) ? '' : 'i').test(text);
  });
}

const PARTS = ['react-parts', 'icons', 'charts', 'theme', 'motion-engine', 'small-part', '3d-engine', 'page-effect'];
/** For whoever plans a page: libraries by their job. */
export function librariesPart(): string {
  const by = PARTS.flatMap((job) => {
    const all = CATALOGUE.items.filter((i) => i.job === job && i.state === 'library');
    return all.length ? [`- ${job.replace('-', ' ')}: ${all.map((i) => `${i.name.replace(/\s*\(.*\)$/, '')} (${i.for.charAt(0).toLowerCase()}${i.for.slice(1)}${/^(MIT|ISC|Apache)/.test(i.licence || '') ? '' : `; ${i.licence}`})`).join(', ')}`] : [];
  });
  return `Libraries that were looked through, for a project that needs one and may install packages. At most one from each line, and none where plain code does as well. What the user names always wins.\n${by.join('\n')}`;
}
/** Rules for pages, in Milo's own words. */
export const PAGE_RULES = `For a page or an app with a screen:
- One look for the whole product. When the user names one, this is what it means: skeuomorphism (like real materials), neumorphism (soft raised shapes in one colour), glassmorphism (frosted panes over colour), claymorphism (soft rounded clay), brutalism (raw, large, hard edges), minimalism (few things, much room), maximalism (rich and layered), liquid glass (clear glass that bends what lies behind), bento grid (tiles of different sizes), spatial UI (panes at different depths).
- The first screen is built in this order: the ground, one accent of colour, a haze or glow if it helps, one thing that moves, and the text last. The text stays readable when every effect is off.
- At most one large effect on a page. It rests when the user asks for less motion, and is simple on phones.
- A corner inside a corner: inner radius = outer radius - border - padding, never below 0.
- Movements have names, so say which one: a wipe between light and dark, numbers that roll, a stack of messages, a panel that grows out of its button, a list that comes in one after another, a tab mark that slides, a field that shakes at a mistake, a picture that opens to full size, a tick that draws itself, a page that slides in the direction of travel.
- Where it applies: pictures load late and have a size, there are states for loading, empty and wrong, nothing jumps, a search waits until the typing stops, keys stay on the server, and input is checked there. Queues, caches and several servers only where there is real load.`;
/** Whether a project has a screen, by the user's words. */
export const hasScreen = (text: string) => /\b(web ?(site|page|app)s?|websites?|pages?|apps?|dashboards?|landing|screens?|ui|portfolio|shop|game|editor|planner|tracker|calculator)\b/i.test(text);
