import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const SUBJECTS: [string, string[]][] = [
  ['Coding', ['Maps and GPS', 'Git', 'Android', 'React', 'Databases', 'Testing', 'Build tools', 'Web sockets', 'Caching', 'Shaders']],
  ['Design', ['Colour', 'Type', 'Icons', 'Motion', 'Layout', 'Posters', 'Forms', 'Contrast']],
  ['Study', ['Statistics', 'Waves', 'Circuits', 'Linear algebra', 'Economics', 'Probability', 'Optics', 'Essays']],
  ['Cooking', ['Bread', 'Curries', 'Spices', 'Noodles', 'Breakfast', 'Pickles', 'Soups']],
  ['Travel', ['Night trains', 'Packing', 'Hill walks', 'Cycling', 'Hostels', 'Buses', 'Day trips']],
  ['Music', ['Guitar', 'Chords', 'Recording', 'Ear training', 'Mixing', 'Rhythm']],
  ['Garden', ['Tomatoes', 'Seeds', 'Compost', 'Watering', 'Herbs']],
  ...['Sport', 'Films', 'Books', 'Photography', 'Languages', 'Money', 'Home', 'Writing', 'Chess', 'Astronomy', 'History', 'Gifts'].map((s): [string, string[]] => [s, ['Plans', 'Lists', 'Questions'].map((t) => `${s} ${t.toLowerCase()}`)]),
];
/** A vault with invented notes in the same order of folders as a diary of chats: topics, projects, days and chats. Gives the folders to choose. */
export async function brainVault(root: string, o: { notes: number; subjects: number; days?: number }): Promise<string[]> {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const days = o.days ?? 540;
  const first = Date.UTC(2025, 6, 10);
  const day = (d: number) => new Date(first + d * 86_400_000).toISOString().slice(0, 10);
  const subjects = SUBJECTS.slice(0, o.subjects);
  const files = new Map<string, string>();
  const put = (at: string, props: Record<string, string | boolean | number>, body: string) => files.set(`${at}.md`, `---\n${Object.entries(props).map(([k, v]) => `${k}: ${typeof v === 'string' && k !== 'date' ? JSON.stringify(v) : v}`).join('\n')}\n---\n${body}\n`);
  const pick = <T>(list: T[]) => list[Math.floor(rnd() * list.length)];
  // The first subjects have the most notes, as in life.
  const some = () => subjects[Math.floor(rnd() ** 1.5 * subjects.length)];
  const pages: [string, string, string][] = [];
  for (const [s, topics] of subjects) for (const t of topics) if (pages.length < o.notes) pages.push([s, t, `Topics/${s}/${t}`]);
  for (const [s, t, at] of pages) put(at, { title: t, type: 'topic', date: day(Math.floor(rnd() * 200)), private: true }, `# ${t}\n\nSee also [[${pick(pages.filter((p) => p[0] === s))[1]}]] and [[${pick(pages)[1]}]].`);
  const page = () => {
    const s = some()?.[0];
    return pick(pages.filter((p) => p[0] === s)) || pick(pages);
  };
  const rest = Math.max(0, o.notes - pages.length);
  const written: string[] = [];
  for (let d = 0; d < days && written.length < rest * 0.3; d++) if (rnd() < Math.min(1, (rest * 0.3) / days) || rest * 0.3 > days) (written.push(day(d)), put(`Diary/${day(d).slice(0, 4)}/${day(d)}`, { title: day(d), type: 'diary', date: day(d), private: true }, `Worked on [[${page()[1]}]].`));
  for (let n = 0; n < rest * 0.06; n++) { const [, t] = page(); put(`Projects/${t} notebook ${n + 1}`, { title: `${t} notebook ${n + 1}`, type: 'project', date: day(Math.floor(rnd() * days)), private: true }, `About [[${t}]] and [[${page()[1]}]].`); }
  for (let n = 0; n < rest * 0.24; n++) { const [s, t] = page(); put(`Notes/${s}/Thoughts on ${t} ${n + 1}`, { title: `Thoughts on ${t.toLowerCase()}, ${n + 1}`, type: 'note', date: day(Math.floor(rnd() * days)), private: rnd() < 0.5, 'ctv-format': 1 }, `From [[${t}]].`); }
  for (let n = 0; files.size < o.notes; n++) { const [, t] = page(); const on = written.length ? pick(written) : day(Math.floor(rnd() * days)); put(`Archive/ChatGPT/${on} Questions about ${t} ${n + 1}`, { title: `Questions about ${t.toLowerCase()}, ${n + 1}`, type: 'chat', date: on, private: true }, `[[${t}]]${written.length ? ` on [[${on}]]` : ''}`); }
  await mkdir(path.join(root, '.obsidian'), { recursive: true });
  for (const folder of new Set([...files.keys()].map((f) => path.posix.dirname(f)))) await mkdir(path.join(root, folder), { recursive: true });
  const all = [...files];
  for (let i = 0; i < all.length; i += 200) await Promise.all(all.slice(i, i + 200).map(([at, text]) => writeFile(path.join(root, at), text)));
  return [...new Set(all.map(([f]) => f.split('/')[0]))].sort();
}
