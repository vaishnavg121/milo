// Milo media: pictures with a daily allowance and what comes after it, speech, sounds, and files that stay inside the
// project. The services and the speech model are stand-ins; FFmpeg is the real one where this computer has it.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, symlinkSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { AutoPlugins } from '../../src/main/autoPlugins';
import { Repository } from '../../src/main/database';
import { editArgs, type Edit } from '../../src/main/media/edit';
import { findFfmpeg } from '../../src/main/media/ffmpeg';
import { sizeFor, unitsFor } from '../../src/main/media/pictures';
import { MediaService, MEDIA_TOOLS } from '../../src/main/media/service';
import { SOUND_KINDS, SOUND_RATE, makeSound, wav } from '../../src/main/media/sounds';
import { largestCard, tooSmall, type Card } from '../../src/main/media/card';
import { DEPTH_MODEL, DRAWING, EFFECTS_MODEL, MUSIC_MODEL, VIDEO_MODEL } from '../../src/main/media/models';
import { Moods, actArgs, fastCard } from '../../src/main/media/moods';
import { EFFECTS, Music } from '../../src/main/media/music';
import { Painter, frames, localSize, videoArgs } from '../../src/main/media/painter';
import { finish, latents, reader, schedule, strike } from '../../src/main/media/score';
import { saysFree } from '../../src/main/media/agnes';
import { fromWav, spokenUnits } from '../../src/main/media/aura';
import { Speech, Tongues } from '../../src/main/media/speech';
import { ready, sayNumbers } from '../../src/main/media/words';
import type { MusicAnswer, MusicJob } from '../../src/main/media/musicProcess';
import { PluginSecrets } from '../../src/main/pluginSecrets';
import { PluginService } from '../../src/main/pluginService';
import { VoiceModel } from '../../src/main/voice/model';
import { tinyMusic } from '../support/tinyMusic';
import type { AutoRun } from '../../src/shared/auto';
import { ordersIn } from '../../src/shared/miloPlugins';
import { LANGUAGES, MEDIA, PICTURE_UNITS } from '../../src/shared/media';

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

const GB = 1024 ** 3;
const CARD: Card = { name: 'NVIDIA GeForce RTX 4060 Laptop GPU', memory: 8188 * 1024 ** 2 };
const PAINTER = path.resolve('tests/fixtures/fake-painter.mjs');
/** A model without files: `state` says whether it is there, and its download ends when the test says so. */
function pretend(folder: string, state: string) {
  const m = {
    state, error: null as string | null, folder, total: 700_000_000,
    get ready() { return m.state === 'ready'; },
    view: () => ({ state: m.state, done: m.state === 'ready' ? m.total : 0, total: m.total, error: m.error }),
    start: () => void (m.state = 'downloading'), cancel: () => void (m.state === 'downloading' && (m.state = 'missing')), remove: async () => void (m.state = 'missing'),
  };
  return m;
}

