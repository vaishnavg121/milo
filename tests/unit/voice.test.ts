import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { UtilityProcess } from 'electron';
import { VoiceModel, type ModelSource } from '../../src/main/voice/model';
import type { VoiceJob } from '../../src/main/voice/process';
import { VoiceService } from '../../src/main/voice/service';
import { Talk } from '../../src/main/voice/talk';
import { VOICE_RATE } from '../../src/shared/voice';

const sound = (seconds: number, loud: number) => Int16Array.from({ length: Math.round(seconds * VOICE_RATE) }, (_, i) => Math.sin(i / 5) * loud * 32767);
/** Names how much it was given to read. */
const listener = () => {
  const read: number[] = [];
  return { read, hear: (s: Float32Array) => (read.push(s.length / VOICE_RATE), `[${(s.length / VOICE_RATE).toFixed(1)}]`) };
};

test('a short message is read again as a whole while it grows', () => {
  const { hear } = listener();
  const talk = new Talk(hear);
  talk.add(sound(2, 0.3), 0);
  assert.equal(talk.step().text, '[2.0]');
  talk.add(sound(1, 0), 0);
  talk.add(sound(3, 0.3), 0);
  assert.equal(talk.step().text, '[6.0]', 'a pause inside a sentence does not part it');
  assert.equal(talk.waiting, false);
});

test('a long message is parted at pauses, or at its quietest moment, and no sound is left out', () => {
  const { hear } = listener();
  const talk = new Talk(hear);
  talk.add(sound(13, 0.3), 0);
  assert.equal(talk.step().text, '[13.0]');
  talk.add(sound(0.7, 0), 0);
  assert.equal(talk.step().text, '[13.7]');
  talk.add(sound(2, 0.3), 0);
  assert.equal(talk.step().text, '[13.7] [2.0]');

  const steady = new Talk(hear);
  steady.add(sound(16, 0.3), 0);
  steady.add(sound(0.1, 0.01), 0);
  steady.add(sound(14, 0.3), 0);
  const parts = [...steady.step().text.matchAll(/[\d.]+/g)].map((m) => Number(m[0]));
  assert.equal(parts.length, 2);
  assert.ok(parts[0] >= 16 && parts[0] <= 16.1, String(parts[0]));
  assert.ok(Math.abs(parts[0] + parts[1] - 30.1) < 0.11);
});

test('after the user typed, only words they have not seen yet come', () => {
  const { hear } = listener();
  const talk = new Talk(hear);
  talk.add(sound(4, 0.3), 0);
  talk.step();
  talk.add(sound(1, 0.3), 0);
  talk.add(sound(1, 0.3), 1);
  assert.deepEqual(talk.step(), { text: '[2.0]', cut: 1 });
});

