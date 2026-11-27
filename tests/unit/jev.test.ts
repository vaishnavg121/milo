import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { JevService, normalizeAnswers, validateQuestions } from '../../src/main/jevService';
import { JEV_TEMPLATES, type JevQuestions } from '../../src/shared/jev';
import { schemas } from '../../src/shared/validation';

const questions: JevQuestions = {
  bug: { type: 'noul', instructions: 'The user reports a defect.' },
  kind: { type: 'choice', criteria: { billing: 'Billing.', technical: 'Technical.' } },
  size: { type: 'score', criteria: ['Small.', 'Medium.', 'Large.'] },
};
const good = {
  model: 'jev-1.14.0',
  answers: {
    bug: { type: 'noul', noul: 0.97 },
    kind: { type: 'choice', choice: 'technical', confidence: 0.9, probabilities: { billing: 0.1, technical: 0.9 } },
    size: { type: 'score', score: 0.6, confidence: 0.5, legend: { '0': 'Small.', '1': 'Medium.', '2': 'Large.' }, probabilities: { '0': 0.4, '1': 0.6, '2': 0 } },
  },
  usage: { input_tokens: 1000, output_tokens: 30 },
};

test('Jev requests are checked before anything is sent; every template is valid', () => {
  assert.deepEqual(validateQuestions(questions), []);
  assert.match(validateQuestions({}).join(), /at least one question/);
  assert.match(validateQuestions({ 'bad id!': { type: 'noul', instructions: 'x' } }).join(), /may use letters/);
  assert.match(validateQuestions({ c: { type: 'choice', criteria: { a: '', A: '' } } }).join(), /unique/);
  assert.match(validateQuestions({ s: { type: 'score', criteria: ['only one'] } }).join(), /2 to 10 levels/);
  assert.match(validateQuestions({ n: { type: 'noul', instructions: ' ' } }).join(), /needs instructions/);
  for (const t of JEV_TEMPLATES) {
    assert.deepEqual(validateQuestions(t.questions), [], t.id);
    assert.ok(schemas['jev.evaluate'].safeParse({ requestId: '00000000-0000-4000-8000-000000000000', state: t.exampleState, questions: t.questions }).success, t.id);
  }
});

test('Jev answers are normalized and validated against the questions asked', () => {
  const ok = normalizeAnswers(questions, good);
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.answers.bug, { type: 'noul', probabilityYes: 0.97 });
  assert.equal((ok.answers.kind as any).choice, 'technical');
  assert.equal((ok.answers.size as any).score, 0.6);
  const bad = normalizeAnswers(questions, {
    answers: {
      bug: { type: 'noul', noul: 1.4 },
      kind: { type: 'choice', choice: 'sales', confidence: 0.9, probabilities: { billing: 0.5, technical: 0.2 } },
      extra: { type: 'noul', noul: 0.5 },
    },
  });
  assert.match(bad.errors.join(' | '), /not between 0 and 1/);
  assert.match(bad.errors.join(' | '), /"sales" is not one of the options/);
  assert.match(bad.errors.join(' | '), /add up to 0\.700/);
  assert.match(bad.errors.join(' | '), /No answer for "size"/);
  assert.match(bad.errors.join(' | '), /Unexpected answer "extra"/);
  assert.match(normalizeAnswers(questions, { answers: { ...good.answers, bug: { type: 'choice' } } }).errors.join(), /answered as choice, asked as noul/);
  assert.match(normalizeAnswers(questions, {}).errors.join(), /no answers object/);
});

async function fixture(responses: (() => Response | Promise<Response>)[]) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-jev-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const calls: { url: string; auth: string; body: any }[] = [];
  const sleeps: number[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, auth: String((init.headers as any).Authorization), body: init.body ? JSON.parse(String(init.body)) : null });
    const next = responses.shift();
    if (!next) throw Error('no more responses');
    return next();
  }) as unknown as typeof fetch;
  const service = new JevService(repo, path.join(root, 'credentials'), fetchImpl, async (ms) => void sleeps.push(ms));
  await service.load();
  return { service, repo, calls, sleeps, close: async () => { repo.close(); await rm(root, { recursive: true, force: true }); } };
}
const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

test('Jev: the key goes only to the selected provider; a provider change asks for that provider’s key', async () => {
  const f = await fixture([() => json(200, good), () => json(200, { ...good, provider_metadata: { gateway: { cost: '0.00004' } } })]);
  try {
    await assert.rejects(f.service.evaluate({ requestId: 'r0', state: 'x', questions }), /Add your Jev API key/);
    assert.equal(f.calls.length, 0, 'nothing sent without a key');
    await f.service.saveKey('test-key-not-real-0000000000');
    assert.equal(f.service.status().keyPresent, true);
    const r = await f.service.evaluate({ requestId: 'r1', state: 'state', questions });
    assert.equal(f.calls[0].url, 'https://api.typesafe.ai/v1/systemone');
    assert.equal(f.calls[0].auth, 'Bearer test-key-not-real-0000000000');
    assert.equal(f.calls[0].body.model, 'jev-1.14.0');
    assert.deepEqual(r.costUsd, { value: (1000 / 1e6) * 0.042, source: 'estimate' });
    assert.equal(r.validation.ok, true);

    f.service.configure('vercel-gateway', 'typesafe-ai/jev-1.14.0');
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(f.service.status().keyPresent, false, 'a key belongs to one issuer');
    await f.service.saveKey('gateway-key-not-real-0000000');
    const g = await f.service.evaluate({ requestId: 'r2', state: 'state', questions });
    assert.equal(f.calls[1].url, 'https://ai-gateway.vercel.sh/typesafe/v1/systemone');
    assert.deepEqual(g.costUsd, { value: 0.00004, source: 'provider' });
  } finally {
    await f.close();
  }
});