async function setup({ editor = null as string | null, speech = true, models = 'missing', card = CARD as Card | null, waitMs = 20_000 } = {}) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'milo-media-'));
  const root = path.join(base, 'project');
  await mkdir(root);
  const repo = new Repository(path.join(base, 'milo.sqlite3'));
  const asked: Asked[] = [];
  const s = {
    base, root, repo, asked, free: 100e9, changes: 0, voice: pretend(base, speech ? 'ready' : 'missing'), tongues: pretend(base, models), moods: pretend(base, models), effects: pretend(base, models), music: pretend(base, models), drawing: pretend(base, models), video: pretend(base, models), now: Date.parse('2026-12-28T10:00:00Z'), editor,
    /** What the services say next. */
    cloudflare: () => Response.json({ success: true, result: { image: drawn(1024, 1024).toString('base64') } }),
    agnes: (_url: string, _body: string): Response => Response.json({}, { status: 500 }),
    aura: () => new Response(new Uint8Array(wav(new Float32Array(24_000).fill(0.25), 24_000))),
    nvidia: () => Response.json({ artifacts: [{ base64: drawn(1024, 1024).toString('base64'), finishReason: 'SUCCESS' }] }),
  };
  const said: string[] = [];
  const media = new MediaService({
    repo, secrets: new PluginSecrets(path.join(base, 'keys'), plain), now: () => s.now, editor: () => s.editor,
    speech: new Speech(s.voice as never, () => { throw Error('no process in tests'); }, (text) => ({ samples: new Float32Array(text.length * 100).fill(0.2), rate: 24_000, guessed: text.includes('Zyn') ? ['Zyn'] : [] })),
    moods: new Moods(s.moods as never, (text, mood) => (said.push(`${mood}: ${text}`), { samples: new Float32Array(text.length * 100).fill(0.2), rate: 24_000 })),
    music: new Music(s.music as never, () => { throw Error('no process in tests'); }, (seconds) => ({ samples: new Float32Array(seconds * 8000 * 2).fill(0.2), rate: 8000 })),
    voices: new Tongues(s.tongues as never, () => { throw Error('no process in tests'); }, (text, language) => (said.push(`${language}: ${text}`), { samples: new Float32Array(/\p{L}/u.test(text) ? 4410 : 0).fill(0.2), rate: 44_100 })),
    effects: new Music(s.effects as never, () => { throw Error('no process in tests'); }, (seconds) => ({ samples: new Float32Array(seconds * 8000 * 2).fill(0.2), rate: 8000 }), EFFECTS),
    depth: { model: pretend(base, models) as never, close: () => {}, remove: async () => {} },
    painter: new Painter(s.drawing as never, s.video as never, s.drawing as never, [process.execPath, PAINTER]),
    card: async () => card, free: async () => s.free, changed: () => void s.changes++, waitMs, pollMs: 5,
    fetch: async (url, init) => {
      asked.push({ url, type: String(((init.headers || {}) as Record<string, string>)['content-type'] || ''), body: init.body ? Buffer.from(init.body as never).toString('latin1') : '' });
      const wrong = String(((init.headers || {}) as Record<string, string>).authorization).includes('wrong');
      if (url.includes('agnes')) return s.agnes(url, String(init.body || ''));
      if (/models/.test(url) || init.body === '{}') return Response.json({}, { status: wrong ? 403 : url.includes('cloudflare') ? 200 : 422 });
      if (url.includes('aura')) return s.aura();
      return url.includes('cloudflare') ? s.cloudflare() : s.nvidia();
    },
  });
  const use = async (name: string, args: object, secret = false, asks = false) => {
    const r = await media.call({ root, secret, asks }, name, args as never, AbortSignal.timeout(60_000));
    return { ...r, text: r.content.map((c) => ('text' in c ? c.text : '')).join('\n') };
  };
  return Object.assign(s, { media, use, said, done: async () => (media.close(), repo.close(), await rm(base, { recursive: true, force: true })) });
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
    s.voice.state = 'missing';
    assert.match((await s.use('speak', { text: 'Hello', file: 'a.wav' })).text, /only the user can download it.*Go on without/s);
    assert.deepEqual(Object.keys(s.media.missing()), ['make_picture', 'speak', 'speak_language', 'edit_media', 'look_at_material', 'make_film', 'make_video', 'read_reel', 'make_music', 'make_effect']);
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
    assert.deepEqual([p.id, p.health.state, p.discovery?.tools.length, Object.values(p.runtimes).some(Boolean)], [MEDIA, 'ready', 12, false]);
    await assert.rejects(plugins.install({ name: 'Fake', transport: 'milo' }), /not a tool of Milo/);
    const chat = s.repo.createChat('Work').id;
    assert.deepEqual((await plugins.forRuntime(chat, 'codex', 'work', s.root)).included, []);
    await plugins.update(MEDIA, { runtimes: { codex: true, 'claude-code': true, opencode: true }, readOnlyTools: ['make_sound'] });
    assert.deepEqual((await plugins.forRuntime(chat, 'codex', 'chat', s.root)).included, []);
    const given = await plugins.forRuntime(chat, 'codex', 'work', s.root);
    const server = (given.codex as Record<string, { url: string; default_tools_approval_mode: string; enabled_tools: string[]; tools: object }>)['milo-media'];
    assert.equal(server.default_tools_approval_mode, 'prompt', 'the user is asked');
    assert.deepEqual(given.included.map((p) => p.tools), [null], 'a list would mean: without asking');
    assert.deepEqual(server.tools, { wait_for_media: { approval_mode: 'approve' } }, 'waiting is not asked about; without FFmpeg nothing can look');
    assert.deepEqual(server.enabled_tools, MEDIA_TOOLS.map((t) => t.name).filter((n) => !['edit_media', 'look_at_material', 'make_film', 'read_reel'].includes(n)), 'what can be downloaded is offered: the user is asked');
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
    assert.match(plugins.offers(s.repo.createChat('x').id).find((o) => o.id === MEDIA)!.about, /asks the user to download or connect what these need: make_picture, speak, speak_language, edit_media, look_at_material, make_film, make_video, read_reel, make_music, make_effect/);
    const auto = new AutoPlugins(() => plugins, { save: () => {}, log: () => {}, news: () => {}, wake: () => {}, folder: () => s.root, talking: () => true, read: async () => null });
    const run = { chatId: s.repo.createChat('y').id, awaiting: 'approval', options: { share: false }, plugins: [], steps: [] } as unknown as AutoRun;
    await auto.plan(run, AbortSignal.timeout(20_000), { steps: [{ title: 'a', plugins: ['media'] }], plugins: [{ name: 'media', why: 'pictures', tools: ['make_picture', 'make_sound'] }] } as never, true);
    const tool = (name: string) => run.plugins![0].tools.find((t) => t.name === name)!;
    assert.ok(tool('make_picture').blocked && tool('make_picture').wanted && !tool('make_picture').on && tool('make_sound').on && tool('wait_for_media').on && !tool('make_music').on);
    await s.media.connect('cloudflare', 'token-token', ACCOUNT);
    await auto.refresh(run, MEDIA);
    assert.ok(!tool('make_picture').blocked && tool('make_picture').on && !tool('make_picture').wanted && !tool('speak').blocked && tool('make_music').blocked && !tool('make_music').on);
    await s.media.forget('cloudflare');
    await auto.refresh(run, MEDIA);
    assert.ok(tool('make_picture').blocked && !tool('make_picture').on);
  } finally {
    await plugins.close();
    await s.done();
  }
});

