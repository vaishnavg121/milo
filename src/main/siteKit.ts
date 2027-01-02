import { copyFile, lstat, mkdir, readFile, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AutoPlan } from '../shared/auto';

type AutoPlanStep = NonNullable<AutoPlan['steps']>[number];

/**
 * What Milo puts into a website: a tested 3D scene that moves with scrolling (src/sitekit) and free fonts. The model
 * chooses and fills in numbers and words, and never writes a shader. Everything lands in the project's folder "kit".
 */
export const KIT = 'kit';

export const MADE = new Date('2027-01-01T00:00:00Z');

type SiteFont = { id: string; family: string; about: string; weight: string; stretch?: string; italic?: boolean };
/** All under the SIL Open Font License, Latin letters. scripts/make-sitekit.mjs copies the files. */
export const SITE_FONTS: SiteFont[] = [
  { id: 'archivo', family: 'Archivo', about: 'a clear sans that can be made very wide or narrow (font-stretch 62% to 125%)', weight: '100 900', stretch: '62% 125%' },
  { id: 'fraunces', family: 'Fraunces', about: 'a soft old-style serif with character, warm and a little playful', weight: '100 900', italic: true },
  { id: 'bricolage-grotesque', family: 'Bricolage Grotesque', about: 'a lively sans with odd details, for makers and culture', weight: '200 800' },
  { id: 'instrument-serif', family: 'Instrument Serif', about: 'a narrow, elegant serif, only for large titles', weight: '400', italic: true },
  { id: 'newsreader', family: 'Newsreader', about: 'a serif made for reading, calm and literary', weight: '200 800', italic: true },
  { id: 'hanken-grotesk', family: 'Hanken Grotesk', about: 'a quiet sans for running text and controls', weight: '100 900', italic: true },
  { id: 'unbounded', family: 'Unbounded', about: 'a wide, round display sans, loud and futuristic', weight: '200 900' },
  { id: 'big-shoulders', family: 'Big Shoulders', about: 'tall, narrow poster letters, for sport, music and industry', weight: '100 900' },
  { id: 'martian-mono', family: 'Martian Mono', about: 'a sturdy monospace for technical things and numbers', weight: '100 800' },
  { id: 'gloock', family: 'Gloock', about: 'a heavy serif with sharp contrast, for large, confident titles', weight: '400' },
  { id: 'young-serif', family: 'Young Serif', about: 'a strong, friendly serif, for food, craft and places', weight: '400' },
  { id: 'schibsted-grotesk', family: 'Schibsted Grotesk', about: 'a newspaper sans, direct and matter-of-fact', weight: '400 900', italic: true },
];

/** A page that tells or sells something, other than a tool that is used. */
export const isWebsite = (text: string) =>
  /\b(web ?sites?|landing ?pages?|home ?pages?|web pages?|portfolios?|one-?pagers?|micro ?sites?)\b|\b(page|site) (for|about|that (sells|shows|tells|presents))\b|\b(product|event|launch|company|brand|shop|campaign|wedding|conference|festival|restaurant|hotel|band) (page|site)\b/i.test(text) && !/\b(dashboard|admin|internal tool|web ?app)\b/i.test(text);

export const SITE_RULES = `For a website, which tells or presents something, these rules come before the ones for apps:
- One idea that only this subject could have, and the first screen shows it. Everything else stays quiet. A test: with another name on it, the page must no longer make sense.
- Scrolling moves one thing along, from a beginning to an end. Nothing fades in on every section.
- Words have a place of their own and never lie over the picture or slide under the menu. Few words: a title of two to seven, then one or two sentences that say something true and exact. On a phone they stand below the picture.
- Colours come from the subject and its scene: one ground, one light, one accent, calm and a little muted unless the user says otherwise. At most three shades of light: where it comes from, what it falls on, what it leaves dark.
- There is something to touch that answers at once and changes something real: a form, a colour, a size, a date, a view.
- A form never pretends. It says "sent" only after something was really sent. Without a server it opens the visitor's own mail program with the words filled in, or says plainly that nothing was sent yet.
- No invented customers, quotes, prizes or statistics, no row of three identical cards, no "Learn more" that leads nowhere.
- It works with less motion, without 3D, on a phone on its side and with the keyboard.
- CSS does the movement (transitions, scroll-driven animations). A library only for a real timeline, and none for smooth scrolling.`;

