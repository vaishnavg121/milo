import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { factsOf, isKindFolder } from '../../src/main/brain/map';
import { Brain } from '../../src/main/brain/service';
import { foundVaults } from '../../src/main/brain/vaults';
import { joined, pictureOf, subjectsOf, type MapNote } from '../../src/main/brain/subjects';
import { css, graphColours } from '../../src/renderer/src/brain/colours';
import { brainData } from '../../src/renderer/src/brain/form';
import { ALL } from '../../src/renderer/src/brain/inside';
import { defaultStudio, palettes, resolveTheme } from '../../src/shared/appearance';
import { brainVault } from '../support/brainVault';

const folder = async (t: { after: (f: () => Promise<unknown>) => void }) => {
  const at = await mkdtemp(path.join(os.tmpdir(), 'milo-brain-'));
  t.after(() => rm(at, { recursive: true, force: true }));
  return at;
};
const note = (id: number, at: string, more: Partial<MapNote> = {}): MapNote => ({ id, path: `${at}.md`, title: at.split('/').at(-1)!, kind: 1, day: '2026-03-01', open: false, tags: [], links: [], ...more });
const nearOf = (notes: MapNote[]) => {
  const near: number[][] = notes.map(() => []);
  for (const [a, b] of joined(notes)) (near[a].push(b), near[b].push(a));
  return near;
};
const subjects = (notes: MapNote[]) => subjectsOf(notes, nearOf(notes), isKindFolder);
async function open(t: Parameters<typeof folder>[0], vault: () => { folder: string; read: string[] } | null) {
  const settings = new Map<string, unknown>();
  const opened: string[] = [];
  let shut: () => Promise<void> = async () => {};
  t.after(() => shut());
  const brain = new Brain(
    { setting: <T>(k: string, f: T) => (settings.has(k) ? (settings.get(k) as T) : f), saveSetting: (k, v) => void settings.set(k, v) },
    { file: path.join(await folder(t), 'brain.sqlite3'), vault, clean: (s) => s.replace('sk-secret', '[key]'), open: async (u) => opened.push(u), changed: () => {} },
  );
  shut = () => brain.close();
  return { brain, opened, read: async () => { await brain.refresh(); return brain.view(); } };
}

test('a note gives its title, kind, day, tags and links, and never its words', () => {
  const text = '---\ntitle: "Maps"\ntype: "diary"\ndate: 2026-02-03\nprivate: false\nctv-format: 1\ntags: [travel, "#by-train"]\n---\nWent to [[Topics/Coding/Git.md#Branches|git]] and [[Packing]], ![[photo.png]] [more](../Notes/Old%20plan.md) #rain\n```\n[[not a link]] #nothing\n```\n`[[nor this]]`';
  assert.deepEqual(factsOf('Anything/Maps.md', text, 0), { title: 'Maps', kind: 3, day: '2026-02-03', open: true, tags: ['travel', 'by-train', 'rain'], links: ['topics/coding/git', 'packing', '../notes/old plan'] });
  // Without properties the folder and the name tell, and nobody else may read it.
  assert.deepEqual(factsOf('Journal/2026-01-05.md', 'Slept well', Date.UTC(2026, 5, 1)), { title: '2026-01-05', kind: 3, day: '2026-01-05', open: false, tags: [], links: [] });
  assert.deepEqual(['01 Topics/Bread.md', 'Projects/App.md', 'Archive/ChatGPT/Hello.md', 'Ideas/Boat.md'].map((p) => factsOf(p, '', 0)!.kind), [0, 2, 4, 1]);
  // What Milo wrote is never for agents, whatever it says.
  assert.equal(factsOf('Milo/Projects/App.md', '---\nprivate: false\nctv-format: 1\n---\n', 0)!.open, false);
  assert.equal(factsOf('Milo/Suggestions.md', '---\ntype: "suggestions"\n---\n', 0), null);
});