test('the graphics card is read from Windows, and what is too small is said plainly', () => {
  const key = 'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\';
  const names = `\r\n${key}0000\r\n    DriverDesc    REG_SZ    Intel(R) UHD Graphics\r\n\r\n${key}0001\r\n    DriverDesc    REG_SZ    NVIDIA GeForce RTX 4060 Laptop GPU\r\n\r\nEnd of search: 2 match(es) found.\r\n`;
  const sizes = `\r\n${key}0001\r\n    HardwareInformation.qwMemorySize    REG_QWORD    0x1ffc00000\r\n\r\nEnd of search: 1 match(es) found.\r\n`;
  assert.deepEqual(largestCard(names, sizes), CARD);
  assert.equal(largestCard(names, ''), null);
  const memory = 15.7 * GB;
  assert.deepEqual([tooSmall('video', CARD, memory), tooSmall('drawing', CARD, memory), tooSmall('music', null, memory), tooSmall('speech', null, memory)], ['', '', '', '']);
  assert.match(tooSmall('video', { name: 'RTX 3050', memory: 4 * GB }, memory), /^Your graphics card is too small for this\. RTX 3050 has 4 GB, and this needs 8 GB\.$/);
  assert.match(tooSmall('drawing', null, memory), /found none/);
  assert.match(tooSmall('video', CARD, 8 * GB), /16 GB of memory in the computer\. Yours has 8 GB/);
  for (const m of [DEPTH_MODEL, DRAWING, VIDEO_MODEL, MUSIC_MODEL, EFFECTS_MODEL]) for (const f of m.files) assert.match(`${f.url} ${f.sha256}`, /^https:\/\/(huggingface\.co\/[^/]+\/[^/]+\/resolve\/[0-9a-f]{40}|github\.com\/leejet\/stable-diffusion\.cpp\/releases\/download\/master-1352-400a530)\/\S+ [0-9a-f]{64}$/);
});

test('without a service, or when it has none left, the model on this computer makes the picture, also for a private project', async () => {
  const s = await setup({ models: 'ready' });
  try {
    assert.equal(s.media.missing().make_picture, undefined);
    const r = await s.use('make_picture', { prompt: 'a bakery <lora:C:/evil:1> at dawn', file: 'a.png', width: 1200, height: 600 }, true);
    assert.match(r.text, /made by the model on this computer/);
    const image = await loadImage(await readFile(path.join(s.root, 'a.png')));
    assert.deepEqual([image.width, image.height], [1200, 600]);
    const asked = JSON.parse(await readFile(path.join(s.base, 'asked.json'), 'utf8')) as string[];
    assert.equal(asked[asked.indexOf('-p') + 1], 'a bakery at dawn');
    assert.ok(asked.includes('--params-backend') && asked.includes('--disable-image-metadata'));
    assert.equal(s.asked.length, 0, 'nothing was sent anywhere');
    const [w, h] = localSize(1200, 600);
    assert.ok(w % 16 === 0 && h % 16 === 0 && w * h <= 1024 ** 2 && Math.abs(w / h - 2) < 0.05);
    const full = await s.use('make_picture', { prompt: 'no memory', file: 'b.png' });
    assert.ok(full.isError && /not enough free memory.*SVG/s.test(full.text), full.text);
    assert.match((await s.use('make_picture', { prompt: 'image 0 at night', file: 'c.png', look_at: ['a.png'] })).text, /cannot look at other pictures/);
  } finally {
    await s.done();
  }
});

test('music and videos are saved, and slow ones go on between the calls of an agent', async () => {
  const s = await setup({ models: 'ready', waitMs: 150 });
  try {
    let music = await s.use('make_music', { prompt: 'calm piano', file: 'theme.wav', seconds: 5 });
    // On a busy computer even this one takes longer than a call.
    for (let i = 0; i < 200 && /^Still being made/.test(music.text); i++) music = await s.use('wait_for_media', {});
    assert.match(music.text, /5 seconds of music.*Powered by Stability AI/);
    const wave = await readFile(path.join(s.root, 'theme.wav'));
    assert.deepEqual([wave.readUInt16LE(22), wave.readUInt32LE(24), wave.length], [2, 8000, 44 + 5 * 8000 * 4]);
    assert.match((await s.use('make_video', { prompt: 'the sea', file: 'sea.mp4' })).text, /only \.webm/, 'without FFmpeg');
    assert.match((await s.use('wait_for_media', {})).text, /Nothing is being made/);

    const first = await s.use('make_video', { prompt: 'slow waves', file: 'sea.webm', seconds: 2, shape: 'tall' });
    assert.match(first.text, /Still being made: “sea\.webm”.*wait_for_media/);
    assert.match((await s.use('make_video', { prompt: 'slow waves again', file: 'SEA.webm' })).text, /Still being made|Saved/, 'the same file is not made twice');
    let last = first.text;
    for (let i = 0; i < 200 && !/^Saved/.test(last); i++) last = (await s.use('wait_for_media', {})).text;
    assert.match(last, /^Saved sea\.webm \(2 seconds, 480 x 832, without sound\)/);
    const asked = JSON.parse(await readFile(path.join(s.base, 'asked.json'), 'utf8')) as string[];
    assert.deepEqual(['--video-frames', '-W', '-H'].map((k) => asked[asked.indexOf(k) + 1]), ['49', '480', '832']);
    assert.deepEqual([frames(1), frames(5), videoArgs('f', 'x', [832, 480], 3, 'o.avi', 1, 'p.png').slice(-4)], [25, 121, ['--init-img', 'p.png', '-o', 'o.avi']]);
  } finally {
    await s.done();
  }
});

