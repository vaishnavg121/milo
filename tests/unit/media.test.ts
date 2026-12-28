// Milo media: pictures with a daily allowance and what comes after it, speech, sounds, and files that stay inside the
// project. The services and the speech model are stand-ins; FFmpeg is the real one where this computer has it.
import assert from 'node:assert/strict';
import { existsSync, symlinkSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { AutoPlugins } from '../../src/main/autoPlugins';
import { Repository } from '../../src/main/database';
import { editArgs, type Edit } from '../../src/main/media/edit';
import { findFfmpeg } from '../../src/main/media/ffmpeg';
import { sizeFor, unitsFor } from '../../src/main/media/pictures';
import { MediaService, MEDIA_TOOLS } from '../../src/main/media/service';
import { SOUND_KINDS, SOUND_RATE, makeSound, wav } from '../../src/main/media/sounds';
import { Speech } from '../../src/main/media/speech';
import { ready, sayNumbers } from '../../src/main/media/words';
import { PluginSecrets } from '../../src/main/pluginSecrets';
import { PluginService } from '../../src/main/pluginService';
import type { AutoRun } from '../../src/shared/auto';
import { ordersIn } from '../../src/shared/miloPlugins';
import { MEDIA, PICTURE_UNITS } from '../../src/shared/media';

const plain = { encrypt: async (v: string) => Buffer.from(v), decrypt: async (b: Buffer) => b.toString(), valid: () => true };
const ACCOUNT = '0123456789abcdef0123456789abcdef';
const drawn = (w: number, h: number) => {
  const c = createCanvas(w, h);
  const p = c.getContext('2d');
  p.fillStyle = '#c33';
  p.fillRect(0, 0, w, h);
  return c.toBuffer('image/png');
};
type Asked = { url: string; type: string; body: string };

async function setup({ editor = null as string | null, speech = true } = {}) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'milo-media-'));
  const root = path.join(base, 'project');
  await mkdir(root);
  const repo = new Repository(path.join(base, 'milo.sqlite3'));
  const asked: Asked[] = [];
  const s = {
    base, root, repo, asked, now: Date.parse('2026-12-28T10:00:00Z'), speech, editor,
    /** What the services say next. */
    cloudflare: () => Response.json({ success: true, result: { image: drawn(1024, 1024).toString('base64') } }),
    nvidia: () => Response.json({ artifacts: [{ base64: drawn(1024, 1024).toString('base64'), finishReason: 'SUCCESS' }] }),
  };
  const model = { get ready() { return s.speech; }, folder: base, view: () => ({ state: s.speech ? 'ready' : 'missing', done: 0, total: 10, error: null }), start: () => {}, cancel: () => {}, remove: async () => void (s.speech = false) };
  const media = new MediaService({
    repo, secrets: new PluginSecrets(path.join(base, 'keys'), plain), now: () => s.now, editor: () => s.editor,
    speech: new Speech(model as never, () => { throw Error('no process in tests'); }, (text) => ({ samples: new Float32Array(text.length * 100).fill(0.2), rate: 24_000, guessed: text.includes('Zyn') ? ['Zyn'] : [] })),
    fetch: async (url, init) => {
      asked.push({ url, type: String((init.headers as Record<string, string>)['content-type'] || ''), body: init.body ? Buffer.from(init.body as never).toString('latin1') : '' });
      const wrong = String((init.headers as Record<string, string>).authorization).includes('wrong');
      if (/models/.test(url) || init.body === '{}') return Response.json({}, { status: wrong ? 403 : url.includes('cloudflare') ? 200 : 422 });
      return url.includes('cloudflare') ? s.cloudflare() : s.nvidia();
    },
  });
  const use = async (name: string, args: object, secret = false) => {
    const r = await media.call({ root, secret }, name, args as never, AbortSignal.timeout(60_000));
    return { ...r, text: r.content.map((c) => ('text' in c ? c.text : '')).join('\n') };
  };
  return Object.assign(s, { media, use, done: async () => (media.close(), repo.close(), await rm(base, { recursive: true, force: true })) });
}

