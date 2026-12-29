// Voice typing through Cloudflare or Groq: what is sent, when a part ends, and what happens when a service says no. The
// services are stand-ins that answer in the form their documentation shows.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Repository } from '../../src/main/database';
import { PluginSecrets } from '../../src/main/pluginSecrets';
import type { VoiceModel } from '../../src/main/voice/model';
import { FarTalk, HEARD_UNITS, OnlineVoice } from '../../src/main/voice/online';
import { VoiceService } from '../../src/main/voice/service';
import { VOICE_RATE } from '../../src/shared/voice';

const plain = { encrypt: async (v: string) => Buffer.from(v), decrypt: async (b: Buffer) => b.toString(), valid: () => true };
const sound = (seconds: number, loud = 0.3) => Int16Array.from({ length: Math.round(seconds * VOICE_RATE) }, (_, i) => Math.sin(i / 5) * loud * 32767);
const bytes = (samples: Int16Array) => new Uint8Array(samples.buffer);
const settle = () => new Promise((r) => setTimeout(r, 15));

async function setup() {
  const base = await mkdtemp(path.join(os.tmpdir(), 'milo-far-'));
  const repo = new Repository(path.join(base, 'milo.sqlite3'));
  const s = {
    repo, asked: [] as { url: string; auth: string; type: string; body: Buffer }[], units: 0, most: 1000, cloudflare: true,
    answer: (url: string) => Response.json(url.includes('groq') ? { text: ' hello there ' } : { success: true, result: { text: 'hello there' } }),
  };
  const online = new OnlineVoice({
    repo, secrets: new PluginSecrets(path.join(base, 'keys'), plain),
    fetch: async (url, init) => {
      const h = init.headers as Record<string, string>;
      s.asked.push({ url, auth: h.authorization, type: h['content-type'] || '', body: Buffer.from((init.body as never) || '') });
      if (url.endsWith('/models')) return Response.json({}, { status: h.authorization.includes('wrong') ? 401 : 200 });
      return s.answer(url);
    },
    cloudflare: {
      connected: () => s.cloudflare, access: async () => ({ key: 'cf-key', account: 'a'.repeat(32) }),
      take: (u) => s.units + u <= s.most && ((s.units += u), true), giveBack: (u) => void (s.units -= u), empty: () => void (s.units = s.most),
    },
  });
  return Object.assign(s, { online, end: async () => (repo.close(), await rm(base, { recursive: true, force: true })) });
}

test('nothing goes online until the user chose a service that has its key', async () => {
  const s = await setup();
  try {
    assert.deepEqual(s.online.view(), { use: null, ready: { cloudflare: true, groq: false }, language: '' });
    assert.throws(() => s.online.choose('groq'), /Connect Groq first/);
    await assert.rejects(s.online.connectGroq('wrong-key-123'), /does not accept/);
    assert.equal(s.online.view().ready.groq, false);
    await s.online.connectGroq('gsk_good');
    assert.equal(s.online.use, null, 'a key alone turns nothing on');
    assert.throws(() => s.online.choose('groq', 'xx'), /language/);
    s.online.choose('groq', 'te');
    assert.deepEqual(s.online.view(), { use: 'groq', ready: { cloudflare: true, groq: true }, language: 'te' });
    await s.online.forgetGroq();
    assert.equal(s.online.use, null);
    s.online.choose('cloudflare');
    s.cloudflare = false;
    assert.equal(s.online.use, null, 'without its key a service counts as off');
  } finally {
    await s.end();
  }
});