test('sound effects and other languages come from their own models, and each says what to do without it', async () => {
  const s = await setup({ speech: false });
  try {
    assert.match((await s.use('make_effect', { prompt: 'a door creaks', file: 'door.wav' })).text, /only the user can download it.*comes close.*whoosh.*say so in your report/s);
    assert.match((await s.use('speak_language', { text: 'नमस्ते', language: 'hi', file: 'hi.wav' })).text, /only the user can download it.*Go on without/s);
    Object.assign(s.effects, { state: 'ready' });
    Object.assign(s.tongues, { state: 'ready' });
    assert.match((await s.use('make_effect', { prompt: 'a door creaks', file: 'door.wav', seconds: 1.5 })).text, /^Saved door\.wav \(1\.5 seconds\).*cannot hear it.*Powered by Stability AI/s);
    assert.equal((await readFile(path.join(s.root, 'door.wav'))).length, 44 + 1.5 * 8000 * 4);
    const hindi = await s.use('speak_language', { text: 'आपका ऑर्डर मंगलवार को पहुँचेगा।', language: 'hi', file: 'hi.wav', voice: 'george' });
    assert.match(hindi.text, /^Saved hi\.wav \(0\.1 seconds, Hindi, a man\)/);
    assert.match((await s.use('speak_language', { text: 'నమస్కారం', language: 'te', file: 'te.wav' })).text, /Choose one of these languages: hi \(Hindi\).*on the screen instead/s);
    assert.match((await s.use('speak_language', { text: '...', language: 'de', file: 'no.wav' })).text, /found nothing to say/);
    assert.ok(!existsSync(path.join(s.root, 'no.wav')));
    // English too, when its own model is not here: amounts are written out for it.
    assert.equal(s.media.missing().speak, undefined);
    assert.equal(s.media.gets().speak, undefined);
    assert.match((await s.use('speak', { text: 'It costs $42.50.', file: 'en.wav' })).text, /English, a woman/);
    assert.match(s.said.at(-1)!, /^en: It costs forty two dollars and fifty cents\s*\.$/);
    // Sounds between the words, a deeper voice and a louder one.
    assert.match((await s.use('speak', { text: 'Oh no! <sigh> It costs $5. <angry>Again</angry>', file: 'sigh.wav', pitch: -4, volume: 6 })).text, /English, a woman.*Left out: <angry>.*knows only <laugh>, <sigh>, <breath>/);
    assert.match(s.said.at(-1)!, /^en: Oh no! <sigh> It costs five dollars\. Again\s*\.?$/);
    assert.equal(s.asked.length, 0, 'nothing was sent anywhere');
    assert.equal(new Uint8Array(await s.media.listen('fenrir', 'ja')).length, 44 + 4410 * 2);
    assert.match(s.said.at(-1)!, /^ja: こんにちは/);
    const names = LANGUAGES.map((l) => l.name);
    assert.deepEqual([names.length, names[0], names.slice(1)], [31, 'Hindi', names.slice(1).toSorted()]);
  } finally {
    await s.done();
  }
});