/** For whoever plans a website. */
export const kitOffer = (ids = SITE_FONTS) => `Milo can put tested parts into the project, in the folder "${KIT}", when the answer names them: "kit": {"scene": true or false, "fonts": ["id", …], "at": "${KIT}"}. Nobody writes or changes files in that folder. "at" is the folder next to the page, such as "public/${KIT}" when the page is public/index.html.
- "fonts": one or two families for titles and text, by the subject and not by habit: ${ids.map((f) => `${f.id} (${f.about})`).join('; ')}. They replace the system fonts for a website and work offline.
- "scene": one real 3D scene behind the whole page that scrolling moves, with light, shadows and materials, on phones too. Take it when the subject has a thing, a place or an idea that can be shown: a product that opens into its parts, a lantern on the sea at night, thousands of points that form a word and then a shape, or two to eight different things in a row (the works of a maker, the models of a product) that the camera walks along from section to section. Leave it out (false) for a page that is mainly text, photographs or a list. It can show: an object built out of simple parts (boxes, balls, cylinders, rings, tubes, turned forms like a vase, cut-out outlines) in wood, metal, glass, paper, fabric, stone, gloss or glowing; on a table in a room, on an open ground, floating over the page, among hills with firs, in dunes or on the sea; from bright day to night.
With a scene, the page is this and nothing else: 4 to 7 sections that tell the subject from beginning to end, each holding the scene still while its few words are read, then below it, where they are needed, ordinary sections for a form, a table or questions. The scene stays behind all the telling sections, it is no picture in the first screen. Between two sections everything glides: which object is looked at, where the object stands (left, middle, right), how near, turned how far, the camera round it and above it, open or closed, how strongly it glows, the hour from day to night, a walk forward, and which shape the points form. So "design" holds a table with one row for each section: its title and words, and these values. The object is written there as a list of its real parts with material, colour and place, 8 to 25 of them (several objects: 5 to 15 each). Nothing else can be drawn or moved, so plan nothing else: no own WebGL, no textures, no lettering on the object, no other path of the camera.
Words and scene come from one hand: one step makes index.html, style.css and scene.js, next to each other. What the visitor can touch changes the scene (colour or finish of a part, the hour, open or closed), in that same step or one after it.
No prices, weights, dates, names or promises that the user did not give: leave them out, or write a clear placeholder and name it in "assumptions".`;