test('subjects come from the topic pages, else from tags, else from folders, else from the links', () => {
  assert.deepEqual(subjects([note(1, 'Topics/Coding/Git', { kind: 0 }), note(2, 'Topics/02 Coding', { kind: 0 }), note(3, 'Topics/Cooking', { kind: 0 }), note(4, 'Diary/2026-03-01', { kind: 3, links: ['git'] }), note(5, 'Archive/Chat', { kind: 4, links: ['2026-03-01'] }), note(6, 'Notes/Lost')]), ['Coding', 'Coding', 'Cooking', 'Coding', 'Coding', null]);
  assert.deepEqual(subjects([note(1, 'a', { tags: ['travel/by-train', 'x'] }), note(2, 'b', { tags: ['travel'] }), note(3, 'c', { tags: ['food'] }), note(4, 'd', { tags: ['food'] })]), ['Travel', 'Travel', 'Food', 'Food']);
  assert.deepEqual(subjects([note(1, 'Life/Garden/Seeds'), note(2, 'Life/Garden/Herbs'), note(3, 'Life/Work/Plan')]), ['Garden', 'Garden', 'Work']);
  const linked = subjects([note(1, 'Hub'), ...[2, 3, 4].map((i) => note(i, `n${i}`, { links: ['hub'] })), note(5, 'Far'), ...[6, 7, 8].map((i) => note(i, `n${i}`, { links: ['far'] }))]);
  assert.deepEqual(linked, ['Hub', 'Hub', 'Hub', 'Hub', 'Far', 'Far', 'Far', 'Far']);
});

test('a link by name goes to the note with the shortest path, and each pair counts once', () => {
  assert.deepEqual(joined([note(1, 'Deep/In/Here/Git'), note(2, 'Git', { links: ['a'] }), note(3, 'A', { links: ['git', 'deep/in/here/git', 'nowhere', 'a'] })]), [[1, 2], [0, 2]]);
});

test('at most eight subjects have a place, and the small ones are the pages of the last', () => {
  const all = Array.from({ length: 12 }, (_, s) => Array.from({ length: 14 - s }, (_, k) => note(s * 20 + k + 1, `Topics/S${String.fromCharCode(65 + s)}/Page ${s} ${k}`, { kind: 0 }))).flat();
  const p = pictureOf(all, isKindFolder);
  assert.deepEqual(p.subjects.map((s) => s.name), ['SA', 'SB', 'SC', 'SD', 'SE', 'SF', 'SG', 'Other']);
  assert.deepEqual(p.subjects[7].topics, ['SH', 'SI', 'SJ', 'SK', 'SL']);
  assert.equal(p.subjects[0].topics.length, 14);
  assert.ok(p.notes.every((n) => (n[3] < 0 ? -1 - n[3] : n[3]) < Math.max(1, p.subjects[n[2]].topics.length)));
  // Notes that belong nowhere are still shown, and one alone as well.
  assert.deepEqual(pictureOf([note(1, 'Lost')], isKindFolder).subjects, [{ name: 'Notes', topics: [] }]);
  assert.deepEqual(pictureOf([], isKindFolder), { subjects: [], notes: [], links: [], first: '', days: 1, places: new Map() });
});

test('in a large vault the chats of a day are one dot, and its links stay', () => {
  const all = [note(1, 'Topics/Git', { kind: 0 }), ...[2, 3, 4].map((i) => note(i, `Archive/c${i}`, { kind: 4, day: '2026-03-05', links: ['git'], open: i < 4 })), note(5, 'Archive/c5', { kind: 4, day: '2026-03-06', links: ['git'] })];
  const p = pictureOf(all, isKindFolder, undefined, 4);
  assert.deepEqual(p.notes.map((n) => [n[0], n[6]]), [[1, 'Git'], [0, '3 chats on 5 March 2026'], [5, 'c5']]);
  assert.deepEqual([p.links, p.first, p.days, p.notes[1][5]], [[0, 1, 0, 2], '2026-03-01', 5, 0]);
  assert.equal(pictureOf(all, isKindFolder).notes.length, 5);
});

test('the map reads the chosen folders and what Milo wrote, and nothing else', async (t) => {
  const root = await folder(t);
  const out = await folder(t);
  for (const d of ['Topics', 'Closed', 'Milo', '.obsidian', 'Topics/.hidden']) await mkdir(path.join(root, d), { recursive: true });
  for (const [f, text] of [['Topics/Git.md', 'x'], ['Topics/Key.md', '---\ntitle: "My sk-secret"\n---\n'], ['Closed/Secret.md', 'x'], ['Milo/Page.md', 'x'], ['.obsidian/x.md', 'x'], ['Topics/.hidden/x.md', 'x']]) await writeFile(path.join(root, f), text);
  await writeFile(path.join(out, 'Outside.md'), 'x');
  await symlink(out, path.join(root, 'Topics', 'Way out'), 'junction');
  let vault: { folder: string; read: string[] } | null = null;
  const { brain, opened, read } = await open(t, () => vault);
  assert.equal((await read()).state, 'none');
  vault = { folder: root, read: ['Topics'] };
  const view = await read();
  assert.deepEqual([view.state, view.notes.map((n) => n[6]).sort()], ['ready', ['Git', 'My [key]', 'Page']]);
  await brain.open(view.notes.find((n) => n[6] === 'Git')![0]);
  assert.match(opened[0], /^obsidian:\/\/open\?path=.*Topics.*Git\.md$/);
  await assert.rejects(brain.open(99), /not there/);
  // A folder that is taken away leaves the picture, and the vault leaves nothing behind.
  vault = { folder: root, read: [] };
  assert.deepEqual((await read()).notes.map((n) => n[6]), ['Page']);
  vault = null;
  await brain.sync();
  assert.equal((await brain.view()).state, 'none');
  await assert.rejects(brain.open(1), /not there/);
  vault = { folder: path.join(root, 'gone'), read: [] };
  assert.equal((await brain.view()).state, 'away');
});

