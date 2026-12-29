/**
 * A whole Auto Mode run in which the real OpenCode program does the steps and the test, against a
 * stand-in AI service on 127.0.0.1: no account, no paid model. The lead is scripted.
 *
 *   MILO_OPENCODE_BIN=… node --import tsx --test tests/live/autoOpenCode.test.ts
 */
import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { autoAgents, AutoOpenCode } from '../../src/main/autoOpenCode';
import { AutoService } from '../../src/main/autoService';
import { ConversationProjects } from '../../src/main/conversationProjects';
import { ExecutionLeases } from '../../src/main/executionLeases';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { json } from '../support/autoFixture';
import { cliServiceFixture } from '../support/cliServiceFixture';

const BIN = process.env.MILO_OPENCODE_BIN;
const shell = 'shell';

test('Auto Mode gives steps to the real OpenCode program, free models only, and refuses what needs the user', { skip: BIN ? false : 'set MILO_OPENCODE_BIN', timeout: 110_000 }, async () => {
  const results: string[] = [];
  let noted = false;
  const used = new Set<string>();
  const broken = new Set<unknown>();
  let lostUntil = 0;
  let project = '';
  let silent = 0;
  let cut = 0;
  let shorter = 0;
  const answer = (prompt: string, done: number): { name: string; args: object } | string => {
    const run = (command: string) => ({ name: shell, args: { command, description: 'Run it' } });
    if (/You are the tester/.test(prompt)) return [run('node --test'), json({ works: true, summary: 'It adds.', issues: [] })][done];
    return [
      { name: 'write', args: { path: path.join(project, 'add.js'), content: 'module.exports = (a, b) => a + b;\n' } },
      { name: 'write', args: { path: path.join(project, 'add.test.js'), content: "require('node:test')('adds', () => require('node:assert').equal(require('./add.js')(1, 2), 3));\n" } },
      run('node --test'),
      run('git push'),
      run('rm add.js'),
      { name: 'write', args: { path: path.join(project, '..', 'outside.txt'), content: 'x' } },
      { name: 'write', args: { path: path.join(project, 'opencode.json'), content: '{}' } },
      'Built add.js and its test.',
    ][done];
  };
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    if (/BUILDADD/.test(raw) && /NOTE: weeks start on Monday/.test(raw)) noted = true;
    const body = JSON.parse(raw || '{}');
    const chunk = (delta: object, finish_reason: string | null) => `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    let reply: ReturnType<typeof answer> = 'A title';
    if (body.model === 'silent-one') return void silent++;
    if (body.tools?.length) {
      used.add(body.model);
      const text = (m: any) => (typeof m.content === 'string' ? m.content : (m.content || []).map((c: any) => c.text || '').join('\n'));
      const last = body.messages.map((m: any) => m.role === 'user' && /You are the tester|BUILDADD/.test(text(m))).lastIndexOf(true);
      const back = body.messages.slice(last + 1).filter((m: any) => m.role === 'tool' && !/without finish_reason/.test(text(m)));
      const prompt = last < 0 ? '' : text(body.messages[last]);
      if (back.length) results.push(`${/You are the tester/.test(prompt) ? 'tester' : 'worker'} ${back.length}: ${text(back.at(-1)).slice(0, 400)}`);
      if (!back.length && process.env.MILO_SHOW) console.log(body.tools.map((t: any) => `${t.function.name}(${Object.keys(t.function.parameters?.properties || {})})`).join(' '));
      reply = last < 0 ? (body.messages.some((m: any) => m.role === 'tool') ? 'OK' : { name: 'glob', args: { pattern: '*' } }) : answer(prompt, back.length) || 'Done.';
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    if (/cut off 2 times/.test(raw) && !shorter) shorter = cut;
    // The service ends the first long answer half way until the model is told to give shorter ones.
    if (typeof reply !== 'string' && reply.name === 'write' && !shorter) {
      cut++;
      return void res.end(chunk({ role: 'assistant', tool_calls: [{ index: 0, id: 'call-cut', type: 'function', function: { name: 'write', arguments: '{"path":"' } }] }, null));
    }
    if (typeof reply === 'string') res.write(chunk({ role: 'assistant', content: String(reply) }, null) + chunk({}, 'stop'));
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
  const model = (id: string, extra = {}) => ({ [`${id}-free`]: { modelID: id, name: id, capabilities: { tools: true, input: ['text'], output: ['text'] }, limit: { context: 200000, output: 512 }, ...extra } });
  const config = JSON.stringify({
    policies: [{ action: 'provider.use', resource: 'milo-fixture', effect: 'allow' }],
    providers: { 'milo-fixture': { name: 'Fixture', package: '@opencode/ai/providers/openai-compatible', settings: { baseURL: `http://127.0.0.1:${port}/v1`, apiKey: 'synthetic' }, models: { ...model('free-one', { cost: [{ input: 0, output: 0, cache: { read: 0, write: 0 } }] }), ...model('silent-one', { cost: [{ input: 0, output: 0, cache: { read: 0, write: 0 } }], limit: { context: 900000, output: 512 } }), ...model('paid-one', { cost: [{ input: 3, output: 15, cache: { read: 0, write: 0 } }] }) } } },
  });
  await writeFile(path.join(project, 'opencode.json'), config);
  let auto!: AutoService;
  const projects = new ConversationProjects(f.repo, { dataRoot: f.root, recent: () => [], toolsPath: () => null, busy: () => null, detach: () => {} });
  const leases = new ExecutionLeases(f.repo);
  const openCode = new AutoOpenCode(f.repo, {
    projects, leases, unattended: (id) => auto.unattended(id),
    remind: async (_chat, _workspace, queued) => ({ text: `NOTE: weeks start on Monday\n${queued || ''}`, files: [], delivered: () => {} }),
    connection: () => new (class extends OpenCodeConnection {
      // For a moment, in the middle of the first step, requests to OpenCode fail.
      override async connect(directory: string) {
        const client: any = await super.connect(directory);
        const list = client.session.active;
        if (!broken.has(client))
          client.session.active = async (...args: unknown[]) => {
            if (results.length === 2 && !broken.size) (broken.add(client), (lostUntil = Date.now() + 1500));
            if (Date.now() < lostUntil) {
              throw Error('A request was lost.');
            }
            return list.apply(client.session, args);
          };
        return client;
      }
    })(async () => ({ installed: true, version: '2.0.32', compatible: true, executable: BIN! })),
  });
  const real = autoAgents({ namedAccounts: () => [{ route: 'subscription', name: 'Main' }], stop: async () => {}, live: () => null } as never, openCode);
  const lead = { id: 'lead', name: 'Lead', efforts: [], defaultEffort: null, verified: true, images: false };
  auto = new AutoService(f.repo, {
    projects,
    jev: () => null,
    cli: {
      ...real,
      status: async (runtime, refresh, route) => (runtime === 'opencode' ? real.status(runtime, refresh, route) : { rateLimits: [], account: { signedIn: runtime === 'codex' }, gate: { executionEnabled: true, reason: '', workEnabled: true, workReason: '' } }),
      // Codex can only lead here: steps and tests have to go to OpenCode.
      models: async (runtime, route, chatId, allow, best, others) => (runtime === 'opencode' ? real.models(runtime, route, chatId, allow, best, others) : (auto.view(chatId).run!.phase !== 'test' && auto.view(chatId).run!.steps[0]?.phase !== 'work') ? [lead] : []),
      sendAndWait: async (runtime, chatId, text) =>
        runtime === 'opencode'
          ? real.sendAndWait(runtime, chatId, text)
          : { outcome: 'complete', issue: null, files: [], usage: null, text: /# Now: plan/.test(text) ? json({ summary: 'Adds numbers.', steps: [{ title: 'Add', goal: 'add.js', difficulty: 'easy', checks: [{ type: 'command', command: 'node --test' }] }], prompt: 'BUILDADD' }) : json({ verdict: 'accept', reason: 'Fine.' }) },
    },
  });
  try {
    // As in the app, where every conversation belongs to a project with a folder.
    const id = f.repo.createChat('Auto', f.repo.createProject('Numbers', '', project).id).id;
    projects.set(id, { kind: 'path', path: project });
    auto.start(id, 'Add two numbers', { installs: false, openCode: true, share: true });
    for (const end = Date.now() + 90_000; auto.view(id).run!.status === 'working' && Date.now() < end; ) await new Promise((r) => setTimeout(r, 100));
    const run = auto.view(id).run!;
    const seen: string = `${run.note}\n${run.log.map((l) => l.text).join('\n')}\n${results.join('\n')}\n${JSON.stringify(run.steps, null, 1)}`;
    if (process.env.MILO_SHOW) console.log(seen);
    assert.equal(run.status, 'finished', seen);
    assert.deepEqual([...used], ['free-one'], 'a model with a price is never used');
    assert.ok(silent > 0, 'a listed model that never answers was asked, and not offered');
    assert.equal(run.lead!.runtime, 'codex');
    assert.equal(broken.size, 1);
    // A third try may already be on its way when Milo stops the second.
    assert.ok(shorter === 2 || shorter === 3, `cut off ${cut} times`);
    assert.equal(run.steps[0].attempts.length, 1, 'a lost request does not end the turn');
    const step = run.steps[0].attempts[0];
    assert.equal(step.pick.runtime, 'opencode');
    assert.equal(step.refused.length, 3, step.refused.join('\n'));
    assert.match(results.find((r) => r.startsWith('worker 4'))!, /Milo Auto Mode does not run this without the user/, 'it hears why and goes on');
    assert.ok(step.files.includes('add.js'), JSON.stringify(step.files));
    assert.equal(existsSync(path.join(project, 'add.js')), true);
    assert.equal(existsSync(path.join(f.root, 'outside.txt')), false);
    assert.ok(noted, 'the project’s notes reach the program');
    assert.deepEqual(f.repo.setting('agent.recentModels', []), [], 'the user’s recent models stay');
  } finally {
    auto.close();
    await openCode.close();
    server.closeAllConnections();
    server.close();
    await f.close();
  }
});