const GUIDE = `The 3D scene of this page is ready in "KIT": load it, never change or copy it, and write no three.js of your own. Everything it understands stands here; site3d.js is packed into a few endless lines, so do not open or search it. Write scene.js early and look at the page, instead of planning it for long. The page then needs exactly this:
<link rel="stylesheet" href="KIT/site3d.css"> before your own style.css.
<main> with one <section id="…" data-scene><div class="say">…</div></section> for each moment of the scene, 4 to 7 of them, each with few words, a title (<h1> in the first, <h2> in the others) and then one or two sentences: the page holds the scene while they are read. On a wide screen class "right", "middle" or "below" on the section moves the words (they stand left without one), and the object goes to the other side by itself. A section with a form or a table also gets class "tall". The words lie directly on the scene: **no panel, card or coloured box behind them**, because it hides the scene. The kit keeps them readable by itself: it makes a word light or dark where its colour does not hold on the room, and lets the tone of the room come in softly behind the words. So never answer a fault about contrast with a background. Ordinary content after the scene goes into <div class="after"> behind the last section, not into a data-scene section.
At the end of the body <script src="KIT/site3d.js"></script> and then <script src="scene.js"></script>, which holds the numbers:
const scene = site3d({
  place: 'table',      // table (wall and table in one colour), open (endless ground), air (floats over the page's own background), hills, dunes, sea
  light: 'window',     // window (sun through a window and leaves), blinds, spot, plain
  color: '#5d6f6b',    // the colour of the room, ground or water. --ground in your CSS is a darker tone of it. Also sky: '#…' for hills, dunes and sea
  accent: '#c98d4b',
  object: [ …parts… ], // what stands there, or points: { shapes: [ … ], colors: ['#…', '#…'] }, or both. Several things in a row instead: objects: [ [ …parts… ], { size: 0.6, parts: [ …parts… ] }, … ], up to 8; size makes one smaller than the tallest. Not with hills or dunes
  sections: { top: { side: 1, hour: 0.3, turn: -20 }, parts: { side: 0, open: 1 }, … } // one row for each section id
});
A section's row, every value a number that glides to the next one while the visitor scrolls. What a row leaves out stays as it was in the row before:
object which one of several is looked at (0, 1, 2 …): the camera walks there, so give them the order of the sections; side how far it stands to the left (-1) or right (1), always opposite to the words; up -1 to 1 (0.35 with words "below"); near 1 fits well, 1.4 is close, 0.6 far; turn the object's turn in degrees; around the camera's way round it in degrees (on a table at most 34, because the wall is behind it); high the camera's height in degrees (5 level, 60 from above); open 0 closed to 1 taken apart; glow 0 to 1.5 for glowing parts; hour 0 bright day, 0.5 low sun, 1 night; along 0 to 1 a walk forward through hills and dunes, past the object, or a glide over the sea with it; shape which of the points' shapes is formed (0, 1, 2 …). phone: { … } inside a row holds other values for phones. Phones put the object above the words by themselves.
Let at least two different things change over the page (open and turn, hour and around), so that it tells something. hour suits the words: dark text needs a light scene.
A part: { name: 'shade', shape, finish, color: '#…', at: [x, y, z], tilt: [degrees x, y, z], apart: [x, y, z], spin: turns per minute, repeat: { count: 8, around: 1.2 } in a circle of that radius or { count: 5, step: [0, 0.3, 0] } in a row, both: true for the same part on the other side as well (x mirrored: legs, arms, handles) }. y points up, and "at" is the middle of the part, except for turned, which stands on its "at". Any scale works, because the whole is fitted. apart is how far the part moves when the object opens: choose it so that the parts line up in order with gaps.
shape and its sizes: box size [width, height, depth] with the height pointing up, so a seat or a table top is [1, 0.06, 1], round; ball size (width) squash; cylinder size [w, h] top (upper width) hollow (wall, such as 0.08, for a cup); cone size [w, h]; ring size (width) thick; turned profile [[distance from the middle, height], …] from the bottom up, like on a potter's wheel, smooth false for edges; tube path [[x, y, z], …] thick closed; plate outline 'M…Z' (the d of an SVG path) size (one number, its longest side) thick, upright like a sign; tilt [90, 0, 0] lays it down.
finish: matte, satin, gloss, metal, glass, paper, wood, fabric, stone, glow. A lamp is a small ball with glow inside a shade of paper or fabric, which then lights up by itself.
Build the object with care: 8 to 25 parts in true proportions, with the details that make people recognise it, thin edges, feet, seams, screws. Bent wood, wire, handles and legs are tubes through 4 to 8 points, and a chair is two or three such tubes with a thin seat and back, which stands on four feet or two full loops: use both: true. The place makes the sea, the sky, the ground, the wall and the mist by itself, so they are never parts. No part floats (only what really does gets float: true) or cuts through another by accident: work out where each part ends, because the next one begins there. Real colours of real materials, not pure ones.
Shapes for points: 'cloud', 'ball', 'wave', 'ring', { text: 'two words' }, { outline: 'M…Z' }, { object: [ …parts… ] }.
From your own script: scene.change('shade', { color: '#…', finish: 'paper', size: 1.1 or [1, 1.2, 1], hidden: true }) changes named parts at once; scene.set({ hour: 1 }) holds a value everywhere and scene.set({ hour: null }) gives it back; scene.turn(30); scene.on3d is false where a computer has no 3D. Use them for something to touch. The visitor can already turn the object by dragging.
The kit does the fading of the words, the menu's aria-current, less motion, slow computers and a page without 3D (html then has the class no-3d: give --ground a colour on which every word can be read). Do not write scroll listeners, and no position, height or opacity for section[data-scene] and .say. The menu is a fixed <header> with transparent ground: the name, and a <ul> with at most five links to the sections. On a phone the kit makes one line with a menu button out of it by itself, so write no CSS for that and no second menu. Class names that begin with kit- belong to the kit: give yours other names.`;