test('the search finds words in titles and texts, and forgets what is gone', async (t) => {
  const root = await folder(t);
  await mkdir(path.join(root, 'Topics'));
  const put = (name: string, text: string) => writeFile(path.join(root, 'Topics', `${name}.md`), text);
  await put('Bread', 'Rye and wheat.');
  await put('Trips', '---\nprivate: true\n---\nWe took bread to the hills. Caf\u00e9 "quotes" OR NOT');
  // Another choice of folders is read at once, the same one only every half minute.
  let folders = ['Topics'];
  const { brain, read } = await open(t, () => ({ folder: root, read: folders }));
  let view = await read();
  const found = (words: string) => brain.find(words, view.notes.length)!.map((i) => view.notes[i][6]);
  assert.deepEqual(found('bread'), ['Bread', 'Trips']);
  assert.deepEqual([found('HILLS brea'), found('cafe'), found('quotes" OR (not*'), found('hills rye'), found('"*(')], [['Trips'], ['Trips'], ['Trips'], [], []]);
  assert.equal(brain.find('bread', 1), null);
  await put('Trips', 'We stayed at home with a longer text now.');
  folders = ['Topics', 'Two'];
  view = await read();
  assert.deepEqual([found('hills'), found('home')], [[], ['Trips']]);
  await rm(path.join(root, 'Topics', 'Bread.md'));
  folders = ['Topics', 'Three'];
  view = await read();
  assert.deepEqual([found('rye'), found('bread'), found('home')], [[], [], ['Trips']]);
});

test('inside a subject every note has one place, also without topics', async (t) => {
  for (const [notes, kinds] of [[3, 1], [1000, 19], [6000, 8]] as const) {
    const root = await folder(t);
    const read = await brainVault(root, { notes, subjects: kinds });
    const view = await (await open(t, () => ({ folder: root, read }))).read();
    for (const shown of [view, { ...view, subjects: view.subjects.map((s) => ({ ...s, topics: [] })) }]) {
      const data = brainData(shown);
      const { groups, room, placeOf, groupAt, back, into, search, places } = data.inside;
      let all = 0;
      data.subjects.forEach((_, sub) => {
        for (const g of groups(sub)) {
          all += g.its.length + Number(Boolean(g.hub));
          assert.ok(g.name && g.name !== 'Invalid Date');
          const r = room({ sub, group: g.key, part: 0 }, true)!;
          assert.ok([...r.pos.values()].flat().every(Number.isFinite));
          assert.ok(r.pos.size <= 1 + 60 + 24);
        }
        assert.ok(room({ sub, group: -1, part: 0 }, false)!.names.length <= 24);
        assert.deepEqual(back({ sub, group: -1, part: 0 }), ALL);
        assert.equal(into(sub).sub, sub);
      });
      assert.equal(all, data.dots.length);
      for (const n of data.dots) { const g = groupAt(placeOf(n))!; assert.ok(g.hub === n || g.its.includes(n)); }
      const hits = search(data.dots[0].title);
      assert.ok(hits.includes(0));
      assert.equal(places(hits).reduce((sum, p) => sum + p.n, 0), hits.length);
    }
  }
});

test('the subjects take colours of the theme, and each its own', () => {
  const looks = palettes.flatMap((p) => (['dark', 'light'] as const).map((base) => resolveTheme({ ...defaultStudio, base, palette: p.id, colors: p.colors })));
  for (const look of looks) for (const apart of [false, true]) {
    const c = graphColours(look, [...Array.from({ length: 7 }, (_, i) => ({ name: `S${i}` })), { name: 'Other' }], apart);
    assert.equal(c.subjects.length, 8);
    assert.ok([...c.subjects, ...c.kinds, c.ground, c.accent, c.bright, c.warm].flat().every((v) => v >= 0 && v <= 1));
    assert.equal(new Set(c.subjects.map(css)).size, 8, `${look.background} ${apart}`);
  }
});