test('two models that share files do not download them twice, and each stays whole when the other goes', async () => {
  const base = await mkdtemp(path.join(os.tmpdir(), 'milo-near-'));
  try {
    const sum = (d: string) => createHash('sha256').update(d).digest('hex');
    const file = (name: string, data: string) => ({ name, bytes: data.length, sha256: sum(data), url: `https://x.test/${data}` });
    const asked: string[] = [];
    const get = async (url: string) => (asked.push(url), new Response(url.split('/').pop()));
    const ended: (() => void)[] = [];
    const make = (folder: string, files: ReturnType<typeof file>[]) => new VoiceModel(path.join(base, folder), get, { base: '', files }, () => ended.shift()?.());
    const load = (m: VoiceModel) => new Promise<void>((r) => (ended.push(r), m.start()));
    // The same name with another content is another file.
    const music = make('music', [file('words', 'shared-words'), file('heart', 'music-heart')]);
    const effects = make('effects', [file('words', 'shared-words'), file('heart', 'effect-hearts')]);
    music.near = [effects];
    effects.near = [music];
    assert.equal(effects.view().total, 25);
    await load(music);
    assert.deepEqual(effects.view(), { state: 'missing', done: 0, total: 13, error: null });
    await load(effects);
    assert.deepEqual([effects.ready, effects.view().error, asked.length], [true, null, 3]);
    await music.remove();
    assert.deepEqual([effects.ready, effects.view().done, await readFile(path.join(base, 'effects', 'words'), 'utf8'), music.view().total], [true, 25, 'shared-words', 11]);
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});

test('what an agent started ends with its connection, and what the user started goes on', async () => {
  const s = await setup({ models: 'ready', waitMs: 100 });
  try {
    const join = async (stays: boolean) => {
      const client = new Client({ name: 'agent', version: '1' });
      await client.connect(await s.media.connection({ root: s.root, secret: true, asks: stays }, stays));
      return client;
    };
    const agent = await join(false);
    await agent.callTool({ name: 'make_video', arguments: { prompt: 'slow waves', file: 'agent.webm' } });
    await agent.close();
    const user = await join(true);
    await user.callTool({ name: 'make_video', arguments: { prompt: 'slow hills', file: 'user.webm' } });
    await user.close();
    for (let i = 0; i < 100 && !existsSync(path.join(s.root, 'user.webm')); i++) await new Promise((r) => setTimeout(r, 100));
    assert.deepEqual((await readdir(s.root)).filter((f) => f.endsWith('.webm')), ['user.webm']);
  } finally {
    await s.done();
  }
});

test('a model that is missing: the user is asked where they can be, the work waits for the download, and a no is respected', async () => {
  const s = await setup({ speech: false, waitMs: 150 });
  /** An agent that hears "still being made" asks again; on a busy computer that can happen in between. */
  const end = async (call: Promise<{ text: string }>, asks = true) => {
    let { text } = await call;
    for (let i = 0; i < 200 && /Still being made/.test(text); i++) ({ text } = await s.use('wait_for_media', {}, asks, asks));
    return text;
  };
  try {
    // In a project of Milo mode nobody is asked by a tool: the plan does that.
    assert.match((await s.use('make_music', { prompt: 'calm piano', file: 'a.wav' })).text, /only the user can download it.*Go on without/s);
    const asking = await s.use('make_music', { prompt: 'calm piano', file: 'a.wav', seconds: 5 }, true, true);
    assert.match(asking.text, /Milo asks the user whether it may download the model for music/);
    assert.deepEqual((await s.media.view()).asks, ['music']);
    await s.media.answer('music', true);
    assert.match((await s.use('wait_for_media', {}, true, true)).text, /is being downloaded: 0%/);
    assert.equal(s.media.missing().make_music, undefined, 'it is on its way');
    s.music.state = 'ready';
    await new Promise((r) => setTimeout(r, 400));
    assert.match((await s.use('wait_for_media', {}, true, true)).text, /^Saved a\.wav/);
    // No.
    const spoken = s.use('speak', { text: 'Hello', file: 'b.wav' }, true, true);
    await new Promise((r) => setTimeout(r, 30));
    await s.media.answer('speech', false);
    assert.match(await end(spoken), /Nothing was spoken.*did not download it now.*Go on without/s);
    assert.equal(s.voice.state, 'missing');
    // One question for two agents: when one of them stops, the other still gets its answer.
    const gone = new AbortController();
    const one = s.media.call({ root: s.root, secret: true, asks: true }, 'speak', { text: 'Hello', file: 'one.wav' } as never, gone.signal);
    const two = s.use('speak', { text: 'Hello', file: 'two.wav' }, true, true);
    await new Promise((r) => setTimeout(r, 30));
    gone.abort();
    await one;
    assert.deepEqual((await s.media.view()).asks, ['speech']);
    await s.media.answer('speech', false);
    assert.match(await end(two), /did not download it now/);
    assert.deepEqual((await s.media.view()).asks, []);
    // A download that fails is said, too.
    await s.media.download('speech', 'start');
    const waits = s.use('speak', { text: 'Hello', file: 'b.wav' });
    await new Promise((r) => setTimeout(r, 50));
    Object.assign(s.voice, { state: 'missing', error: 'Check your internet connection.' });
    assert.match(await end(waits, false), /ended early\. Check your internet connection/);
  } finally {
    await s.done();
  }
});

test('nothing is downloaded that does not fit on the disk or cannot run on this card', async () => {
  const s = await setup({ card: { name: 'GTX 1650', memory: 4 * GB } });
  try {
    await s.media.view();
    await assert.rejects(s.media.download('video', 'start'), /too small.*GTX 1650 has 4 GB/);
    assert.match(s.media.missing().make_video, /too small/);
    assert.deepEqual(Object.keys(s.media.gets()).sort(), ['make_effect', 'make_music', 'make_picture', 'speak_language']);
    s.free = 1e9;
    await assert.rejects(s.media.download('music', 'start'), /not enough free space.*needs 0\.7 GB.*Make 0\.4 GB free/);
    assert.equal(s.music.state, 'missing');
    s.free = 2e9;
    assert.equal((await s.media.download('music', 'start')).parts.music.state, 'downloading');
    assert.ok(s.changes > 0);
  } finally {
    await s.done();
  }
});

test('a project asks for the download in its plan, its step waits for it, and a later wish is asked for again', async () => {
  const s = await setup({ speech: false });
  const plugins = new PluginService(s.repo, { secrets: new PluginSecrets(path.join(s.base, 'secrets'), plain), workspace: () => null, media: s.media });
  try {
    await plugins.addOwn();
    const woken: string[] = [];
    let talking = true;
    const auto = new AutoPlugins(() => plugins, { save: () => {}, log: () => {}, news: () => {}, wake: (_r, note) => void woken.push(note), folder: () => s.root, talking: () => talking, read: async () => null });
    const step = { id: 's', title: 'a', plugins: ['media'] } as never;
    const run = { chatId: s.repo.createChat('y').id, awaiting: 'approval', options: { share: false }, plugins: [], steps: [step] } as unknown as AutoRun;
    const wants = (tools: string[]) => auto.plan(run, AbortSignal.timeout(20_000), { steps: [{ title: 'a', plugins: ['media'] }], plugins: [{ name: 'media', why: 'music', tools }] } as never, true);
    const tool = (name: string) => run.plugins![0].tools.find((t) => t.name === name)!;
    await wants(['make_music']);
    assert.deepEqual([tool('make_music').wanted, tool('make_music').get, tool('make_music').on, tool('make_sound').on], [true, { bytes: 700_000_000 }, false, false]);
    await auto.set(run, MEDIA, { get: { tool: 'make_music', yes: true } });
    assert.equal(s.music.state, 'downloading');
    assert.ok(tool('make_music').on && tool('make_music').get?.loading && !tool('make_music').wanted && tool('wait_for_media').on);
    auto.approve(run);
    Object.assign(run, { awaiting: null });
    talking = false;
    assert.ok(run.plugins![0].on && auto.waits(run, step) && auto.loads(run, step));
    s.music.state = 'ready';
    await auto.refresh(run, MEDIA);
    assert.equal(auto.waits(run, step), false);
    assert.match(woken.at(-1)!, /download for this project is over/);
    assert.match(await auto.ready(run, step, AbortSignal.timeout(5000)), /make_music, wait_for_media\./);
    assert.deepEqual(auto.grant(run, step, () => {})!.plugins[0].tools.map((t) => t.name), ['make_music', 'wait_for_media']);
    // A change of the finished project wants a voice as well: that was not approved, so the user is asked.
    await wants(['make_music', 'speak']);
    assert.ok(tool('speak').wanted && !tool('speak').on && tool('make_music').on);
    await auto.set(run, MEDIA, { get: { tool: 'speak', yes: false } });
    assert.ok(!tool('speak').wanted && !tool('speak').on && s.voice.state === 'missing');
    // Taken away after the end: a finished project asks for nothing.
    s.music.state = 'missing';
    Object.assign(run, { status: 'finished' });
    await auto.refresh(run, MEDIA);
    assert.ok(!tool('make_music').wanted);
    Object.assign(run, { status: 'working' });
    // The model was taken away: the project goes on without it, and asks.
    s.music.state = 'missing';
    assert.equal(await auto.ready(run, step, AbortSignal.timeout(5000)).then(() => tool('make_music').wanted), true);
    assert.equal(auto.grant(run, step, () => {})!.plugins[0].tools.some((t) => t.name === 'make_music'), false);
  } finally {
    await plugins.close();
    await s.done();
  }
});

test('the numbers behind the music: words, steps, length and the soft end', () => {
  const vocab = Object.fromEntries(['<pad>', '<eos>', '<bos>', '<unk>', 'c', 'a', 'l', 'm', '▁', 'ca', 'lm', 'calm', '▁calm', '<0xC3>', '<0xA9>'].map((t, i) => [t, i]));
  const read = reader({ model: { vocab, merges: [['c', 'a'], ['l', 'm'], ['ca', 'lm'], ['▁', 'calm']] } });
  assert.deepEqual([read('calm calm'), read('é')], [[11, 12], [13, 14]]);
  assert.deepEqual([latents(30), latents(10) % 2], [Math.ceil((36 * 44100) / 8192) * 2, 0]);
  const steps = schedule(8);
  assert.deepEqual([steps.length, steps[0], steps[8]], [9, 1, 0]);
  assert.ok([...steps].every((v, i) => !i || v < steps[i - 1]));
  const loud = finish(new Float32Array(2 * 44_100 * 3).fill(2), 2);
  assert.equal(loud.length, 2 * 44_100 * 2);
  assert.ok(Math.abs(loud[0] - 0.95) < 0.001 && loud.at(-1)! < 0.01);
  assert.throws(() => finish(new Float32Array(1000), 1), /silence/);
});

test('a sound effect begins where it is heard, and ends softly', () => {
  const sound = new Float32Array(2 * 1000 * 3);
  sound.fill(0.5, 1000, 5000);
  const cut = strike(sound, 1000, 1);
  assert.deepEqual([cut.length, cut[0], cut[20], cut[1800], cut.at(-1)! > 0 && cut.at(-1)! < 0.01], [2000, 0, 0.5, 0.5, true]);
  assert.equal(strike(sound, 1000, 3).length, (3000 - 490) * 2, 'not longer than what there is');
});

test('the music process runs its models one after another', async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'milo-tiny-music-'));
  let hear = (_e: { data: MusicJob }) => {};
  const answered = new Promise<MusicAnswer>((resolve) => Object.assign(process, { parentPort: { on: (_n: string, f: typeof hear) => (hear = f), postMessage: resolve } }));
  try {
    for (const [name, data] of Object.entries(tinyMusic())) await writeFile(path.join(folder, name), data);
    await import('../../src/main/media/musicProcess');
    hear({ data: { folder, threads: 2, prompt: 'calm', seconds: 5 } });
    const a = await answered;
    assert.ok('samples' in a, JSON.stringify(a));
    assert.deepEqual([a.rate, a.samples.length], [44_100, 5 * 44_100 * 2]);
  } finally {
    delete (process as { parentPort?: unknown }).parentPort;
    await rm(folder, { recursive: true, force: true });
  }
});

