// A folder with the user's own films, recordings and pictures: what Milo sees in it, the film it makes, and that the
// user's files stay as they are. FFmpeg is the real one where this computer has it; what is heard comes from a stand-in.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { AutoPlugins } from '../../src/main/autoPlugins';
import { leadBrief, testRequest, workerRules } from '../../src/main/autoPrompts';
import { Repository } from '../../src/main/database';
import { probe } from '../../src/main/cuts/probe';
import { findFfmpeg } from '../../src/main/media/ffmpeg';
import { Material, coverArgs, doubts, edges, photoArgs, spelled } from '../../src/main/media/material';
import { MediaService } from '../../src/main/media/service';
import { PluginSecrets } from '../../src/main/pluginSecrets';
import { PluginService } from '../../src/main/pluginService';
import type { AutoRun } from '../../src/shared/auto';
import { MATERIAL_TOOLS, MEDIA } from '../../src/shared/media';

const ffmpeg = findFfmpeg();
const has = { skip: !ffmpeg && 'FFmpeg is not on this computer' };
const plain = { encrypt: async (v: string) => Buffer.from(v), decrypt: async (b: Buffer) => b.toString(), valid: () => true };
const ff = (...args: string[]) => void execFileSync(ffmpeg!, ['-v', 'error', '-y', ...args]);
const sum = async (f: string) => createHash('sha256').update(await readFile(f)).digest('hex');
const photo = (color: string) => { const c = createCanvas(160, 120); const p = c.getContext('2d'); p.fillStyle = color; p.fillRect(0, 0, 160, 120); return c.toBuffer('image/jpeg'); };