test('made-up vaults of every size give a picture', async (t) => {
  for (const [notes, kinds, shown] of [[3, 1, 1], [50, 3, 3], [1000, 8, 8], [1000, 19, 8]] as const) {
    const root = await folder(t);
    const read = await brainVault(root, { notes, subjects: kinds });
    const view = await (await open(t, () => ({ folder: root, read }))).read();
    assert.deepEqual([view.notes.length, view.subjects.length], [notes, shown], `${notes} notes, ${kinds} subjects`);
    assert.ok(view.links.length >= notes, 'links');
    assert.ok(view.links.every((i) => i >= 0 && i < notes));
  }
});

test('nothing that talks to agents knows the map', async () => {
  const src = path.resolve('src');
  const files = (await readdir(src, { recursive: true })).filter((f) => /\.(?:ts|tsx|mts|mjs|js)$/.test(f)).map((f) => f.split(path.sep).join('/'));
  const who = [];
  for (const f of files) if (!f.startsWith('main/brain/') && /from '[^']*\/brain\/(?:map|service|subjects)'|import\('[^']*\/brain\//.test(await readFile(path.join(src, f), 'utf8'))) who.push(f);
  assert.deepEqual(who, ['main/index.ts']);
  // And there it is used for the window and the phone alone.
  const index = await readFile(path.join(src, 'main/index.ts'), 'utf8');
  assert.deepEqual([...new Set(index.match(/\bbrain\??\.\w+(?=\()/g))].sort(), ['brain.find', 'brain.folders', 'brain.idOf', 'brain.open', 'brain.show', 'brain.sync', 'brain.touched', 'brain.view', 'brain?.close']);
});

test('the vaults that Obsidian knows: only the places are read, and what is no vault is left out', async (t) => {
  const at = await folder(t);
  for (const name of ['One', 'Two', 'No vault']) await mkdir(path.join(at, name, name === 'No vault' ? 'x' : '.obsidian'), { recursive: true });
  await mkdir(path.join(at, 'One', 'Topics'));
  await writeFile(path.join(at, 'One', 'Topics', 'A.md'), 'a');
  await writeFile(path.join(at, 'One', '.obsidian', 'B.md'), 'not counted');
  const list = path.join(at, 'obsidian.json');
  await writeFile(list, JSON.stringify({ vaults: { a: { path: path.join(at, 'Two') }, b: { path: path.join(at, 'One'), open: true }, c: { path: path.join(at, 'No vault') }, d: { path: path.join(at, 'Gone') }, e: { path: 'One' }, f: null } }));
  assert.deepEqual((await foundVaults(list)).map((v) => [v.name, v.notes, Boolean(v.changed)]), [['One', 1, true], ['Two', 0, false]]);
  await writeFile(list, '{ broken');
  assert.deepEqual(await foundVaults(list), []);
  assert.deepEqual(await foundVaults(path.join(at, 'none.json')), []);
});

test('the picture shows what the user chose for it, and agents get nothing by that', async (t) => {
  const at = await folder(t);
  const open1 = '---\nprivate: false\nctv-format: 1\n---\nx';
  for (const [name, text] of [['Topics/Bread.md', open1], ['Diary/2026-01-05.md', open1], ['Loose.md', 'x'], ['.obsidian/plugins/Secret.md', 'x']]) {
    await mkdir(path.dirname(path.join(at, name)), { recursive: true });
    await writeFile(path.join(at, name), text);
  }
  const vault = { folder: at, read: ['Topics'] };
  let given: typeof vault | null = vault;
  const { brain, read } = await open(t, () => given);
  const titles = async () => (await read()).notes.map((n) => [n[6], n[5]]).sort();
  assert.deepEqual(await titles(), [['Bread', 1]]);
  assert.deepEqual(await brain.folders(), [{ path: '', notes: 1, on: false }, { path: 'Diary', notes: 1, on: false }, { path: 'Topics', notes: 1, on: true }]);
  await brain.show(['', 'Diary', 'Topics']);
  // The diary is in the picture now, but agents still get only what the vault's settings allow.
  assert.deepEqual(await titles(), [['2026-01-05', 0], ['Bread', 1], ['Loose', 0]]);
  given = { ...vault, read: ['Topics', 'Diary'] };
  assert.deepEqual(await titles(), [['2026-01-05', 1], ['Bread', 1], ['Loose', 0]]);
  await assert.rejects(brain.show(['../Elsewhere']), /not in your vault/);
  await brain.show(['Diary']);
  assert.deepEqual(await titles(), [['2026-01-05', 1]]);
  // Without the vault the choice is forgotten too.
  given = null;
  await brain.sync();
  given = vault;
  assert.deepEqual(await titles(), [['Bread', 1]]);
});
