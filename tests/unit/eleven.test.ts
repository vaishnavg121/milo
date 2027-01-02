import assert from 'node:assert/strict';
import test from 'node:test';
import { askEleven, creditsFor, elevenCredits, elevenVoices, wordsFrom } from '../../src/main/media/eleven';

import { isPaid, videoVoiceSchema } from '../../src/shared/videos';
const signal = new AbortController().signal;
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
const ID = 'abcdefghij1234567890';

test('ElevenLabs: a text comes back as sound with the moment of each word, and the key goes only there', async () => {
  const asked: { url: string; init: any }[] = [];
  const sound = Buffer.alloc(8);
  sound.writeInt16LE(16384, 2);
  const fetch = (async (url: string, init: any) => {
    asked.push({ url, init });
    return json({ audio_base64: sound.toString('base64'), alignment: { characters: [...'Hi you'], character_start_times_seconds: [0, 0.1, 0.2, 0.3, 0.4, 0.5] } });
  }) as any;
  const got = await askEleven(fetch, 'secret', ID, ' Hi you ', { before: 'Before.' }, signal);
  assert.equal(got.samples.length, 4);
  assert.equal(got.samples[1], 0.5);
  assert.deepEqual(got.heard, [{ text: 'Hi', at: 0 }, { text: 'you', at: 0.3 }]);
  assert.equal(new URL(asked[0].url).origin, 'https://api.elevenlabs.io');
  assert.equal(asked[0].init.headers['xi-api-key'], 'secret');
  const body = JSON.parse(asked[0].init.body);
  assert.equal(body.text, 'Hi you');
  assert.equal(body.previous_text, 'Before.');
  assert.equal('next_text' in body, false);
  assert.equal(creditsFor(' Hi you '), 6);
});

test('ElevenLabs: its voices, its credits and what is odd in an answer', async () => {
  const list = { voices: [{ voice_id: ID, name: 'Ada', category: 'premade', labels: { gender: 'female', accent: 'british' } }, { voice_id: '../x', name: 'Bad' }, { voice_id: ID + 'P', name: 'Library', category: 'professional' }] };
  const fetch = (async () => json(list)) as any;
  assert.deepEqual(await elevenVoices(fetch, 'k', false, signal), [{ id: ID, name: 'Ada (female, british)' }]);
  assert.equal((await elevenVoices(fetch, 'k', true, signal)).length, 2);
  assert.deepEqual(await elevenCredits((async () => json({ tier: 'free', character_count: 400, character_limit: 10000, next_character_count_reset_unix: 1_800_000_000 })) as any, 'k', signal),
    { free: true, left: 9600, all: 10000, again: new Date(1_800_000_000_000).toISOString() });
  assert.deepEqual(wordsFrom({ characters: ['a'], character_start_times_seconds: [] }), []);
  assert.deepEqual(wordsFrom(null), []);
});

test('ElevenLabs: its errors are said in plain words', async () => {
  const with_ = (status: number, code: string) => askEleven((async () => json({ detail: { status: code } }, status)) as any, 'k', ID, 'Hi', {}, signal);
  await assert.rejects(with_(401, 'quota_exceeded'), /used up/);
  await assert.rejects(with_(401, 'missing_permissions'), /permission/);
  await assert.rejects(with_(401, 'invalid_api_key'), /does not accept the key/);
  await assert.rejects(with_(402, 'paid_plan_required'), /paid plan/);
  await assert.rejects(askEleven((async () => json({ audio_base64: '' })) as any, 'k', ID, 'Hi', {}, signal), /without content/);
});

test('a voice that costs credits has its own form, and nothing else passes for one', () => {
  assert.equal(videoVoiceSchema.safeParse(`eleven:${ID}`).success, true);
  for (const bad of ['eleven:', 'eleven:../../x', 'nobody', `eleven:${ID}?x=1`]) assert.equal(videoVoiceSchema.safeParse(bad).success, false, bad);
  assert.equal(isPaid('michael'), false);
  assert.equal(isPaid(`eleven:${ID}`), true);
});