test('a picture is made at a size the service knows, saved exactly as asked for, and shown to the agent', async () => {
  const s = await setup();
  try {
    assert.match((await s.use('make_picture', { prompt: 'a bakery', file: 'assets/hero.jpg' })).text, /No service for pictures is connected.*SVG/s);
    await assert.rejects(s.media.connect('cloudflare', 'token-token', 'short'), /32 letters/);
    await assert.rejects(s.media.connect('cloudflare', 'wrong-token', ACCOUNT), /does not accept/);
    assert.equal((await s.media.view()).services[0].connected, false);
    assert.equal((await s.media.connect('cloudflare', 'token-token', ACCOUNT)).services[0].connected, true);
    const r = await s.use('make_picture', { prompt: 'a bakery at dawn', file: 'assets/hero.jpg', width: 1200, height: 600 });
    assert.ok(!r.isError, r.text);
    const image = await loadImage(await readFile(path.join(s.root, 'assets/hero.jpg')));
    assert.deepEqual([image.width, image.height], [1200, 600]);
    assert.equal(r.content[1].type, 'image');
    const ask = s.asked.at(-1)!;
    assert.match(ask.url, new RegExp(`/accounts/${ACCOUNT}/ai/run/@cf/black-forest-labs/flux-2-klein-4b$`));
    assert.match(ask.type, /^multipart\/form-data; boundary=/);
    const [w, h] = [/name="width"\s+(\d+)/, /name="height"\s+(\d+)/].map((x) => Number(x.exec(ask.body)![1]));
    assert.ok(w * h <= 1024 ** 2 && w * h > 0.9 * 1024 ** 2 && Math.abs(w / h - 2) < 0.05, `${w} x ${h}`);
    assert.deepEqual(await readdir(path.join(s.root, 'assets')), ['hero.jpg'], 'nothing half made is left');
    // A picture of the project to go by is sent small.
    await s.use('make_picture', { prompt: 'image 0 at night', file: 'assets/night.png', look_at: ['assets/hero.jpg'] });
    assert.match(s.asked.at(-1)!.body, /name="input_image_0"/);
    assert.equal(s.repo.setting<{ units: number }>('media.used', { units: 0 }).units.toFixed(1), (unitsFor(1024, 1024) + unitsFor(1024, 1024, 1)).toFixed(1));
  } finally {
    await s.done();
  }
});

test('when the free pictures of the day are used up another service takes over, but never for a private project', async () => {
  const s = await setup();
  try {
    await s.media.connect('cloudflare', 'token-token', ACCOUNT);
    await assert.rejects(s.media.connect('nvidia', 'nvapi-wrong'), /does not accept/);
    await s.media.connect('nvidia', 'nvapi-token');
    // Cloudflare says so itself.
    s.cloudflare = () => Response.json({ success: false, errors: [{ code: 3036, message: 'You have used up your daily free allocation' }] }, { status: 429 });
    const shared = await s.use('make_picture', { prompt: 'a bakery', file: 'a.png' });
    assert.match(shared.text, /made by NVIDIA/);
    assert.equal((await s.media.view()).left, 0);
    const before = s.asked.length;
    const secret = await s.use('make_picture', { prompt: 'a bakery', file: 'b.png' }, true);
    assert.ok(secret.isError && /used up/.test(secret.text) && /private/.test(secret.text) && /SVG/.test(secret.text), secret.text);
    assert.equal(s.asked.length, before, 'nothing was sent anywhere');
    assert.equal(existsSync(path.join(s.root, 'b.png')), false);
    // The next day, counted in UTC, begins again.
    s.now += 15 * 3_600_000;
    s.cloudflare = () => Response.json({ result: { image: drawn(1024, 1024).toString('base64') } });
    assert.match((await s.use('make_picture', { prompt: 'a bakery', file: 'b.png' }, true)).text, /made by Cloudflare/);
  } finally {
    await s.done();
  }
});