test('Cloudflare speaks while the model is not on this computer, out of the same free day', async () => {
  const s = await setup({ speech: false });
  try {
    await s.media.connect('cloudflare', 'token-token', ACCOUNT);
    assert.ok(!('speak' in s.media.missing()) && !('speak' in s.media.gets()));
    const r = await s.use('speak', { text: 'Welcome to the bakery.', file: 'voice/hello.wav', voice: 'emma', speed: 1.2 }, true);
    assert.ok(!r.isError, r.text);
    assert.match(r.text, /1\.0 seconds.*spoken by Cloudflare.*only its normal speed/s);
    const ask = s.asked.at(-1)!;
    assert.match(ask.url, new RegExp(`/accounts/${ACCOUNT}/ai/run/@cf/deepgram/aura-1$`));
    assert.deepEqual(JSON.parse(ask.body), { text: 'Welcome to the bakery.', speaker: 'athena', encoding: 'linear16', container: 'wav', sample_rate: 24_000 });
    const file = await readFile(path.join(s.root, 'voice/hello.wav'));
    assert.deepEqual([file.toString('latin1', 0, 4), file.length], ['RIFF', 44 + 48_000]);
    const units = () => s.repo.setting<{ units: number }>('media.used', { units: 0 }).units;
    assert.equal(units().toFixed(1), spokenUnits('Welcome to the bakery.').toFixed(1));

    const before = units();
    s.aura = () => new Response('not a sound');
    assert.match((await s.use('speak', { text: 'Hello', file: 'a.wav' })).text, /not a WAV file.*Go on without/s);
    assert.equal(units(), before, 'what did not work costs nothing');
    s.aura = () => Response.json({ errors: [{ code: 3036 }] }, { status: 429 });
    assert.match((await s.use('speak', { text: 'Hello', file: 'a.wav' })).text, /used up for today/);
    const asked = s.asked.length;
    await s.use('speak', { text: 'Hello', file: 'a.wav' });
    assert.equal(s.asked.length, asked, 'nothing more is asked for on that day');
    // The model on this computer goes first as soon as it is there.
    s.voice.state = 'ready';
    assert.doesNotMatch((await s.use('speak', { text: 'Hello', file: 'a.wav' })).text, /Cloudflare/);
  } finally {
    await s.done();
  }
});

