/**
 * A project on free models with the real OpenCode program, against stand-in AI services on 127.0.0.1: a private
 * project sends nothing to a service that may learn from it, and a service that says in the middle of a step that its
 * daily limit is used up is left at once, while the other one goes on in the same files.
 *
 *   MILO_OPENCODE_BIN=… node --import tsx --test tests/live/autoLimits.test.ts
 */
import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { autoAgents, AutoOpenCode } from '../../src/main/autoOpenCode';
import { AutoScores, noAnswer } from '../../src/main/autoScores';
import { AutoService } from '../../src/main/autoService';
import { ConversationProjects } from '../../src/main/conversationProjects';
import { ExecutionLeases } from '../../src/main/executionLeases';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { json } from '../support/autoFixture';
import { cliServiceFixture } from '../support/cliServiceFixture';

const BIN = process.env.MILO_OPENCODE_BIN;

test('free services with real OpenCode: private is private, and a daily limit in the middle of a step costs seconds', { skip: BIN ? false : 'set MILO_OPENCODE_BIN', timeout: 110_000 }, async () => {
  const asked: { service: string; at: number; worker: boolean }[] = [];
  let project = '';
  let limitedAt = 0;
  let heard = '';
  const answer = (service: string, prompt: string, done: number): { name: string; args: object } | string | null => {
    if (/# Now: plan/.test(prompt)) return json({ summary: 'Adds numbers.', steps: [{ title: 'Add', goal: 'add.js', difficulty: 'normal', work: 'backend', files: ['add.js', 'add.test.js'], checks: [{ type: 'command', command: 'node --test' }] }], prompt: 'BUILDADD' });
    if (/# Now: judge/.test(prompt)) return json({ verdict: 'accept', reason: 'Fine.' });
    if (/You are the tester/.test(prompt)) return json({ works: true, summary: 'It adds.', issues: [] });
    const add = { name: 'write', args: { path: path.join(project, 'add.js'), content: 'module.exports = (a, b) => a + b;\n' } };
    if (service === 'one') return done ? null : add;
    heard = prompt;
    return [{ name: 'write', args: { path: path.join(project, 'add.test.js'), content: "require('node:test')('adds', () => require('node:assert').equal(require('./add.js')(1, 2), 3));\n" } }, 'Built the test beside add.js.'][done] ?? 'Done.';
  };
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const service = req.url!.split('/')[1];
    const body = JSON.parse(raw || '{}');
    const text = (m: any) => (typeof m.content === 'string' ? m.content : (m.content || []).map((c: any) => c.text || '').join('\n'));
    const last = (body.messages || []).map((m: any) => m.role === 'user' && /# Now:|You are the tester|BUILDADD/.test(text(m))).lastIndexOf(true);
    const prompt = last < 0 ? '' : text(body.messages[last]);
    const done = (body.messages || []).slice(last + 1).filter((m: any) => m.role === 'tool').length;
    asked.push({ service, at: Date.now(), worker: /BUILDADD/.test(prompt) });
    let reply: ReturnType<typeof answer> = 'A title';
    if (body.tools?.length) reply = last < 0 ? (body.messages.some((m: any) => m.role === 'tool') ? 'OK' : { name: 'glob', args: { pattern: '*' } }) : answer(service, prompt, done);
    if (reply === null || (service === 'one' && limitedAt)) {
      limitedAt ||= Date.now();
      return void res.writeHead(429, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: 'Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000 free model requests per day', code: 429 } }));
    }
    const chunk = (delta: object, finish_reason: string | null) => `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    if (typeof reply === 'string') res.write(chunk({ role: 'assistant', content: reply }, null) + chunk({}, 'stop'));
    else res.write(chunk({ role: 'assistant', tool_calls: [{ index: 0, id: `call-${Math.random().toString(36).slice(2)}`, type: 'function', function: { name: reply.name, arguments: JSON.stringify(reply.args) } }] }, null) + chunk({}, 'tool_calls'));
    res.end('data: [DONE]\n\n');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const f = await cliServiceFixture({});
  // Not this computer's own OpenCode sign-ins and provider keys: only the stand-in may be reached.
  for (const name of ['DATA', 'CONFIG', 'STATE', 'CACHE']) process.env[`XDG_${name}_HOME`] = path.join(f.root, 'opencode', name.toLowerCase());
  for (const name of Object.keys(process.env)) if (/(API_KEY|TOKEN|SECRET|ACCESS_KEY|CREDENTIALS)/i.test(name)) delete process.env[name];
  project = path.join(f.root, 'project');
  await mkdir(project);
  const provider = (id: string) => ({ name: id, package: '@opencode/ai/providers/openai-compatible', settings: { baseURL: `http://127.0.0.1:${port}/${id}/v1`, apiKey: 'synthetic' }, models: { 'work-free': { modelID: 'work-free', name: `${id} work`, capabilities: { tools: true, input: ['text'], output: ['text'] }, limit: { context: 200000, output: 4000 }, cost: [{ input: 0, output: 0, cache: { read: 0, write: 0 } }] } } });
  await writeFile(path.join(project, 'opencode.json'), JSON.stringify({ policies: ['boss', 'one', 'two'].map((resource) => ({ action: 'provider.use', resource, effect: 'allow' })), providers: { boss: provider('boss'), one: provider('one'), two: provider('two') } }));
  let auto!: AutoService;
  const projects = new ConversationProjects(f.repo, { dataRoot: f.root, recent: () => [], toolsPath: () => null, busy: () => null, detach: () => {} });
  const openCode = new AutoOpenCode(f.repo, { projects, leases: new ExecutionLeases(f.repo), unattended: (id) => auto.unattended(id), connection: () => new OpenCodeConnection(async () => ({ installed: true, version: '2.0.32', compatible: true, executable: BIN! })) });
  const real = autoAgents({ namedAccounts: () => [], stop: async () => {}, live: () => null } as never, openCode);
  auto = new AutoService(f.repo, { projects, jev: () => null, cli: { ...real, status: async (runtime, refresh, route) => (runtime === 'opencode' ? real.status(runtime, refresh, route) : { rateLimits: [], account: { signedIn: false }, gate: { executionEnabled: true, reason: '', workEnabled: true, workReason: '' } }) } });
  const scores = new AutoScores(f.repo);
  // Whoever leads does not build, so there are three.
  scores.tested('opencode', 'boss/work-free', { ...noAnswer(''), points: 100 });
  scores.tested('opencode', 'one/work-free', { ...noAnswer(''), points: 95 });
  scores.tested('opencode', 'two/work-free', { ...noAnswer(''), points: 70 });
  const rests = async (id: string) => {
    for (const end = Date.now() + 80_000; auto.view(id).run!.status === 'working' && Date.now() < end; ) await new Promise((r) => setTimeout(r, 100));
    return auto.view(id).run!;
  };
  try {
    const id = f.repo.createChat('Auto', f.repo.createProject('Numbers', '', project).id).id;
    projects.set(id, { kind: 'path', path: project });
    auto.start(id, 'Add two numbers', { installs: false, free: true, openCode: true });
    let run = await rests(id);
    assert.equal(run.status, 'needs-you', run.note);
    assert.match(run.note, /this project is private/);
    assert.equal(asked.length, 0, 'nothing was sent, not even a sign of life');
    auto.choose(id, { share: true });
    run = await rests(id);
    const seen = `${run.note}\n${run.log.map((l) => l.text).join('\n')}\n${JSON.stringify(run.steps, null, 1)}`;
    if (process.env.MILO_SHOW) console.log(seen);
    assert.equal(run.status, 'finished', seen);
    const [first, second] = run.steps[0].attempts;
    assert.deepEqual([first.pick.model, first.limit, second.pick.model], ['one/work-free', true, 'two/work-free'], seen);
    assert.deepEqual(first.files, ['add.js'], seen);
    assert.match(heard, /used-up limit[\s\S]*Changed: add\.js/);
    assert.match(await readFile(path.join(project, 'add.js'), 'utf8'), /a \+ b/);
    const took = asked.find((a) => a.service === 'two' && a.worker)!.at - limitedAt;
    assert.ok(took < 20_000, `the other service went on after ${took} ms`);
    // Whatever OpenCode had on its way may still have come; nothing new was given to it.
    assert.ok(!asked.some((a) => a.service === 'one' && a.at > limitedAt + 15_000), JSON.stringify(asked));
    assert.equal(auto.view(id).resting![0].id, 'one');
  } finally {
    auto.close();
    await openCode.close();
    server.closeAllConnections();
    server.close();
    await f.close();
  }
});
