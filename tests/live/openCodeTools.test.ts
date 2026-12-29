/**
 * Plugins, search approvals and the conversation record with the real OpenCode program against a
 * stand-in AI service on 127.0.0.1: no account, no paid model.
 *
 *   MILO_OPENCODE_BIN=… node --import tsx --test tests/live/openCodeTools.test.ts
 */
import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AttachmentService } from '../../src/main/attachments';
import { AgentService } from '../../src/main/agentService';
import { Repository } from '../../src/main/database';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { PluginSecrets } from '../../src/main/pluginSecrets';
import { PluginService } from '../../src/main/pluginService';
import { WorkspaceService } from '../../src/main/workspace';

const BIN = process.env.MILO_OPENCODE_BIN;
type Step = { name: string; args: Record<string, unknown> };

test('real OpenCode: plugin tools ask, searches can be approved, only Milo’s record is readable outside', { skip: BIN ? false : 'set MILO_OPENCODE_BIN', timeout: 170_000 }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-oc-tools-'));
  const project = path.join(root, 'project');
  const records = path.join(root, 'records');
  await Promise.all([mkdir(project), mkdir(records)]);
  await writeFile(path.join(project, 'a.txt'), 'needle in the project\n');
  await writeFile(path.join(records, 'record.md'), 'THE WHOLE CONVERSATION\n');
  await writeFile(path.join(root, 'private.txt'), 'PRIVATE\n');
  const log = path.join(root, 'calls.log');

  const bodies: any[] = [];
  let plan: Step[] = [];
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw || '{}');
    const chunk = (delta: object, finish_reason: string | null) => `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    const main = Boolean(body.tools?.length); // the title request has no tools
    if (main) bodies.push(body);
    const step = main ? plan.shift() : undefined;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    if (step) res.write(chunk({ role: 'assistant', tool_calls: [{ index: 0, id: `call-${bodies.length}`, type: 'function', function: { name: step.name, arguments: JSON.stringify(step.args) } }] }, null) + chunk({}, 'tool_calls'));
    else res.write(chunk({ role: 'assistant', content: 'FINISHED' }, null) + chunk({}, 'stop'));
    res.end('data: [DONE]\n\n');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  await writeFile(path.join(project, 'opencode.json'), JSON.stringify({
    policies: [{ action: 'provider.use', resource: 'milo-fixture', effect: 'allow' }],
    providers: { 'milo-fixture': { name: 'Fixture', package: '@opencode/ai/providers/openai-compatible', settings: { baseURL: `http://127.0.0.1:${port}/v1`, apiKey: 'synthetic' }, models: { m: { modelID: 'm', name: 'M', capabilities: { tools: true, input: ['text'], output: ['text'] }, limit: { context: 200000, output: 512 } } } } },
  }));

  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const workspaces = new WorkspaceService(repo);
  const id = workspaces.select(project).activeId!;
  const plain = { encrypt: async (v: string) => Buffer.from(v), decrypt: async (b: Buffer) => b.toString(), valid: () => true };
  const plugins = new PluginService(repo, {
    secrets: new PluginSecrets(path.join(root, 'secrets'), plain),
    workspace: () => ({ id, name: 'project', path: project }),
    baseEnv: () => ({ PATH: process.env.PATH || '', FIXTURE_LOG: log }),
    timeoutMs: 20_000,
  });
  const connection = new OpenCodeConnection(async () => ({ installed: true, version: '2.0.32', compatible: true, executable: BIN! }));
  const attachments = new AttachmentService(repo, path.join(root, 'attachments'));
  const agent = new AgentService(repo, workspaces, connection, undefined, undefined, attachments, () => plugins);
  const calls = () => (existsSync(log) ? readFileSync(log, 'utf8') : '');
  const until = async <T>(what: string, find: () => T | undefined | false | null): Promise<T> => {
    for (const end = Date.now() + 25_000; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) {
      await agent.reconcile(true);
      const found = find();
      if (found) return found;
    }
    throw Error(`Timed out waiting for ${what}: ${JSON.stringify({ state: agent.snapshot(id).selected?.state, error: agent.snapshot(id).selected?.error, permissions: agent.snapshot(id).permissions })}`);
  };
  const waiting = () => until('a request', () => agent.snapshot(id).permissions[0]);
  try {
    const plugin = await plugins.install({ name: 'Notes', transport: 'stdio', command: 'node', args: [path.resolve('tests/fixtures/mcp/fixture-server.mjs'), 'stdio'], env: [{ name: 'FIXTURE_LOG', secret: false, value: log }], runtimes: { opencode: true } });
    await plugins.test(plugin.id);
    const tool = (name: string) => `${PluginService.serverName(plugin.id)}_${name}`;
    const state = await agent.connect(id, { providerId: 'milo-fixture', modelId: 'm' });
    assert.equal(state.phase, 'ready', state.error);
    const session = await agent.create({ workspaceId: id, projectId: null, providerId: 'milo-fixture', modelId: 'm', agentId: 'build', title: 'Tools' });
    const send = async (steps: Step[], files: string[] = []) => {
      plan = [...steps];
      const from = bodies.length;
      assert.equal(await agent.prompt(id, session.id, 'MILO_TURN', undefined, files), true);
      return { offered: () => (bodies[from]?.tools || []).map((t: any) => t.function.name) as string[] };
    };
    const finished = () => until('the end of the turn', () => plan.length === 0 && agent.snapshot(id).selected?.state === 'idle');
    const answers = () => JSON.stringify(bodies.at(-1).messages.filter((m: any) => m.role === 'tool'));

    // A plugin call waits for the user, under the plugin's name, even at the most relaxed level.
    repo.updatePreferences({ approvalLevel: 'serious' });
    let turn = await send([{ name: tool('echo'), args: { text: 'hello', api_key: 'hide-me' } }]);
    let card = await waiting();
    assert.ok(turn.offered().includes(tool('echo')));
    assert.equal(card.action, 'Notes: echo');
    assert.equal(card.blocked, false);
    assert.equal(card.remember, false);
    assert.match(card.resources[0], /hello/);
    assert.doesNotMatch(card.resources[0], /hide-me/);
    assert.doesNotMatch(calls(), /echo/, 'nothing ran before the approval');
    await agent.permission(id, session.id, card.id, 'once');
    await finished();
    assert.match(calls(), /echo hello/);
    assert.match(answers(), /echo: hello/);
    assert.ok(agent.snapshot(id).messages.some((m) => (m.toolEvents as { name: string }[]).some((t) => t.name === 'Notes · echo')));
    assert.deepEqual(plugins.calls({ pluginId: plugin.id }).map((c) => [c.runtime, c.tool, c.status]), [['opencode', 'echo', 'ok']]);

    // Denied: it never runs.
    await send([{ name: tool('write_note'), args: { text: 'no' } }]);
    card = await waiting();
    await agent.permission(id, session.id, card.id, 'reject');
    await until('the end after a denial', () => !['running', 'permission'].includes(agent.snapshot(id).selected!.state));
    assert.doesNotMatch(calls(), /write_note/);
    plan = [];

    // Searches without a folder (OpenCode 2.0.32 cannot list these) still show a card and go on.
    repo.updatePreferences({ approvalLevel: 'ask' });
    await send([{ name: 'grep', args: { pattern: 'needle' } }]);
    card = await waiting();
    assert.equal(card.action, 'grep');
    await agent.permission(id, session.id, card.id, 'once');
    await finished();
    assert.match(answers(), /needle in the project/);

    // Milo's record of the conversation is readable without a card; its neighbours are not.
    const synced = repo.setting<string>(`chat.syncedAt/${session.chatId}/opencode`, '');
    assert.ok(synced);
    repo.saveSetting(`chat.readableFiles/${session.chatId}`, [path.join(records, 'record.md')]);
    await send([{ name: 'read', args: { path: path.join(records, 'record.md'), filePath: path.join(records, 'record.md') } }, { name: 'read', args: { path: path.join(root, 'private.txt'), filePath: path.join(root, 'private.txt') } }]);
    await finished();
    assert.match(answers(), /THE WHOLE CONVERSATION/);
    assert.doesNotMatch(answers(), /PRIVATE/);
    assert.ok(repo.setting<string>(`chat.syncedAt/${session.chatId}/opencode`, '') > synced, 'synchronized at the end of the turn');

    // Chat mode: only a tool the user confirmed as read-only.
    await plugins.update(plugin.id, { readOnlyTools: ['add'] });
    await agent.interfaceMode(id, session.id, 'chat');
    turn = await send([{ name: tool('add'), args: { a: 2, b: 3 } }, { name: tool('echo'), args: { text: 'chat' } }]);
    await finished();
    assert.deepEqual(turn.offered().filter((n) => n.startsWith('milo-')), [tool('add')]);
    assert.match(calls(), /add 2 3/);
    assert.doesNotMatch(calls(), /echo chat/);

    // Files in Chat mode, for a model that sees nothing: the words of a picture, and a long PDF that it searches itself.
    const [pdf, picture] = await attachments.importPaths(session.chatId, ['timetable.pdf', 'scan.png'].map((n) => path.resolve('tests/fixtures/files', n)));
    const copy = (await attachments.forAgent(session.chatId, [pdf.id])).files.find((x) => x.endsWith('text.md'))!;
    await send([{ name: 'read', args: { path: copy, filePath: copy, offset: 330 } }], [pdf.id, picture.id]);
    await finished();
    const asked = JSON.stringify(bodies.at(-1).messages);
    assert.match(asked, /14 March 2027/, 'the words in the picture');
    assert.match(asked, /It is long, so only its beginning stands here/);
    assert.match(answers(), /Course 299/, answers().slice(-600));

    // Off on the Plugins page: gone with the next message.
    await agent.interfaceMode(id, session.id, 'work');
    await plugins.update(plugin.id, { enabled: false });
    turn = await send([]);
    await finished();
    assert.ok(turn.offered().includes('read'));
    assert.deepEqual(turn.offered().filter((n) => n.startsWith('milo-')), []);
  } finally {
    await agent.disconnect().catch(() => {});
    await plugins.close();
    repo.close();
    server.closeAllConnections();
    server.close();
  }
});