test('a WAV file that was sent while it was made is read to its end', () => {
  const file = wav(new Float32Array(100).fill(0.5), 24_000);
  file.writeUInt32LE(0xffffffff, 40);
  const { samples, rate } = fromWav(file);
  assert.deepEqual([samples.length, rate, Math.round(samples[99] * 10)], [100, 24_000, 5]);
  assert.throws(() => fromWav(Buffer.from('ID3 and then an MP3 file of some length, which Milo cannot read here')), /not a WAV/);
});

const FREE_PAGE = '> List price `$0.025 / second`; Angel User Trial Price `$0 / second`\n| Output resolution | List price | Angel User Trial Price |\n| 720P | `$0.025 / second` | **`$0 / second`** |';
test('a price page counts as free only when it says so', () => {
  assert.equal(saysFree(FREE_PAGE), true);
  assert.equal(saysFree(FREE_PAGE.replace('Price `$0 / second`', 'Price `$0.01 / second`')), false);
  assert.equal(saysFree('The page has moved.'), false);
});

test('Agnes makes a video for a shared project while it costs nothing, and never for a private one', async () => {
  const s = await setup();
  const film = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(2000, 1)]);
  let page = FREE_PAGE;
  let ends: object = { status: 'completed', url: 'https://files.agnes.example/out.mp4' };
  let polls = 0;
  const sent: any[] = [];
  s.agnes = (url, body) => {
    if (url.includes('wiki')) return new Response(page);
    if (url.endsWith('/v1/models')) return Response.json({});
    if (url.endsWith('/v1/videos')) return sent.push(JSON.parse(body)), polls = 0, Response.json({ video_id: 'video 1' });
    if (url.includes('/agnesapi')) return ++polls === 1 ? Response.json({}, { status: 503 }) : Response.json(polls === 2 ? { status: 'in_progress' } : ends);
    return new Response(new Uint8Array(film));
  };
  try {
    assert.equal((await s.media.connectVideo('agnes-key-123')).films, true);
    assert.ok(!('make_video' in s.media.missing()));
    assert.match((await s.use('make_video', { prompt: 'waves at dawn', file: 'a.mp4' }, true)).text, /No video was made/, 'a private project');
    assert.equal(sent.length, 0);
    assert.match((await s.use('make_video', { prompt: 'waves at dawn', file: 'a.webm' })).text, /ends in \.mp4/);
    const r = await s.use('make_video', { prompt: 'waves at dawn', file: 'a.mp4', seconds: 2, shape: 'tall' });
    assert.ok(!r.isError, r.text);
    assert.match(r.text, /made by Agnes/);
    assert.deepEqual(sent, [{ model: 'agnes-video-2.5-flash', prompt: 'waves at dawn', seconds: '4', mode: 'text', size: '720P', aspect_ratio: '9:16' }]);
    assert.deepEqual(await readFile(path.join(s.root, 'a.mp4')), film);
    assert.ok(s.asked.some((a) => a.url.endsWith('video_id=video%201&model_name=agnes-video-2.5-flash')));
    ends = { status: 'failed', error: { message: 'not allowed' } };
    assert.match((await s.use('make_video', { prompt: 'waves at dawn', file: 'b.mp4' })).text, /Agnes made no video: not allowed.*Go on without/s);
    assert.equal((await s.media.connectVideo(null)).films, false);
  } finally {
    await s.done();
  }
  // Somewhere else the page no longer says that it is free.
  const t = await setup();
  page = FREE_PAGE.replaceAll('$0 /', '$0.02 /');
  t.agnes = s.agnes;
  try {
    await t.media.connectVideo('agnes-key-123');
    assert.match((await t.use('make_video', { prompt: 'waves at dawn', file: 'a.mp4' })).text, /could not confirm that videos at Agnes are still free/);
    assert.equal(sent.length, 2, 'nothing was ordered');
  } finally {
    await t.done();
  }
});

