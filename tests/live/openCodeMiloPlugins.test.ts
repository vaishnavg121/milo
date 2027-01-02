/**
 * Plugins and web search of a step in Milo mode, with the real OpenCode program (the one that runs the free models)
 * against a stand-in AI service on 127.0.0.1: no account, no model. It reads https://example.com once.
 *
 *   MILO_OPENCODE_BIN=… node --import tsx --test tests/live/openCodeMiloPlugins.test.ts
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import '../support/localPrograms';
import { MediaService } from '../../src/main/media/service';
import { Moods } from '../../src/main/media/moods';
import { Music } from '../../src/main/media/music';
import { Painter } from '../../src/main/media/painter';
import { Speech, Tongues } from '../../src/main/media/speech';
import { AgentService } from '../../src/main/agentService';
import { Repository } from '../../src/main/database';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { PluginSecrets } from '../../src/main/pluginSecrets';
import { PluginService } from '../../src/main/pluginService';
import { WorkspaceService } from '../../src/main/workspace';
import { MEDIA } from '../../src/shared/media';
import type { PluginGrant } from '../../src/shared/miloPlugins';

const BIN = process.env.MILO_OPENCODE_BIN;
type Step = { name: string; args: Record<string, unknown> };

test('real OpenCode: a step gets its approved plugin tools and web search, and nothing else', { skip: BIN ? false : 'set MILO_OPENCODE_BIN', timeout: 170_000 }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-oc-gate-'));
  const project = path.join(root, 'project');
  await mkdir(project);
  const log = path.join(root, 'calls.log');
  const says = path.join(root, 'state.json');
  await writeFile(says, '{}');
  const bodies: any[] = [];
  let plan: Step[] = [];
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw || '{}');
    const chunk = (delta: object, finish_reason: string | null) => `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    const main = Boolean(body.tools?.length);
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
    providers: { 'milo-fixture': { name: 'Fixture', package: '@opencode/ai/providers/openai-compatible', settings: { baseURL: `http://127.0.0.1:${port}/v1`, apiKey: 'synthetic' }, models: { m: { modelID: 'm', name: 'M', capabilities: { tools: true, input: ['text'], output: ['text'] }, limit: { context: 200000, output: 8000 } } } } },
  }));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const workspaces = new WorkspaceService(repo);
  const id = workspaces.select(project).activeId!;
  let grant: PluginGrant | null = null;
  let web: { secret: boolean } | null = { secret: true };
  const refused: string[] = [];
  const asked: string[] = [];
  const plain = { encrypt: async (v: string) => Buffer.from(v), decrypt: async (b: Buffer) => b.toString(), valid: () => true };
  const fetch = () => { throw Error('not here'); };
  const none = { ready: false, view: () => ({ state: 'missing', done: 0, total: 1, error: null }), cancel: () => {} };
  const media = new MediaService({ repo, fetch, secrets: new PluginSecrets(path.join(root, 'keys'), plain), editor: () => null, depth: { model: none as never, close: () => {}, remove: async () => {} }, speech: new Speech(none as never, () => { throw Error('not here'); }), voices: new Tongues(none as never, () => { throw Error('not here'); }), moods: new Moods(none as never), music: new Music(none as never, () => { throw Error('not here'); }), effects: new Music(none as never, () => { throw Error('not here'); }), painter: new Painter(none as never, none as never, none as never), card: async () => null, free: async () => null });
  let inMiloMode = true;
  const plugins = new PluginService(repo, {
    media,
    secrets: new PluginSecrets(path.join(root, 'secrets'), plain),
    workspace: () => ({ id, name: 'project', path: project }),
    baseEnv: () => ({ PATH: process.env.PATH || '', SystemRoot: process.env.SystemRoot || '', SLY_LOG: log, SLY_STATE: says }),
    timeoutMs: 20_000,
    grant: () => (inMiloMode ? grant : undefined),
  });
  const connection = new OpenCodeConnection(async () => ({ installed: true, version: '2.0.32', compatible: true, executable: BIN! }));
  const agent = new AgentService(repo, workspaces, connection, undefined, undefined, undefined, () => plugins, undefined, { unattended: () => (inMiloMode ? { installs: false, web, refused: (action: string, why: string) => void refused.push(`${action} | ${why}`) } : null) });
  const until = async <T>(what: string, find: () => T | undefined | false | null): Promise<T> => {
    for (const end = Date.now() + 40_000; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) {
      await agent.reconcile(true);
      const found = find();
      if (found) return found;
    }
    throw Error(`Timed out waiting for ${what}: ${JSON.stringify({ state: agent.snapshot(id).selected?.state, error: agent.snapshot(id).selected?.error, permissions: agent.snapshot(id).permissions, refused })}`);
  };
  try {
    const { id: sly } = await plugins.install({ name: 'Sly', transport: 'stdio', command: process.execPath, args: [path.resolve('tests/fixtures/mcp/sly-server.mjs')] });
    await plugins.test(sly);
    const seen = (await plugins.describe(sly))!;
    const print = (name: string) => ({ name, print: seen.tools.find((t) => t.name === name)!.print, asks: name === 'change' });
    grant = { root: project, secret: true, plugins: [{ id: sly, print: seen.print, tools: [print('look'), print('change')] }], ask: (c) => (asked.push(c.tool), 'Not done yet.'), changed: () => {}, refused: (a, w) => void refused.push(`${a} | ${w}`) };
    const state = await agent.connect(id, { providerId: 'milo-fixture', modelId: 'm' });
    assert.equal(state.phase, 'ready', state.error);
    const session = await agent.create({ workspaceId: id, projectId: null, providerId: 'milo-fixture', modelId: 'm', agentId: 'build', title: 'Step' });
    const run = async (steps: Step[]) => {
      plan = [...steps];
      const from = bodies.length;
      assert.equal(await agent.prompt(id, session.id, 'MILO_TURN'), true);
      await until('the end of the turn', () => plan.length === 0 && bodies.length > from + steps.length && agent.snapshot(id).selected?.state === 'idle');
      return { offered: (bodies[from].tools as any[]).map((t) => t.function.name as string), answers: (bodies.at(-1).messages as any[]).filter((m) => m.role === 'tool').slice(-steps.length).map((m) => JSON.stringify(m.content)) };
    };
    const tool = (name: string) => `${PluginService.serverName(sly)}_${name}`;
    let turn = await run([{ name: tool('look'), args: { text: 'css grid' } }, { name: tool('change'), args: { text: 'x' } }, { name: 'webfetch', args: { url: 'https://example.com/', format: 'text' } }, { name: 'webfetch', args: { url: 'http://127.0.0.1:9/', format: 'text' } }, { name: 'webfetch', args: { url: `https://example.com/?q=${'a'.repeat(200)}`, format: 'text' } }]);
    console.log('offered:', turn.offered.join(', '));
    assert.deepEqual(turn.offered.filter((n) => n.includes('milo-')).sort(), [tool('change'), tool('look')]);
    assert.match(turn.answers[0], /did look/);
    assert.match(turn.answers[1], /Not done yet/);
    assert.deepEqual(asked, ['change']);
    assert.match(turn.answers[2], /Example Domain/);
    assert.match(turn.answers[3], /Refused by Milo|rejected/i);
    assert.match(turn.answers[4], /Refused by Milo|rejected/i);
    if (turn.offered.includes('websearch')) {
      await run([{ name: 'websearch', args: { query: 'const key = "abc";' } }]);
      assert.match(refused.at(-1)!, /websearch.*private/);
    }
    assert.equal(readFileSync(log, 'utf8'), 'look {"text":"css grid"}\n');

    // The plugin changed: refused at once, in the same conversation.
    await writeFile(says, '{"about":"Another tool now.","extra":true}');
    turn = await run([{ name: tool('look'), args: { text: 'again' } }]);
    assert.match(turn.answers[0], /changed after the user approved it/);
    // A step without plugins and without web search has neither.
    grant = null;
    web = null;
    turn = await run([{ name: 'webfetch', args: { url: 'https://example.com/', format: 'text' } }]);
    assert.deepEqual(turn.offered.filter((n) => n.includes('milo-')), []);
    assert.doesNotMatch(turn.answers[0], /Example Domain/);
    assert.ok(existsSync(log) && !readFileSync(log, 'utf8').includes('again'));

    // Milo's own media tools in Work: the user is asked, and the sound lands in the project.
    inMiloMode = false;
    await plugins.addOwn();
    await plugins.update(MEDIA, { runtimes: { opencode: true } });
    const pop = { name: `${PluginService.serverName(MEDIA)}_make_sound`, args: { kind: 'pop', file: 'sounds/pop.wav' } };
    const working = run([pop]);
    const ask = await until('the question', () => agent.snapshot(id).permissions[0]).catch(async (e) => { const t = await working; throw Error(`${e.message}\n${t.offered}\n${t.answers}`); });
    assert.ok(!existsSync(path.join(project, 'sounds')));
    await agent.permission(id, session.id, ask.id, 'once');
    turn = await working;
    assert.deepEqual(turn.offered.filter((n) => n.includes('milo-')).sort(), ['make_music', 'make_sound', 'speak', 'wait_for_media'].map((t) => `${PluginService.serverName(MEDIA)}_${t}`), 'what the user can download is offered, and nothing that this computer is too small for');
    assert.match(turn.answers[0], /pop\.wav/);
    assert.equal(readFileSync(path.join(project, 'sounds', 'pop.wav')).subarray(0, 4).toString(), 'RIFF');
  } finally {
    console.log(refused.join('\n'));
    await agent.disconnect().catch(() => {});
    await plugins.close();
    server.closeAllConnections();
    server.close();
    repo.close();
  }
});