test('Milo itself stops before the free pictures end, also when many are asked for at once', async () => {
  const s = await setup();
  try {
    await s.media.connect('cloudflare', 'token-token', ACCOUNT);
    s.repo.saveSetting('media.used', { day: '2026-12-28', units: 9_800 - PICTURE_UNITS * 2 - 1 });
    const all = await Promise.all([1, 2, 3, 4].map((n) => s.use('make_picture', { prompt: 'a bakery', file: `${n}.png` })));
    assert.equal(all.filter((r) => !r.isError).length, 2);
    assert.equal(s.asked.filter((a) => /ai\/run/.test(a.url)).length, 2);
    // One that was not made does not count.
    s.repo.saveSetting('media.used', { day: '2026-12-28', units: 0 });
    s.cloudflare = () => Response.json({ errors: [{ code: 5007, message: 'flagged by safety' }] }, { status: 400 });
    assert.ok((await s.use('make_picture', { prompt: 'x y z', file: 'x.png' })).isError);
    assert.equal(s.repo.setting<{ units: number }>('media.used', { units: 1 }).units, 0);
  } finally {
    await s.done();
  }
});

test('speech is saved with the words that were guessed, and its absence stops nobody', async () => {
  const s = await setup();
  try {
    const r = await s.use('speak', { text: 'Welcome to Zyn.', file: 'voice/hello.wav', voice: 'emma' });
    assert.match(r.text, /voice “emma”.*guessed.*Zyn/s);
    assert.equal((await readFile(path.join(s.root, 'voice/hello.wav'))).toString('latin1', 0, 4), 'RIFF');
    assert.match((await s.use('speak', { text: 'Hello', file: 'voice/hello.mp3' })).text, /only \.wav/, 'without FFmpeg');
    assert.ok((await s.use('speak', { text: 'x'.repeat(5000), file: 'a.wav' })).isError);
    s.speech = false;
    assert.match((await s.use('speak', { text: 'Hello', file: 'a.wav' })).text, /only the user can download it.*Go on without/s);
    assert.deepEqual(Object.keys(s.media.missing()), ['make_picture', 'speak', 'edit_media']);
  } finally {
    await s.done();
  }
});

test('every sound can be heard, ends softly, and is the same each time', () => {
  for (const kind of SOUND_KINDS) {
    const a = makeSound(kind);
    const peak = a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(peak > 0.6 && peak < 0.7, `${kind} ${peak}`);
    assert.ok(Math.abs(a.at(-1)!) < 0.02 && a.every(Number.isFinite), kind);
    assert.deepEqual(a, makeSound(kind));
  }
  assert.ok(Math.abs(makeSound('click', { seconds: 2 }).length / SOUND_RATE - 2) < 0.01);
  const file = wav(new Float32Array([0, 1, -1, 2]), 8000);
  assert.deepEqual([file.length, file.readUInt32LE(24), file.readInt16LE(46), file.readInt16LE(50)], [52, 8000, 32767, 32767]);
});

test('files stay inside the project, and only media files are written', async () => {
  const s = await setup();
  try {
    await mkdir(path.join(s.base, 'other'));
    await writeFile(path.join(s.base, 'other', 'mine.wav'), 'keep');
    let linked = true;
    try {
      symlinkSync(path.join(s.base, 'other'), path.join(s.root, 'link'), 'junction');
    } catch {
      linked = false;
    }
    const bad = ['../other/mine.wav', path.join(s.base, 'other', 'mine.wav'), 'C:\\Windows\\x.wav', '.git/x.wav', 'a.wav:hidden.wav', 'node_modules/x.wav', '', 'run.ps1', ...(linked ? ['link/mine.wav', 'link/new/x.wav'] : [])];
    for (const file of bad) assert.ok((await s.use('make_sound', { kind: 'click', file })).isError, file);
    assert.equal(await readFile(path.join(s.base, 'other', 'mine.wav'), 'utf8'), 'keep');
    assert.deepEqual(await readdir(path.join(s.base, 'other')), ['mine.wav']);
    assert.ok(!(await s.use('make_sound', { kind: 'click', file: 'sounds/deep/click.wav' })).isError);
    assert.ok((await s.use('make_sound', { kind: 'nonsense', file: 'x.wav' })).isError);
    const nowhere = await s.media.call({ root: '', secret: true }, 'make_sound', { kind: 'click', file: 'x.wav' }, AbortSignal.timeout(5000));
    assert.ok(nowhere.isError);
  } finally {
    await s.done();
  }
});