const bytes = (n: number, of: string) => Buffer.alloc(n, of);
const sourceOf = (files: Record<string, Buffer>): ModelSource => ({ base: 'https://example.test/', files: Object.entries(files).map(([name, b]) => ({ name, bytes: b.length, sha256: createHash('sha256').update(b).digest('hex') })) });
const until = async (done: () => boolean) => {
  for (let i = 0; i < 400 && !done(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(done());
};

test('the model is downloaded once, goes on where it stopped, and is refused when a file is not the expected one', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-voice-'));
  try {
    const files = { 'a.txt': bytes(10, 'a'), 'b.bin': bytes(5000, 'b') };
    const asked: string[] = [];
    let bad = true;
    const model = new VoiceModel(path.join(root, 'model'), async (url, init) => {
      const name = url.split('/').at(-1) as keyof typeof files;
      asked.push(`${name} ${init.headers.range || 'all'}`);
      const from = Number(init.headers.range?.match(/\d+/)?.[0] || 0);
      const body = bad && name === 'b.bin' ? bytes(5000, 'x') : files[name];
      return new Response(new Uint8Array(body.subarray(from)), { status: from ? 206 : 200 });
    }, sourceOf(files));
    assert.deepEqual(model.view(), { state: 'missing', done: 0, total: 5010, error: null });
    model.start();
    await until(() => Boolean(model.view().error));
    assert.match(model.view().error!, /not the expected one/);
    assert.equal(model.ready, false);
    assert.equal(existsSync(path.join(root, 'model', 'b.bin.part')), false);

    bad = false;
    await writeFile(path.join(root, 'model', 'b.bin.part'), bytes(2000, 'b'));
    assert.equal(model.view().done, 2010);
    model.start();
    await until(() => model.view().state === 'ready');
    assert.deepEqual(asked, ['a.txt all', 'b.bin all', 'b.bin bytes=2000-']);
    assert.deepEqual(await readFile(path.join(root, 'model', 'b.bin')), files['b.bin']);
    await model.remove();
    assert.equal(model.view().state, 'missing');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

/** A process that answers as the real one does, or dies. */
class Process extends EventEmitter {
  jobs: VoiceJob[] = [];
  killed = false;
  postMessage(job: VoiceJob) {
    this.jobs.push(job);
    if (job.kind === 'stop') setImmediate(() => this.emit('message', { kind: 'text', id: job.id, text: 'all of it', cut: 0, last: true }));
  }
  kill() {
    this.killed = true;
    this.emit('exit');
    return true;
  }
}
test('the microphone is allowed only while the user speaks, and a broken process is replaced', async () => {
  const made: Process[] = [];
  const model = { ready: false, folder: '/model', remove: async () => {} } as unknown as VoiceModel;
  const voice = new VoiceService(model, () => (made.push(new Process()), made.at(-1) as unknown as UtilityProcess), undefined, 10);
  assert.throws(() => voice.start(), /Download voice typing first/);
  assert.equal(voice.listening, false);
  Object.assign(model, { ready: true });
  const id = voice.start();
  assert.equal(voice.listening, true);
  made[0].emit('message', { kind: 'text', id, text: 'all', cut: 0, last: false });
  assert.equal(voice.audio(id, new Uint8Array(2), 0).text, 'all');
  assert.throws(() => voice.audio('other', new Uint8Array(2), 0), /ended/);
  assert.equal((await voice.stop(id)).text, 'all of it');
  assert.equal(voice.listening, false);
  await until(() => made[0].killed);

  const second = voice.start();
  made[1].emit('exit');
  assert.throws(() => voice.audio(second, new Uint8Array(2), 0), /stopped working/);
  await assert.rejects(voice.stop(second), /stopped working/);
  assert.equal(voice.listening, false);
  voice.start();
  assert.equal(made.length, 3);
  voice.close();
});

test('the phone speaks without the microphone of the computer, and a phone that went away lets go', async () => {
  const made: Process[] = [];
  const model = { ready: true, folder: '/model', remove: async () => {} } as unknown as VoiceModel;
  const voice = new VoiceService(model, () => (made.push(new Process()), made.at(-1) as unknown as UtilityProcess), undefined, 10, undefined, 60);
  const phone = voice.start('phone');
  assert.equal(voice.listening, false, 'the computer does not hear');
  assert.throws(() => voice.start(), /from the phone right now/);
  made[0].emit('message', { kind: 'text', id: phone, text: 'hello', cut: 0, last: false });
  assert.equal(voice.audio(phone, new Uint8Array(2), 0).text, 'hello');
  await until(() => made[0].killed);
  assert.throws(() => voice.audio(phone, new Uint8Array(2), 0), /ended/);
  const here = voice.start();
  assert.equal(voice.listening, true);
  assert.throws(() => voice.start('phone'), /at the computer right now/);
  await voice.stop(here);
});

test('the speech model is loaded ahead without the microphone, and used by the next message', async () => {
  const made: Process[] = [];
  const model = { ready: false, folder: '/model', remove: async () => {} } as unknown as VoiceModel;
  const voice = new VoiceService(model, () => (made.push(new Process()), made.at(-1) as unknown as UtilityProcess), undefined, 40);
  voice.warm();
  assert.equal(made.length, 0, 'nothing is started before the download');
  Object.assign(model, { ready: true });
  voice.warm();
  voice.warm();
  assert.equal(voice.listening, false);
  const id = voice.start();
  assert.equal(made.length, 1);
  assert.equal(voice.audio(id, new Uint8Array(2), 0).ready, false);
  made[0].emit('message', { kind: 'ready' });
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(made[0].killed, false, 'it does not end while the user speaks');
  assert.equal(voice.audio(id, new Uint8Array(2), 0).ready, true);
  await voice.stop(id);
  await until(() => made[0].killed);
  voice.warm();
  await until(() => made[1].killed);
});