test('Jev: retries only when not processed (429/529, twice at most); auth and network failures are not retried', async () => {
  const f = await fixture([
    () => json(429, { detail: 'slow down' }, { 'retry-after': '2' }),
    () => json(529, { detail: 'overloaded' }),
    () => json(200, good),
    () => json(401, { detail: 'Missing or invalid API key.' }),
    () => { throw Error('ECONNRESET'); },
    () => json(429, {}), () => json(429, {}), () => json(429, {}),
  ]);
  try {
    await f.service.saveKey('test-key-not-real-0000000000');
    const ok = await f.service.evaluate({ requestId: 'a', state: 's', questions });
    assert.equal(ok.validation.ok, true);
    assert.deepEqual(f.sleeps, [2000, 2000]);
    await assert.rejects(f.service.evaluate({ requestId: 'b', state: 's', questions }), /refused the key \(401\)/);
    await assert.rejects(f.service.evaluate({ requestId: 'c', state: 's', questions }), /Could not reach TypeSafe/);
    await assert.rejects(f.service.evaluate({ requestId: 'd', state: 's', questions }), /Rate limited/);
    assert.equal(f.calls.length, 8);
    assert.match(f.service.status().lastError, /Rate limited/);
  } finally {
    await f.close();
  }
});

test('Jev: secrets never leave Milo; the journal keeps a hash, not the state, unless saved; invalid answers are flagged', async () => {
  const f = await fixture([() => json(200, good), () => json(200, { ...good, answers: { ...good.answers, bug: { type: 'noul', noul: 7 } } })]);
  try {
    await f.service.saveKey('test-key-not-real-0000000000');
    await f.service.evaluate({ requestId: 'a', state: 'Deploy with key sk-abcdefghijklmnopqrstuvwx1234 now.', questions, templateId: 'task-classification', templateVersion: 1 });
    assert.ok(!JSON.stringify(f.calls[0].body).includes('sk-abcdefghijklmnopqrstuvwx1234'));
    const [entry] = f.service.journal({ action: 'list' });
    assert.equal(entry.stateRef.saved, null);
    assert.match(entry.stateRef.sha256, /^[0-9a-f]{64}$/);
    assert.equal(entry.templateId, 'task-classification');
    const bad = await f.service.evaluate({ requestId: 'b', state: 'keep this', questions, saveState: true });
    assert.equal(bad.validation.ok, false, 'an invalid answer is never treated as valid');
    const list = f.service.journal({ action: 'list' });
    assert.equal(list[0].stateRef.saved, 'keep this');
    assert.equal(list[0].valid, false);
    assert.equal(f.service.status().usage.evaluations, 2);
    assert.equal(f.service.journal({ action: 'delete', id: list[0].id }).length, 1);
    assert.equal(f.service.journal({ action: 'clear' }).length, 0);
  } finally {
    await f.close();
  }
});

test('Jev: cancellation stops a request', async () => {
  let release: (r: Response) => void = () => {};
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-jev-cancel-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const fetchImpl = ((_url: string, init: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      release = resolve;
      init.signal?.addEventListener('abort', () => reject(Error('aborted')));
    })) as unknown as typeof fetch;
  const service = new JevService(repo, path.join(root, 'credentials'), fetchImpl);
  try {
    await service.load();
    await service.saveKey('test-key-not-real-0000000000');
    const pending = service.evaluate({ requestId: 'x', state: 's', questions });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(service.cancel('x'), true);
    await assert.rejects(pending, /Cancelled/);
    void release;
  } finally {
    repo.close();
    await rm(root, { recursive: true, force: true });
  }
});

test('Jev: oversized requests are refused before anything is sent (never billed); Gateway-shaped auth errors are auth errors', async () => {
  const f = await fixture([() => json(401, { error: { message: 'Invalid API key', type: 'authentication_error' } })]);
  try {
    await f.service.saveKey('test-key-not-real-0000000000');
    await assert.rejects(f.service.evaluate({ requestId: 'big', state: 'x'.repeat(190_000) + ' y'.repeat(30_000), questions }), /too long|token limit/);
    f.service.configure('vercel-gateway', 'typesafe-ai/jev');
    await new Promise((r) => setTimeout(r, 20));
    await f.service.saveKey('gateway-key-not-real-0000000');
    await assert.rejects(f.service.evaluate({ requestId: 'g-big', state: 'z'.repeat(140_000), questions }), /32,000-token limit/);
    assert.equal(f.calls.length, 0, 'nothing sent');
    await assert.rejects(f.service.evaluate({ requestId: 'g', state: 's', questions }), /refused the key \(401\)/);
    assert.equal(f.calls.length, 1);
  } finally {
    await f.close();
  }
});

test('Jev: cancelling while the key is being read sends nothing; a key replaced mid-request does not leak into that request', async () => {
  const f = await fixture([() => json(200, good)]);
  try {
    await f.service.saveKey('test-key-not-real-0000000000');
    const pending = f.service.evaluate({ requestId: 'early', state: 's', questions });
    assert.equal(f.service.cancel('early'), true);
    await assert.rejects(pending, /Cancelled/);
    assert.equal(f.calls.length, 0, 'cancelled before sending');
    const run = f.service.evaluate({ requestId: 'r', state: 's', questions });
    await f.service.saveKey('replacement-key-not-real-000000');
    await run;
    assert.equal(f.calls.length, 1);
    assert.ok([`Bearer test-key-not-real-0000000000`, `Bearer replacement-key-not-real-000000`].includes(f.calls[0].auth), 'one whole key, never a mix');
    assert.equal(f.service.status().keyPresent, true);
  } finally {
    await f.close();
  }
});