test('numbers, forms and unknown words are said, not left out', () => {
  const known = new Map(Object.entries({ open: 'ˈ O p ᵊ n', bake: 'b ˈ A k', walk: 'w ˈ ɔ k', box: 'b ˈ ɑ k s', stop: 's t ˈ ɑ p', want: 'w ˈ ɑ n t', web: 'w ˈ ɛ b', site: 's ˈ I t', the: 'ð i', a: 'ˈ A', b: 'b ˈ i', p: 'p ˈ i', i: 'ˈ I', and: 'æ n d', in: 'ɪ n', plan: 'p l ˈ æ n', hour: 'ˈ W ə ɹ' }));
  const r = (t: string, british = false) => ready(t, known, british);
  assert.equal(sayNumbers('$5.99').trim(), 'five dollars and ninety nine cents');
  for (const [from, to] of [['9:30 am', 'nine thirty AM'], ['14:05', 'fourteen oh five'], ['1,250', 'one thousand two hundred fifty'], ['in 2026', 'in twenty twenty six'], ['1990s', 'nineteen nineties'], ['3rd', 'third'], ['20th', 'twentieth'], ['45%', 'forty five percent'], ['0.5', 'zero point five'], ['-3', 'minus three'], ['€2 million', 'two million euros'], ['+91 98765 43210', 'plus nine one nine eight seven six five four three two one zero']])
    assert.equal(sayNumbers(from).replace(/\s+/g, ' ').trim(), to, from);
  const forms = r('opens opened boxes stopping walked wanted baking website').extra;
  assert.deepEqual(['opens', 'opened', 'boxes', 'stopping', 'walked', 'wanted', 'baking', 'website'].map((w) => forms.get(w)?.split(' ').slice(-2).join(' ')), ['n z', 'n d', 'ᵻ z', 'ɪ ŋ', 'k t', 'ᵻ d', 'ɪ ŋ', undefined === forms.get('website') ? undefined : 'I t']);
  assert.match(r('the website').extra.get('website')!, /ˌ I t$/, 'one stress in a compound');
  assert.equal(r('The hour (and the box) “opens”').text, 'zzthe hour, and the box, opens');
  assert.equal(r('Plan A, the API. A box').text, 'plan zza, zzthe zza p i. a box');
  assert.deepEqual(r('open Zyntrixa').guessed, ['Zyntrixa']);
  assert.ok(r('open Zyntrixa').extra.get('zyntrixa'));
  assert.equal(r('👍 …').text, '');
});

test('FFmpeg gets no option from an agent and opens plain media only', () => {
  for (const e of [{ action: 'convert', inputs: ['a.wav'], output: 'b.mp3' }, { action: 'join', inputs: ['a.wav', 'b.wav'], output: 'c.wav' }, { action: 'add-sound', inputs: ['a.png', 'b.wav'], output: 'c.mp4' }] as Edit[]) {
    const args = editArgs(e);
    assert.equal(args.filter((a) => a === '-protocol_whitelist').length, e.inputs.length);
    assert.ok(!args.join(' ').match(/\b(concat|hls|lavfi|http),/), 'no playlists');
  }
  assert.throws(() => editArgs({ action: 'join', inputs: ['a.wav'], output: 'c.wav' }), /two files/);
  assert.throws(() => editArgs({ action: 'convert', inputs: ['a.wav'], output: 'c.mp4' }), /add-sound/);
  assert.throws(() => editArgs({ action: 'mix', inputs: ['a.wav', 'b.mp4'], output: 'c.wav' }), /sound files only/);
  assert.deepEqual([sizeFor('nvidia', 1200, 600), sizeFor('cloudflare', 64, 64)], [[1344, 768], [1024, 1024]]);
});