const fontsPart = (fonts: string[], at: string) => {
  const chosen = SITE_FONTS.filter((f) => fonts.includes(f.id));
  return chosen.length ? `Fonts are ready: <link rel="stylesheet" href="${at}/fonts.css"> gives ${chosen.map((f) => `font-family "${f.family}" (weights ${f.weight.replace(' ', ' to ')}${f.stretch ? `, font-stretch ${f.stretch.replace(' ', ' to ')}` : ''}${f.italic ? ', with italics' : ''})`).join(' and ')}. Put a system font behind each as a fallback.` : '';
};
export type SiteKit = { scene: boolean; fonts: string[]; at: string };
/** For whoever builds a page with it. */
export const kitGuide = (kit: SiteKit) => [kit.scene ? GUIDE.replaceAll('KIT', path.posix.basename(kit.at)) : '', fontsPart(kit.fonts, path.posix.basename(kit.at))].filter(Boolean).join('\n\n');

/** For whoever judges the work: the parts are Milo's, and the worker was told to use them. */
export const kitNote = (kit: SiteKit | undefined) => (kit ? `Milo itself put the folder "${kit.at}" into the project, because the plan asked for it, and told the agents exactly how to use it. ${[
  kit.scene ? '"site3d.js" and "site3d.css" make the 3D scene: <section data-scene> with the words in .say, and the numbers in scene.js, are the agreed way, and not an idea of the agent. Nobody writes three.js, GSAP or scroll listeners beside it, and no step may ask for that. When the scene is wrong, change the rows and parts in scene.js, the order of the sections or the words. The kit alone sets the place, the background and the contrast of .say and of the menu over the scene, and it does so in a CSS layer that no rule of the page can beat, so no fix tries to' : '',
  kit.fonts.length ? '"fonts.css" loads its fonts' : ''].filter(Boolean).join('; ')}. The files in "${kit.at}" stay as they are.` : '');