test('with FFmpeg a video of Agnes gets the length and kind that was asked for', { skip: !findFfmpeg() }, async () => {
  const program = findFfmpeg()!;
  const s = await setup({ editor: program });
  try {
    const raw = path.join(s.base, 'raw.mp4');
    await promisify(execFile)(program, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x176:rate=12:duration=4', '-pix_fmt', 'yuv420p', raw]);
    const film = await readFile(raw);
    s.agnes = (url) => url.includes('wiki') ? new Response(FREE_PAGE) : url.endsWith('/videos') ? Response.json({ video_id: 'v' }) : url.includes('/agnesapi') ? Response.json({ status: 'completed', url: 'https://files.agnes.example/out.mp4' }) : url.endsWith('/models') ? Response.json({}) : new Response(new Uint8Array(film));
    await s.media.connectVideo('agnes-key-123');
    const r = await s.use('make_video', { prompt: 'waves at dawn', file: 'a.webm', seconds: 2 });
    assert.ok(!r.isError, r.text);
    assert.equal(r.content[1]?.type, 'image', 'the agent sees a picture from its middle');
    const info = (await s.use('edit_media', { action: 'info', inputs: ['a.webm'] })).text;
    assert.match(info, /2(\.\d+)? seconds|00:00:02/);
    assert.deepEqual(await readdir(s.root), ['a.webm']);
  } finally {
    await s.done();
  }
});

test('a voice with moods acts a text only where directions are given, and says so when it is not there', async () => {
  const s = await setup({ models: 'ready' });
  try {
    const r = await s.use('speak', { text: 'He is gone.', file: 'voice/sad.wav', voice: 'michael', mood: 'Very slow, close to tears' });
    assert.match(r.text, /Saved voice\/sad\.wav .*acted by a man/);
    assert.deepEqual(s.said, ['Very slow, close to tears: He is gone.']);
    assert.match((await s.use('speak', { text: 'Hello.', file: 'voice/plain.wav' })).text, /voice “heart”/);
    assert.equal(s.said.length, 1);
    s.moods.state = 'missing';
    assert.match((await s.use('speak', { text: 'He is gone.', file: 'voice/without.wav', mood: 'sad' })).text, /Saved .*without the mood/s);
    assert.ok((await s.media.act('woman', 'sad').catch((e: Error) => e)) instanceof Error);
  } finally {
    await s.done();
  }
});
test('the voice with moods runs on the card with its own memory, and gets the text as it is', () => {
  assert.equal(fastCard('Vulkan0    igpu  Intel(R) UHD Graphics 770, 8.4 GB\nVulkan1    gpu   NVIDIA GeForce RTX 4060, 8.3 GB\nCPU        cpu   13th Gen'), 'Vulkan1');
  assert.equal(fastCard('CPU        cpu   13th Gen'), 'auto');
  const args = actArgs('m.gguf', 'o.wav', 'Vulkan1', 'woman', '-o x.wav', '', 11);
  assert.deepEqual(args.slice(-2), ['--', '-o x.wav'], 'a text is never an option');
  assert.equal(args[args.indexOf('--voice') + 1], 'serena');
  assert.ok(args[args.indexOf('--instructions') + 1].length > 20);
});