test('Cloudflare gets the sound as WAV and its units are counted; Groq gets a file', async () => {
  const s = await setup();
  try {
    s.online.choose('cloudflare', 'hi');
    const talk = s.online.talk();
    talk.add(sound(6), 0);
    assert.equal(s.asked.length, 0, 'no pause yet');
    talk.add(sound(0.6, 0), 0);
    await settle();
    assert.equal(talk.result.text, 'hello there');
    const [a] = s.asked;
    assert.equal(a.url, `https://api.cloudflare.com/client/v4/accounts/${'a'.repeat(32)}/ai/run/@cf/openai/whisper-large-v3-turbo`);
    assert.equal(a.auth, 'Bearer cf-key');
    const body = JSON.parse(a.body.toString());
    assert.equal(body.language, 'hi');
    const wav = Buffer.from(body.audio, 'base64');
    assert.deepEqual([wav.toString('latin1', 0, 4), wav.readUInt32LE(24), wav.length], ['RIFF', VOICE_RATE, 44 + 6.6 * VOICE_RATE * 2]);
    assert.ok(Math.abs(s.units - (6.6 / 60) * HEARD_UNITS) < 0.01);

    await s.online.connectGroq('gsk_good');
    s.online.choose('groq', '');
    const other = s.online.talk();
    other.add(sound(2), 0);
    assert.equal((await other.finish()).text, 'hello there');
    const b = s.asked.at(-1)!;
    assert.equal(b.url, 'https://api.groq.com/openai/v1/audio/transcriptions');
    assert.match(b.type, /^multipart\/form-data; boundary=/);
    const form = b.body.toString('latin1');
    assert.match(form, /name="model"\s+whisper-large-v3-turbo/);
    assert.match(form, /filename="speech.wav"/);
    assert.doesNotMatch(form, /name="language"/, 'no language: Groq finds it out');
    assert.ok(form.includes(b.type.split('boundary=')[1]));
  } finally {
    await s.end();
  }
});

test('parts come in order, silence is never sent, and long speech is parted', async () => {
  const heard: { seconds: number; before: string }[] = [];
  const slow = [30, 1, 1, 1];
  const talk = new FarTalk(async (samples, before) => {
    const n = heard.push({ seconds: samples.length / VOICE_RATE, before });
    await new Promise((r) => setTimeout(r, slow[n - 1] || 1));
    return `part${n}`;
  }, 5);
  talk.add(sound(8, 0), 0);
  await settle();
  assert.equal(heard.length, 0, 'silence');
  talk.add(sound(6), 0);
  talk.add(sound(0.6, 0), 0);
  await settle();
  assert.equal(heard.length, 1);
  talk.add(sound(40), 0);
  assert.equal(heard.length, 1, 'one at a time');
  const last = await talk.finish();
  assert.equal(last.text, 'part1 part2 part3');
  assert.equal(heard[1].before, 'part1');
  assert.ok(heard.every((h) => h.seconds <= 28.01));
  assert.ok(Math.abs(heard.reduce((n, h) => n + h.seconds, 0) - 46.6) < 0.2, 'nothing is left out');
});

test('after the user typed, only later words come', async () => {
  let n = 0;
  const talk = new FarTalk(async () => `part${++n}`, 1);
  talk.add(sound(2), 0);
  talk.add(sound(0.6, 0), 0);
  await settle();
  assert.deepEqual(talk.result, { text: 'part1', cut: 0 });
  talk.add(sound(2), 1);
  assert.deepEqual(await talk.finish(), { text: 'part2', cut: 1 });
});

test('a used-up day and a refused key are said in words, and the words so far stay', async () => {
  const s = await setup();
  try {
    s.online.choose('cloudflare');
    const voice = new VoiceService({ ready: false } as VoiceModel, () => { throw Error('no process'); }, undefined, 10, s.online);
    const id = voice.start();
    assert.equal(voice.listening, true);
    voice.audio(id, bytes(sound(6)), 0);
    voice.audio(id, bytes(sound(0.6, 0)), 0);
    await settle();
    assert.deepEqual(voice.audio(id, new Uint8Array(0), 0), { text: 'hello there', cut: 0, ready: true });
    s.answer = () => Response.json({ errors: [{ code: 3036, message: 'daily free allocation' }] }, { status: 429 });
    voice.audio(id, bytes(sound(3)), 0);
    const last = await voice.stop(id);
    assert.equal(last.text, 'hello there');
    assert.match(last.problem!, /Cloudflare is used up for now/);
    assert.equal(s.units, s.most, 'pictures know it too');
    assert.equal(voice.listening, false);

    const asked = s.asked.length;
    const next = voice.start();
    voice.audio(next, bytes(sound(3)), 0);
    assert.match((await voice.stop(next)).problem!, /used up/);
    assert.equal(s.asked.length, asked, 'nothing is sent on a day that is used up');

    s.units = 0;
    s.answer = () => Response.json({}, { status: 401 });
    const third = voice.start();
    voice.audio(third, bytes(sound(3)), 0);
    assert.match((await voice.stop(third)).problem!, /does not accept the key/);
    assert.equal(s.units, 0, 'what did not work costs nothing');
  } finally {
    await s.end();
  }
});