const OWN_3D = /\bthree(?:\.min|\.module)?\.js\b|\bgsap\b|scrolltrigger|webglrenderer|@react-three|orbitcontrols/i;
/** Said last to free models that plan a website: what stands in the middle of a long request gets lost. */
export const ONLY_KIT = 'The 3D of this website comes only from Milo\'s ready scene, "kit": {"scene": true, …}, which also shows several objects in a row that the camera walks along. The other choice is a page without any 3D.';
/** The guide for whoever plans with the scene, so that the page's frame is not made up before anybody knows it. */
export const planWithScene = () => `This is how a page with Milo's scene is made, and whoever builds it gets the same guide. Plan by it: the ids of the sections, the rows of numbers and the parts of the object belong into "design", and the step that makes the page names index.html, style.css and scene.js. Write no HTML for the page into the prompt, only its words.\n<guide>\n${GUIDE.replaceAll('KIT', KIT)}\n</guide>`;
/** A plan that takes the scene and still writes a page's frame or a way of loading that the scene does not know. */
export const ownFrame = (plan: { kit?: { scene?: boolean | null } | null; steps?: object[] | null; prompt?: string | null; prompts?: object | null }) => {
  const said = JSON.stringify([plan.steps || [], plan.prompt || '', plan.prompts || {}]);
  return plan.kit?.scene && ((/<(?:section|main|body)\b/i.test(said) && !/data-scene/.test(said)) || /\bkit\/scene\.js|\bscene contract\b/i.test(said)) ? 'the plan takes Milo\'s 3D scene, but it writes a frame for the page that the scene does not know, so nothing would appear.' : '';
};
/** Asked once when free models plan a website and leave out Milo's scene: left alone, they draw a plain page, even for a festival by the sea. */
export const NO_KIT = `the plan has no 3D scene ("kit": {"scene": true, …}). Milo has tested parts for this website, and free models build a much better page with them, so decide about them on purpose. "scene" first: is there a place, a thing or a mood in the subject that could stand behind the words while the visitor scrolls (the sea after sunset with a pier and its lamps, a room with the product, a hill at dawn)? Then take "kit": {"scene": true, "fonts": [one or two ids from the list], "at": "kit"}, let the first step make index.html, style.css and scene.js together, and put into "design" the table with one row for each section (its words, where the object stands, how near, how high the camera, the hour) and the object as a list of parts. What the visitor fills in or reads in a list comes below the scene, in a step after it. Only when the page is mainly text, photographs or a list, answer "kit": {"scene": false, "fonts": [one or two ids], "at": "kit"}.`;
/** A plan that takes Milo's scene and still lets somebody write one: the agents then work against each other. */
export function twoScenes(plan: { kit?: { scene?: boolean | null } | null; steps?: object[] | null; prompt?: string | null }, /** Free models build this website. */ weak = false): string {
  if (!plan.kit?.scene && !weak) return '';
  // "No three.js of your own" is no such wish.
  const said = JSON.stringify([plan.steps || [], plan.prompt || '']).split(/(?<=[.!?;])\s|\\n/).filter((s) => OWN_3D.test(s) && !/\b(?:no|not|never|without|instead of|don.t)\b/i.test(s));
  if (said.length && weak) return `the steps let an agent write or load a 3D scene of its own (${OWN_3D.exec(said[0])![0]}), which the agents of this project do not do well. ${ONLY_KIT} Change the steps, not only the word in "kit": take out every step, file, sentence and check about three.js, GSAP, a renderer or a camera. The steps are then these: first one that makes index.html, style.css and scene.js together, with Milo's scene, the words of every section and the objects as lists of parts, and after it one for the form or whatever else the visitor uses.`;
  return said.length ? `"kit" takes Milo's ready 3D scene, but the steps also let an agent write or load a scene of its own (${OWN_3D.exec(said[0])![0]}). Choose one. With "kit": {"scene": true}, one step makes index.html, style.css and scene.js with Milo's scene, and no step names three.js, GSAP or files for them.` : '';
}

