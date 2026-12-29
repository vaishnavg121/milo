/**
 * "When a limit is reached" in Work with the real OpenCode program, against stand-in AI services on 127.0.0.1: the first
 * free service says in the middle of the work that its daily limit is used up, the turn ends at once, and a free model of
 * another service goes on in the same session and files. A service that is switched off gets nothing, also in a
 * conversation that has it already.
 *
 *   MILO_OPENCODE_BIN=… node --import tsx --test tests/live/workLimits.test.ts
 */
import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AgentService } from '../../src/main/agentService';
import { Repository } from '../../src/main/database';
import { FreeRests } from '../../src/main/freeRests';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { WorkLimits } from '../../src/main/workLimits';
import { WorkspaceService } from '../../src/main/workspace';
import { extraProviders, FREE_ON, freeKind } from '../../src/shared/freeSources';
import { GO_ON } from '../../src/shared/workLimits';

const BIN = process.env.MILO_OPENCODE_BIN;

test('a daily limit in Work with real OpenCode: the next free service goes on in the same files, and off means off', { skip: BIN ? false : 'set MILO_OPENCODE_BIN', timeout: 110_000 }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-work-limits-'));
  const project = path.join(root, 'project');
  await mkdir(project);
  for (const name of ['DATA', 'CONFIG', 'STATE', 'CACHE']) process.env[`XDG_${name}_HOME`] = path.join(root, 'opencode', name.toLowerCase());
  for (const name of Object.keys(process.env)) if (/(API_KEY|TOKEN|SECRET|ACCESS_KEY|CREDENTIALS)/i.test(name)) delete process.env[name];

  let over = false;
  const asked: { service: string; text: string }[] = [];
  const text = (m: any) => (typeof m.content === 'string' ? m.content : (m.content || []).map((c: any) => c.text || '').join('\n'));
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const service = req.url!.split('/')[1];
    const body = JSON.parse(raw || '{}');
    const say = (delta: object, finish: string | null) => `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
    const call = (name: string, args: object) => say({ role: 'assistant', tool_calls: [{ index: 0, id: `call-${asked.length}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] }, null) + say({}, 'tool_calls');
    const answer = (out: string) => void res.writeHead(200, { 'content-type': 'text/event-stream' }).end(`${out}data: [DONE]\n\n`);
    if (!body.tools?.length) return answer(say({ role: 'assistant', content: 'A title' }, null) + say({}, 'stop'));
    const messages = body.messages as any[];
    asked.push({ service, text: messages.filter((m) => m.role === 'user').map(text).join('\n---\n') });
    const done = messages.at(-1).role === 'tool';
    if (service === 'one' && done && !over) return void res.writeHead(429, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: 'Rate limit exceeded: free-models-per-day.', code: 429 } }));
    if (service === 'one' && !over) return answer(call('write', { path: path.join(project, 'one.txt'), filePath: path.join(project, 'one.txt'), content: 'one\n' }));
    return answer(done ? say({ role: 'assistant', content: 'FINISHED' }, null) + say({}, 'stop') : call('write', { path: path.join(project, 'two.txt'), filePath: path.join(project, 'two.txt'), content: 'two\n' }));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const provider = (id: string) => ({ name: id, package: '@opencode/ai/providers/openai-compatible', settings: { baseURL: `http://127.0.0.1:${port}/${id}/v1`, apiKey: 'synthetic' }, models: { 'work-free': { modelID: 'work-free', name: `${id} work`, capabilities: { tools: true, input: ['text'], output: ['text'] }, limit: { context: 200000, output: 4000 }, cost: [{ input: 0, output: 0, cache: { read: 0, write: 0 } }] } } });
  await writeFile(path.join(project, 'opencode.json'), JSON.stringify({ policies: ['one', 'two'].map((resource) => ({ action: 'provider.use', resource, effect: 'allow' })), providers: { one: provider('one'), two: provider('two') } }));

  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  repo.updatePreferences({ approvalLevel: 'serious' });
  // FreeAI is on, so OpenCode hears of it, without a key.
  repo.saveSetting(FREE_ON, { freeai: true });
  const workspaces = new WorkspaceService(repo);
  const ws = workspaces.select(project).activeId!;
  const connection = new OpenCodeConnection(async () => ({ installed: true, version: '2.0.32', compatible: true, executable: BIN! }), { providers: () => extraProviders(repo.setting(FREE_ON, {})) } as never);
  const agent = new AgentService(repo, workspaces, connection);
  const until = async (what: string, ok: () => unknown, ms = 40_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (ok()) return;
    throw Error(`Timed out waiting for ${what}: ${JSON.stringify({ state: agent.snapshot(ws).selected?.state, error: agent.snapshot(ws).selected?.error, asked: asked.map((a) => a.service) })}`);
  };
  try {
    const state = await agent.connect(ws);
    assert.equal(state.phase, 'ready', state.error);
    assert.ok(state.catalogue.providers.some((p) => p.id === 'freeai'), 'FreeAI is described to OpenCode');
    const session = await agent.create({ workspaceId: ws, projectId: null, providerId: 'one', modelId: 'work-free', agentId: 'build', title: 'Work', interfaceMode: 'work' } as never);
    const chatId = session.chatId;
    const limits = new WorkLimits(repo, {
      desktop: (async (op: string, input: any) => {
        if (op === 'agent.configure') return agent.configure(input);
        if (op === 'agent.resume') return agent.resume(input.workspaceId, input.id);
        if (op === 'agent.prompt') return agent.prompt(input.workspaceId, input.id, input.text, input.configuration, input.attachments);
        throw Error(`not expected: ${op}`);
      }) as never,
      applies: () => true,
      runtime: () => 'opencode',
      issue: (id) => agent.limitFor(id),
      busy: (id) => agent.busyFor(id),
      openCode: (id) => ({ workspaceId: ws, snapshot: agent.snapshot(ws, id) }),
      place: async () => assert.fail('its folder is open'),
      // Only the stand-ins: OpenCode offers free models of its own, also without a key.
      free: async (_id, allow) => agent.snapshot(ws).catalogue.models.filter((m) => ['one', 'two'].includes(m.providerId) && freeKind(m, [], repo.setting(FREE_ON, {})) && allow(`${m.providerId}/${m.id}`, false)).map((m) => ({ id: `${m.providerId}/${m.id}`, name: m.name })) as never,
      points: () => null,
      accounts: () => [], status: async () => ({ installed: false, signedIn: false, blocked: '', limits: [] }), known: () => ({ ready: false, reason: '' }), route: () => 'subscription',
      shares: () => true, share: () => {},
      holdsNotes: () => false,
      switchTo: async () => assert.fail('OpenCode stays the agent'),
      changed: () => {}, told: () => {},
    });
    limits.set(chatId, { choice: 'free', helpers: ['free'] });

    assert.equal(await agent.prompt(ws, session.id, 'Write both files.', undefined, []), true);
    const started = Date.now();
    await until('the limit', () => agent.limitFor(chatId));
    assert.ok(Date.now() - started < 30_000, 'OpenCode’s own waiting does not hold the user up');
    assert.equal(await readFile(path.join(project, 'one.txt'), 'utf8'), 'one\n');
    assert.equal(limits.takes(chatId), true);

    assert.equal(await limits.takeOver(chatId), true, limits.view(chatId).note);
    await until('the end of the work', () => existsSync(path.join(project, 'two.txt')) && agent.snapshot(ws).selected?.state === 'idle');
    const now = agent.snapshot(ws).selected!;
    assert.deepEqual([now.id, now.providerId, now.chatId], [session.id, 'two', chatId], 'the same session, another service');
    const last = asked.filter((a) => a.service === 'two').at(-1)!;
    assert.ok(last.text.includes('Write both files.') && last.text.includes(GO_ON));
    assert.ok(new FreeRests(repo).until('one/work-free'));
    assert.equal(agent.limitFor(chatId), null);
    assert.ok(repo.chat(chatId).messages.some((m) => /one work in OpenCode reached its limit\. two work in OpenCode goes on/.test(m.content)));

    // The limit of the first one is over: the user goes back to it, and it works again.
    over = true;
    await limits.goBack(chatId, false);
    assert.equal(agent.snapshot(ws).selected!.providerId, 'one');
    assert.equal(await agent.prompt(ws, session.id, 'Go on.', undefined, []), true, 'a used-up limit does not lock the model');
    await until('its answer', () => agent.snapshot(ws).selected?.state === 'idle' && agent.snapshot(ws).messages.at(-1)?.content.includes('FINISHED'));
    assert.equal(limits.view(chatId).back, null);
    await agent.configure({ workspaceId: ws, id: session.id, providerId: 'two', modelId: 'work-free', agentId: 'build', variantId: null } as never);

    // Switched off: this conversation has the model, and still nothing is sent.
    const before = asked.length;
    repo.saveSetting(FREE_ON, { two: false });
    agent.touch();
    await assert.rejects(async () => {
      if (!(await agent.prompt(ws, session.id, 'More.', undefined, []))) throw Error(agent.snapshot(ws).selected?.error || agent.snapshot(ws).error);
    }, /switched .* off/i);
    await new Promise((r) => setTimeout(r, 1500));
    assert.equal(asked.length, before);
  } finally {
    await agent.disconnect().catch(() => {});
    repo.close();
    server.close();
    server.closeAllConnections();
  }
});