async function folder() {
  const base = await mkdtemp(path.join(os.tmpdir(), 'milo-material-'));
  const root = path.join(base, 'My shop');
  for (const d of ['clips', 'photos', '.hidden']) await mkdir(path.join(root, d), { recursive: true });
  // Two seconds of a tone, one of quiet, two of a tone: two sentences for the stand-in.
  ff('-f', 'lavfi', '-i', 'color=c=red:s=320x180:r=25:d=5', '-f', 'lavfi', '-i', "aevalsrc='0.4*sin(880*t)*(lt(t,2)+gt(t,3))':d=5:s=48000", '-c:v', 'libx264', '-c:a', 'aac', path.join(root, 'clips/talk.mp4'));
  ff('-f', 'lavfi', '-i', 'color=c=blue:s=320x180:r=25:d=2', '-c:v', 'libx264', path.join(root, 'clips/oven.mov'));
  ff('-f', 'lavfi', '-i', 'sine=f=300:d=3', path.join(root, 'tune.mp3'));
  await writeFile(path.join(root, 'photos/rye.jpg'), photo('#0a0'));
  await writeFile(path.join(root, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><circle cx="20" cy="10" r="8" fill="#222"/></svg>');
  await writeFile(path.join(root, 'about.txt'), 'A shop');
  await writeFile(path.join(root, '.hidden/secret.jpg'), photo('#000'));
  let heard = 0, said = 0;
  const ear = {
    ready: () => true,
    words: async ({ samples, rate }: { samples: Float32Array; rate: number }) => {
      heard++;
      // The talk hums lower than the tune, in which there are no words. Each loud stretch comes on its own.
      let crossings = 0;
      for (let i = 1; i < samples.length; i++) if (samples[i - 1] < 0 && samples[i] >= 0) crossings++;
      if (crossings / (samples.length / rate) > 200) return [];
      return (said++ % 2 ? ['Come', 'by.'] : ['We', 'open.']).map((text, i) => ({ text, at: 0.2 + i * 0.6 }));
    },
  };
  const material = new Material({ editor: () => ffmpeg, ear, letters: () => path.resolve('resources/captions.ttf'), folder: path.join(base, 'kept') });
  return { base, root, material, heard: () => heard, done: () => rm(base, { recursive: true, force: true }) };
}
const signal = () => AbortSignal.timeout(60_000);

test('Milo tells what is in a folder, keeps what it heard, and keeps words back where somebody learns from them', has, async () => {
  const s = await folder();
  try {
    assert.equal(await s.material.is(s.root), true);
    const { text, sheets, speaks } = await s.material.look(s.root, {}, true, signal());
    assert.match(text, /clips\/talk\.mp4: a film, 320x180, 5\.0 s, with sound.*\n\s+0\.\d-\S+ We open\.\n\s+[23]\.\d-\S+ Come by\./);
    assert.match(text, /clips\/oven\.mov: a film, 320x180, 2\.0 s, without sound/);
    assert.match(text, /tune\.mp3: a sound, 3\.\d s\. No words in it/);
    assert.match(text, /photos\/rye\.jpg: a picture, 160x120/);
    assert.match(text, /about\.txt: a text/);
    assert.doesNotMatch(text, /secret/);
    assert.ok(speaks && sheets.length === 1 && (await loadImage(sheets[0])).width > 600);
    const before = s.heard();
    await s.material.look(s.root, {}, true, signal());
    assert.equal(s.heard(), before, 'what was heard is kept');
    const shy = await s.material.look(s.root, { files: ['clips'] }, false, signal());
    assert.match(shy.text, /Somebody speaks in it/);
    assert.doesNotMatch(shy.text, /Come by|rye/);
    assert.doesNotMatch((await s.material.look(s.root, { files: ['clips/talk.mp4'], from: 3 }, true, signal())).text, /We open/);
    await assert.rejects(s.material.look(s.root, { files: ['nothing'] }, true, signal()), /None of these/);
    // A program is no folder with material.
    await writeFile(path.join(s.root, 'package.json'), '{}');
    assert.equal(await s.material.is(s.root), false);
  } finally {
    await s.done();
  }
});

test('a film is made from parts of the files: cuts beside the words, pictures over the speaker, captions, music and a logo', has, async () => {
  const s = await folder();
  const repo = new Repository(path.join(s.base, 'milo.sqlite3'));
  const nothing = new Proxy({}, { get: () => () => undefined });
  const media = new MediaService({ repo, secrets: new PluginSecrets(path.join(s.base, 'keys'), plain), fetch: async () => { throw Error('offline'); }, editor: () => ffmpeg, material: s.material, speech: nothing, voices: nothing, moods: nothing, depth: nothing, music: nothing, effects: nothing, painter: nothing, card: async () => null, free: async () => null } as never);
  const use = async (name: string, args: object, secret = true) => { const r = await media.call({ root: s.root, secret }, name, args as never, signal()); return { ...r, text: r.content.map((c) => ('text' in c ? c.text : '')).join('\n') }; };
  try {
    const files = ['clips/talk.mp4', 'clips/oven.mov', 'tune.mp3', 'photos/rye.jpg', 'logo.svg'];
    const sums = await Promise.all(files.map((f) => sum(path.join(s.root, f))));
    const film = {
      file: 'Milo results/reel.mp4', shape: 'square', captions: true, music: { file: 'tune.mp3' }, spelling: [{ heard: 'by', right: 'buy' }],
      parts: [{ file: 'clips/talk.mp4', from: 3, to: 5, title: 'Hello {\\b1}', over: [{ file: 'photos/rye.jpg', after: 0.5, seconds: 0.6 }, { file: 'clips/oven.mov', after: 1.1 }] }, { file: 'logo.svg', seconds: 1, ground: '#F6E9D2' }],
    };
    const made = await use('make_film', film);
    assert.equal(made.isError, undefined, made.text);
    assert.match(made.text, /Saved Milo results\/reel\.mp4.*1080x1080/s);
    assert.match(made.text, /Captions: Come buy\./);
    assert.ok(made.content.some((c) => c.type === 'image'), 'the agent sees the result');
    const out = path.join(s.root, 'Milo results/reel.mp4');
    const real = await probe(ffmpeg!, out, signal());
    assert.ok(Math.abs(real.seconds - 3) < 0.35 && real.sound && real.video?.width === 1080, JSON.stringify(real));
    const color = async (at: number) => {
      const shot = path.join(s.base, `${at}.png`);
      ff('-ss', String(at), '-i', out, '-frames:v', '1', shot);
      const c = createCanvas(1, 1), p = c.getContext('2d');
      p.drawImage(await loadImage(await readFile(shot)), 100, 500, 1, 1, 0, 0, 1, 1);
      const [r, g, b] = p.getImageData(0, 0, 1, 1).data;
      return r > 200 && g > 200 ? 'ground' : r > g && r > b ? 'talk' : g > b ? 'photo' : 'oven';
    };
    assert.deepEqual([await color(0.2), await color(0.8), await color(1.4), await color(2.7)], ['talk', 'photo', 'oven', 'ground']);
    // The same name again is the same film made better. The user's own files are never written over.
    assert.equal((await use('make_film', { ...film, captions: false })).isError, undefined);
    for (const f of ['clips/talk.mp4', 'tune.mp3']) assert.match((await use('make_film', { ...film, file: f })).text, /user’s own files/);
    assert.match((await use('edit_media', { action: 'cut', inputs: ['clips/oven.mov'], seconds: 1, file: 'clips/talk.mp4' })).text, /user’s own files/);
    assert.match((await use('make_film', { ...film, parts: [{ file: '../keys/x.mp4' }] })).text, /not a place inside/);
    assert.match((await use('make_film', { ...film, parts: [{ file: 'clips/talk.mp4', from: 9 }] })).text, /Part 1 begins at 9\.0, and .* only 5\.0 s long/);
    assert.match((await use('make_film', { ...film, parts: [] })).text, /not complete/);
    assert.match((await use('make_film', { ...film, file: 'Milo results/long.mp4', length: 20 })).text, /Nothing is made yet.*3\.\d seconds, and it should be about 20\.0.*"sure": true/s);
    assert.match((await use('look_at_material', {}, false)).text, /does not show the words/);
    const sound = await use('make_film', { file: 'Milo results/talk.mp3', parts: [{ file: 'clips/talk.mp4', from: 0, to: 2 }] });
    assert.equal(sound.isError, undefined, sound.text);
    assert.equal((await probe(ffmpeg!, path.join(s.root, 'Milo results/talk.mp3'), signal())).video, null);
    assert.deepEqual(await Promise.all(files.map((f) => sum(path.join(s.root, f)))), sums, 'nothing of the user’s changed');
    assert.deepEqual(await s.material.touched(s.root), []);
    const facts = await s.material.made(s.root, true, signal());
    assert.match(facts, /reel\.mp4: a film, 1080x1080, 3\.\d s, with sound/);
    assert.doesNotMatch(facts, /clips\//, 'only what was made');
    assert.deepEqual((await readdir(path.join(s.root, 'Milo results'))).sort(), ['reel.mp4', 'talk.mp3'], 'nothing half done stays');
    await writeFile(path.join(s.root, 'logo.svg'), 'other');
    await rm(path.join(s.root, 'photos/rye.jpg'));
    assert.deepEqual((await s.material.touched(s.root)).sort(), ['logo.svg', 'photos/rye.jpg']);
  } finally {
    repo.close();
    await s.done();
  }
});

test('edges go to the pauses, names are written right, and the calls for FFmpeg hold the numbers', () => {
  const part = (from: number, to: number, text: string, n: number) => ({ n, file: 'a', from, to, text });
  const parts = [part(1, 3, 'One two.', 1), part(3.05, 5, 'Three four.', 2)];
  const words = [{ text: 'One', at: 1 }, { text: 'two.', at: 2 }, { text: 'Three', at: 3.05 }, { text: 'four.', at: 4 }];
  const [a, b] = edges(1.2, 2.8, 6, parts, words);
  assert.ok(Math.abs(a - 0.91) < 1e-6 && Math.abs(b - 3.05) < 1e-6, 'air before, and not into the next word');
  assert.ok(Math.abs(edges(3.95, 5, 6, parts, words)[0] - 3.96) < 1e-6, 'inside a sentence: just before the word');
  assert.deepEqual(edges(1, 99, 6, [], []), [1, 6]);
  assert.deepEqual(spelled([{ text: 'Call', from: 0 }, { text: 'me', from: 1 }, { text: 'low.', from: 2 }, { text: 'now', from: 3 }], [{ heard: 'me low', right: 'Milo' }]).map((w) => w.text), ['Call', 'Milo.', 'now']);
  const frame = { width: 100, height: 200, rate: 25 };
  assert.ok(photoArgs('x.png', 2, frame, 'fill', '#101312', 'o').join(' ').includes('zoompan') && photoArgs('x.png', 2, frame, 'fill', '#101312', 'o').includes('50'));
  assert.ok(photoArgs('x.png', 2, frame, 'whole', '#F6E9D2', 'o').join(' ').includes('0xF6E9D2'));
  assert.match(coverArgs('a', [{ file: 'b', from: 1, to: 2 }, { file: 'c', from: 2, to: 3 }], 'o').join(' '), /\[0:v\]\[c0\].*\[v0\]\[c1\].*-map \[v1\]/);
});

test('an order that would go wrong is told before the film is made', () => {
  const p = (n: number, file: string, seconds: number, more = {}) => ({ n, file, kind: 'film' as const, seconds, picture: true, speaks: false, covered: false, from: 0, to: seconds, ...more });
  const said = { 'talk.mp4': [{ from: 0, to: 4, text: 'Good morning.' }, { from: 5, to: 9, text: 'We bake at four.' }, { from: 10, to: 13, text: 'Come by.' }] };
  // What a free model really sent: a greeting, silent pictures, and a note to the agent over a black screen.
  const first = [p(1, 'talk.mp4', 4.5, { speaks: true }), p(2, 'oven.mov', 6), p(3, 'rye.jpg', 3, { kind: 'picture' }), p(4, 'shop.jpg', 3, { kind: 'picture' }), p(5, 'note.m4a', 6, { kind: 'sound', picture: false, speaks: true }), p(6, 'logo.svg', 3, { kind: 'picture' })];
  const told = doubts(first, 33, 25, false, said);
  assert.equal(told.length, 3);
  assert.match(told.join(' '), /33\.0 seconds, and it should be about 25\.0.*Part 5 \(note\.m4a\).*a note to you.*2 sentences of talk\.mp4 are not used, at 5\.0-9\.0, 10\.0-13\.0/);
  const good = [p(1, 'talk.mp4', 9, { speaks: true, covered: true }), p(2, 'talk.mp4', 3, { speaks: true, from: 10, to: 13 }), p(3, 'logo.svg', 2.5, { kind: 'picture' })];
  assert.deepEqual(doubts(good, 14.5, 15, false, said), []);
  assert.deepEqual(doubts([p(1, 'a.mov', 5), p(2, 'b.jpg', 3), p(3, 'c.jpg', 3)], 11, undefined, false, {}), [], 'a film without a voice is fine');
  assert.deepEqual(doubts([p(1, 'note.m4a', 6, { kind: 'sound', picture: false, speaks: true })], 6, undefined, true, {}), []);
});

test('in such a folder the agents get the tools by themselves, in Work and in Milo mode, and others do not', has, async () => {
  const s = await folder();
  const repo = new Repository(path.join(s.base, 'milo.sqlite3'));
  const ready = { ready: true, view: () => ({ state: 'ready', done: 1, total: 1, error: null }), cancel: () => {} };
  const nothing = { model: ready, close: () => {}, drawing: ready, video: ready };
  const media = new MediaService({ repo, secrets: new PluginSecrets(path.join(s.base, 'keys'), plain), fetch: async () => { throw Error('offline'); }, editor: () => ffmpeg, material: s.material, speech: nothing, voices: nothing, moods: nothing, depth: nothing, music: nothing, effects: nothing, painter: nothing, card: async () => null, free: async () => null } as never);
  let here = true;
  const plugins = new PluginService(repo, { secrets: new PluginSecrets(path.join(s.base, 'secrets'), plain), workspace: () => null, media, material: async () => here });
  try {
    await plugins.addOwn();
    const chat = repo.createChat('Work').id;
    const given = await plugins.forRuntime(chat, 'codex', 'work', s.root);
    const server = (given.codex as Record<string, { enabled_tools: string[]; tools: object }>)['milo-media'];
    assert.deepEqual([...server.enabled_tools].sort(), [...MATERIAL_TOOLS].sort(), 'only what stays on this computer');
    assert.deepEqual(server.tools, { wait_for_media: { approval_mode: 'approve' }, look_at_material: { approval_mode: 'approve' } }, 'looking is not asked about, making is');
    assert.deepEqual((await plugins.forRuntime(chat, 'codex', 'chat', s.root)).included, []);
    plugins.setForChat(chat, MEDIA, false);
    assert.deepEqual((await plugins.forRuntime(chat, 'codex', 'work', s.root)).included, [], 'switched off for this conversation');
    here = false;
    assert.deepEqual((await plugins.forRuntime(repo.createChat('Other').id, 'codex', 'work', s.root)).included, []);
    // Milo mode, also without a talk before and when the plan forgets them.
    const auto = new AutoPlugins(() => plugins, { save: () => {}, log: () => {}, news: () => {}, wake: () => {}, folder: () => s.root, talking: () => false, read: async () => null });
    const run = { chatId: repo.createChat('y').id, statement: 'a reel', options: { share: false }, plugins: [], steps: [], material: true } as unknown as AutoRun;
    await auto.plan(run, signal(), { steps: [{ title: 'a' }] } as never, true);
    assert.deepEqual(run.plugins!.map((p) => p.id), [MEDIA]);
    assert.deepEqual(run.plugins![0].tools.filter((t) => t.on).map((t) => t.name).sort(), [...MATERIAL_TOOLS].sort());
    assert.deepEqual(auto.of(run, null), { plugins: [MEDIA] });
    const other = { ...run, material: false, plugins: [] } as AutoRun;
    await auto.plan(other, signal(), { steps: [{ title: 'a' }] } as never, true);
    assert.deepEqual([other.plugins, auto.of(other, null)], [[], {}]);
    const full = { ...run, instructions: [], assumptions: [], feedback: [], acceptance: [], summary: '', howToRun: '' } as unknown as AutoRun;
    assert.match(leadBrief(full, 'clips/talk.mp4', 'talk.mp4: We open.'), /make_film[\s\S]*talk\.mp4: We open\./);
    assert.doesNotMatch(leadBrief(full, 'clips/talk.mp4'), /make_film/);
    assert.match(testRequest(full, null, [], 'reel.mp4: a film, 25.0 s'), /25\.0 s[\s\S]*Do not ask for a page/);
    assert.doesNotMatch(testRequest(full), /Do not ask for a page/);
    assert.match(workerRules(full, { checks: [], title: 'a', goal: 'b' } as never), /never changed, moved, renamed or deleted/);
  } finally {
    await plugins.close();
    repo.close();
    await s.done();
  }
});