/** Whoever plans sees only the offer, and some make up how the scene is loaded. The wishes stay, the made-up way goes. */
const withoutGuess = (text: string) => text
  // A page that is written out: its words and ids stay, its tags go.
  .replace(/(?:<!doctype html[^>]*>\s*)?<html\b[^]*?<\/html>/gi, (page) => `The words of the page, with the ids that later steps use:\n${page.replace(/<head\b[^]*?<\/head>|<(script|style)\b[^]*?<\/\1>/gi, '').replace(/<\w+[^>]*?\bid=["']([^"']+)["'][^>]*>/g, ' (#$1) ').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim()}`)
  .replace(/\bdata-(?!scene\b|theme\b|tone\b)([\w-]+)="([^"\n]*)"/g, '$1: $2')
  .split('\n').map((line) => line.split(/(?<=[.!?;])\s+/).filter((s) => !/\bkit\/scene\.js|\bscene contract\b|#scene\b|id="scene"|\bdata-(?:hour|object|camera|position|glow|near|turn)\b|\bno (?:other scripts?|scripts?\b|[^.]{0,40}javascript)|\bcreate only\b|\blink only\b/i.test(s)).join(' ')).filter((line, i, all) => line.trim() || all[i - 1]?.trim()).join('\n');
const names = (files: string[] | null | undefined, which: RegExp) => Boolean(files?.some((f) => which.test(f)));
/**
 * The page, its words and its scene come from one hand. Cut in two, the first agent builds sections that the scene does
 * not know, and the second one may not touch them. So Milo joins such steps, and the plan keeps the rest.
 */
export function oneHand(plan: Pick<AutoPlan, 'steps' | 'prompt' | 'prompts'>) {
  // Nobody writes into the kit: its fonts are there, and the page's own files stand beside the page.
  const own = (f: string) => f.replace(/^(.*?)kit\/(?!site3d|fonts)([\w-]+\.js)$/i, '$1$2'), theirs = (f: string) => /(^|\/)kit\//i.test(own(f));
  for (const s of plan.steps || []) {
    if (s.files) s.files = s.files.map(own).filter((f) => !theirs(f));
    s.checks = s.checks.map((c) => (c.type === 'file' ? { ...c, path: own(c.path) } : c));
  }
  const steps = plan.steps || [], page = steps.findIndex((s) => names(s.files, /\.html?$/i)), scene = steps.findIndex((s) => names(s.files, /(^|\/)scene\.js$/i));
  if (page < 0 || page === scene) return false;
  // Nobody makes the scene: the plan took it for a file that Milo brings. So it belongs to whoever makes the page.
  if (scene < 0) {
    const html = steps[page].files!.find((f) => /\.html?$/i.test(f))!;
    steps[page].files = [...steps[page].files!, path.posix.join(path.posix.dirname(html), 'scene.js')];
  }
  const a = scene < 0 ? page : Math.min(page, scene), b = scene < 0 ? page : Math.max(page, scene), one = steps.slice(a, b + 1), to = (n: number) => (n <= a ? n : n <= b + 1 ? a + 1 : n - (b - a));
  const all = <T>(pick: (s: AutoPlanStep) => T[] | null | undefined, most: number) => [...new Map(one.flatMap((s) => pick(s) || []).map((x) => [JSON.stringify(x), x])).values()].slice(0, most);
  const joined: AutoPlanStep = {
    ...one[0], title: 'The page with its scene', goal: one.map((s) => `${s.title}: ${withoutGuess(s.goal)}`).join('\n').slice(0, 4000), difficulty: 'hard', matters: true, work: 'web',
    files: all((s) => s.files, 40), checks: [...new Map([...all((s) => s.checks, 40).filter((c) => c.type === 'file' && !theirs(c.path)), ...['index.html', 'scene.js'].map((n) => ({ type: 'file' as const, path: one.flatMap((s) => s.files || []).find((f) => path.posix.basename(f).toLowerCase() === n) || '' })).filter((c) => c.path)].map((c) => [JSON.stringify(c), c])).values()].slice(0, 8), skills: all((s) => s.skills, 20), plugins: all((s) => s.plugins, 20), login: one.find((s) => s.login)?.login,
    after: one[0].after && [...new Set(one.flatMap((s) => s.after || []).filter((n) => n <= a))],
  };
  const told = (n: number) => (n === 1 ? plan.prompt : plan.prompts?.[String(n)]) || '';
  // A skeleton page in the lead's prompt would win over the guide, so only its words come along.
  const notes = one.map((_, i) => withoutGuess(told(a + 1 + i)).replace(/```html?\b[^]*?```/gi, '(a draft of the page was here; build it by the guide instead)')).filter(Boolean).join('\n\n');
  const prompt = [`Make the page, its styles and scene.js together in this step, complete and finished to look at, with real words in every section and every object built: ${one.map((s) => withoutGuess(s.goal)).join(' ')}\nThe sections, their ids and their words are made for the scene, exactly in the way that Milo's guide to its parts says. The fonts and the scene's files are there already.`, notes ? `Notes of the plan, for the words, colours and sizes. Where they say how the scene is loaded or which attributes and values it takes, they only guess: the guide decides, and its values have to show what the notes wish for. Where they leave the scene, the styles or the words to another step, or speak of a skeleton, that no longer holds:\n${notes}` : ''].filter(Boolean).join('\n\n').slice(0, 40_000);
  const prompts: Record<string, string> = {};
  for (const [n, text] of Object.entries(plan.prompts || {})) if (+n <= a || +n > b + 1) prompts[String(to(+n))] = text;
  plan.steps = [...steps.slice(0, a), joined, ...steps.slice(b + 1).map((s) => ({ ...s, after: s.after && [...new Set(s.after.map(to))] }))];
  if (a) prompts[String(a + 1)] = prompt; else plan.prompt = prompt;
  plan.prompts = prompts;
  return true;
}

/** The plan's wish, put right: only fonts that there are, and a folder inside the project. */
export function readKit(wish: { scene?: boolean | null; fonts?: string[] | null; at?: string | null } | null | undefined): SiteKit | null {
  if (!wish) return null;
  const fonts = SITE_FONTS.filter((f) => wish.fonts?.some((w) => w.toLowerCase().replace(/\s+/g, '-') === f.id)).map((f) => f.id).slice(0, 3);
  const at = (wish.at || KIT).replaceAll('\\', '/').replace(/^\.\/|\/+$/g, '');
  const fine = /^(?:[\w-]+\/){0,3}kit$/.test(at);
  return wish.scene || fonts.length ? { scene: Boolean(wish.scene), fonts, at: fine ? at : KIT } : null;
}

const face = (f: SiteFont, style: string, file: string) => `@font-face { font-family: '${f.family}'; src: url(fonts/${file}) format('woff2'); font-weight: ${f.weight}; font-style: ${style};${f.stretch ? ` font-stretch: ${f.stretch};` : ''} font-display: swap; }`;
/** Puts the chosen parts into the project. `source` is resources/sitekit. Returns the files, from the project folder. */
export async function putKit(root: string, source: string, kit: SiteKit): Promise<string[]> {
  let folder = root;
  for (const part of [...kit.at.split('/'), ...(kit.fonts.length ? ['fonts'] : [])]) {
    folder = path.join(folder, part);
    const info = await lstat(folder).catch(() => null);
    if (info && (info.isSymbolicLink() || !info.isDirectory())) throw Error(`"${part}" is not a folder of the project.`);
    if (!info) await mkdir(folder);
  }
  const files: string[] = [];
  const at = (name: string) => path.join(root, ...kit.at.split('/'), ...name.split('/'));
  const copy = async (from: string, name: string) => { await copyFile(path.join(source, from), at(name)); files.push(`${kit.at}/${name}`); };
  if (kit.scene) for (const f of ['site3d.js', 'site3d.css', 'LICENSE.txt']) await copy(f, f);
  const css: string[] = [], rights: string[] = [];
  for (const f of SITE_FONTS.filter((x) => kit.fonts.includes(x.id)))  {
    for (const style of f.italic ? ['normal', 'italic'] : ['normal']) { await copy(`fonts/${f.id}-${style}.woff2`, `fonts/${f.id}-${style}.woff2`); css.push(face(f, style, `${f.id}-${style}.woff2`)); }
    rights.push(`${f.family}\n\n${await readFile(path.join(source, 'fonts', `${f.id}.txt`), 'utf8')}`);
  }
  if (css.length) {
    await writeFile(at('fonts.css'), `/* Free fonts (SIL Open Font License, see fonts/LICENSES.txt), put here by Milo. */\n${css.join('\n')}\n`);
    await writeFile(at('fonts/LICENSES.txt'), rights.join('\n\n----\n\n'));
    files.push(`${kit.at}/fonts.css`, `${kit.at}/fonts/LICENSES.txt`);
  }
  // Not the work of whoever builds next: what an agent changed is told by the time of a file.
  for (const f of files) await utimes(path.join(root, f), MADE, MADE);
  return files;
}