const ffmpeg = findFfmpeg();
test('the real FFmpeg cuts, joins, mixes and converts, and refuses a playlist with another name', { skip: !ffmpeg && 'FFmpeg is not on this computer' }, async () => {
  const s = await setup({ editor: ffmpeg });
  try {
    const good = async (name: string, args: object) => {
      const r = await s.use(name, args);
      assert.ok(!r.isError, `${JSON.stringify(args)}: ${r.text}`);
      return r.text;
    };
    await good('make_sound', { kind: 'rain', file: 'rain.wav' });
    await good('make_sound', { kind: 'success', file: 'ok.mp3' });
    await good('speak', { text: 'Welcome to the bakery, it is open.', file: 'voice.ogg' });
    await good('edit_media', { action: 'cut', inputs: ['rain.wav'], file: 'short.wav', start: 1, seconds: 1.5 });
    assert.match(await good('edit_media', { action: 'info', inputs: ['short.wav'] }), /^1\.5 seconds/);
    await good('edit_media', { action: 'join', inputs: ['short.wav', 'ok.mp3', 'voice.ogg'], file: 'joined.wav' });
    await good('edit_media', { action: 'mix', inputs: ['rain.wav', 'voice.ogg'], file: 'mixed.mp3' });
    assert.match(await good('edit_media', { action: 'info', inputs: ['mixed.mp3'] }), /^4(\.0\d)? seconds/);
    await good('edit_media', { action: 'level', inputs: ['mixed.mp3'], file: 'level.m4a' });
    await writeFile(path.join(s.root, 'p.png'), drawn(301, 201));
    await good('edit_media', { action: 'add-sound', inputs: ['p.png', 'short.wav'], file: 'film.mp4' });
    await good('edit_media', { action: 'convert', inputs: ['film.mp4'], file: 'film.webm', width: 160 });
    assert.match(await good('edit_media', { action: 'info', inputs: ['film.webm'] }), /Video: vp9.*160x/s);
    await writeFile(path.join(s.base, 'secret.wav'), wav(makeSound('click'), SOUND_RATE));
    for (const [name, text] of [['list.wav', "ffconcat version 1.0\nfile '../secret.wav'\n"], ['live.mp4', '#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\n../secret.wav\n#EXT-X-ENDLIST\n']]) {
      await writeFile(path.join(s.root, name), text);
      const r = await s.use('edit_media', { action: name.endsWith('wav') ? 'convert' : 'info', inputs: [name], file: 'stolen.mp3' });
      assert.ok(r.isError && !r.text.includes(s.root), r.text);
    }
    assert.equal(existsSync(path.join(s.root, 'stolen.mp3')), false);
    assert.ok((await s.use('edit_media', { action: 'convert', inputs: ['ok.mp3'], file: 'OK.mp3' })).isError, 'not over itself');
    assert.deepEqual((await readdir(s.root)).filter((f) => f.startsWith('.')), []);
  } finally {
    await s.done();
  }
});

test('it is a plugin like others: there from the start, off in Work until allowed, never in Chat, and not back after its removal', async () => {
  const s = await setup({ speech: false });
  const plugins = new PluginService(s.repo, { secrets: new PluginSecrets(path.join(s.base, 'secrets'), plain), workspace: () => ({ id: '1', name: 'p', path: s.root }), media: s.media });
  try {
    for (const t of MEDIA_TOOLS) assert.equal(ordersIn(JSON.stringify(t)), null, t.name);
    await plugins.addOwn();
    const [p] = (await plugins.list()).plugins;
    assert.deepEqual([p.id, p.health.state, p.discovery?.tools.length, Object.values(p.runtimes).some(Boolean)], [MEDIA, 'ready', 4, false]);
    await assert.rejects(plugins.install({ name: 'Fake', transport: 'milo' }), /not a tool of Milo/);
    const chat = s.repo.createChat('Work').id;
    assert.deepEqual((await plugins.forRuntime(chat, 'codex', 'work', s.root)).included, []);
    await plugins.update(MEDIA, { runtimes: { codex: true, 'claude-code': true, opencode: true }, readOnlyTools: ['make_sound'] });
    assert.deepEqual((await plugins.forRuntime(chat, 'codex', 'chat', s.root)).included, []);
    const given = await plugins.forRuntime(chat, 'codex', 'work', s.root);
    const server = (given.codex as Record<string, { url: string; default_tools_approval_mode: string; enabled_tools: string[] }>)['milo-media'];
    assert.equal(server.default_tools_approval_mode, 'prompt', 'the user is asked');
    assert.deepEqual(given.included.map((p) => p.tools), [null], 'a list would mean: without asking');
    assert.deepEqual(server.enabled_tools, ['make_sound'], 'the others cannot work yet');
    const client = new Client({ name: 'agent', version: '1' });
    await client.connect(new StreamableHTTPClientTransport(new URL(server.url)));
    await client.callTool({ name: 'make_sound', arguments: { kind: 'pop', file: 'pop.wav' } });
    assert.ok(existsSync(path.join(s.root, 'pop.wav')));
    await client.close();
    // Taken away again: the old address answers nothing.
    await plugins.update(MEDIA, { runtimes: { codex: false } });
    await plugins.forRuntime(chat, 'codex', 'work', s.root);
    const late = new Client({ name: 'agent', version: '1' });
    await late.connect(new StreamableHTTPClientTransport(new URL(server.url)));
    assert.deepEqual((await late.listTools()).tools, []);
    await late.close();
    await plugins.remove(MEDIA);
    await plugins.addOwn();
    assert.deepEqual((await plugins.list()).plugins, []);
  } finally {
    await plugins.close();
    await s.done();
  }
});

test('a plan shows what is missing, and what the user sets up meanwhile comes on', async () => {
  const s = await setup({ speech: false });
  const plugins = new PluginService(s.repo, { secrets: new PluginSecrets(path.join(s.base, 'secrets'), plain), workspace: () => null, media: s.media });
  try {
    await plugins.addOwn();
    assert.match(plugins.offers(s.repo.createChat('x').id).find((o) => o.id === MEDIA)!.about, /still has to set up: make_picture, speak, edit_media/);
    const auto = new AutoPlugins(() => plugins, { save: () => {}, log: () => {}, news: () => {}, wake: () => {}, folder: () => s.root, talking: () => true });
    const run = { chatId: s.repo.createChat('y').id, awaiting: 'approval', options: { share: false }, plugins: [], steps: [] } as unknown as AutoRun;
    await auto.plan(run, AbortSignal.timeout(20_000), { steps: [{ title: 'a', plugins: ['media'] }], plugins: [{ name: 'media', why: 'pictures', tools: ['make_picture', 'make_sound'] }] } as never, true);
    const tool = (name: string) => run.plugins![0].tools.find((t) => t.name === name)!;
    assert.ok(tool('make_picture').blocked && !tool('make_picture').on && tool('make_sound').on);
    await s.media.connect('cloudflare', 'token-token', ACCOUNT);
    await auto.refresh(run, MEDIA);
    assert.ok(!tool('make_picture').blocked && tool('make_picture').on && tool('speak').blocked);
    await s.media.forget('cloudflare');
    await auto.refresh(run, MEDIA);
    assert.ok(tool('make_picture').blocked && !tool('make_picture').on);
  } finally {
    await plugins.close();
    await s.done();
  }
});
