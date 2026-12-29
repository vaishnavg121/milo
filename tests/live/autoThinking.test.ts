/**
 * Free models that think for long, with the real OpenCode program and a stand-in AI service on 127.0.0.1: thinking
 * counts as work but not for ever, a silent model is given up soon, and one that only repeats itself is told so once.
 *
 *   MILO_OPENCODE_BIN=… node --import tsx --test tests/live/autoThinking.test.ts
 */
import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AutoOpenCode } from '../../src/main/autoOpenCode';
import { ExecutionLeases } from '../../src/main/executionLeases';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { cliServiceFixture } from '../support/cliServiceFixture';

const BIN = process.env.MILO_OPENCODE_BIN;

test('thinking is work, silence is not, and a model that repeats itself gets one word', { skip: BIN ? false : 'set MILO_OPENCODE_BIN', timeout: 110_000 }, async () => {
  let told = 0;
  const offered = new Set<string>();
  const bare: string[] = [];
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw || '{}');
    const say = (delta: object, finish: string | null) => `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
    const end = (text: string) => void res.end(`${say({ role: 'assistant', content: text }, null)}${say({}, 'stop')}data: [DONE]\n\n`);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const names = (body.tools || []).map((t: { function: { name: string } }) => t.function.name);
    if (/You tried the same thing/.test(raw)) return told++, bare.push(names.join()), end('THE PLAN');
    if (/you have no tools in this turn/.test(raw) && body.model === 'empty') return bare.push(names.join()), end('THE PLAN');
    if (!names.length) return end('A title');
    for (const t of body.tools) offered.add(t.function.name);
    if (body.model === 'mute') return void res.flushHeaders();
    if (body.model === 'circle') {
      return void res.end(`${say({ role: 'assistant', tool_calls: [{ index: 0, id: `call-${Math.random().toString(36).slice(2)}`, type: 'function', function: { name: 'glob', arguments: '{"pattern":"*"}' } }] }, null)}${say({}, 'tool_calls')}data: [DONE]\n\n`);
    }
    let left = body.model === 'thinker' ? 30 : Infinity;
    const timer = setInterval(() => {
      if (left-- > 0) return void res.write(say({ role: 'assistant', reasoning_content: 'Hmm. ' }, null));
      clearInterval(timer);
      end('THE PLAN');
    }, 300);
    res.on('close', () => clearInterval(timer));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const f = await cliServiceFixture({});
  for (const name of ['DATA', 'CONFIG', 'STATE', 'CACHE']) process.env[`XDG_${name}_HOME`] = path.join(f.root, 'opencode', name.toLowerCase());
  for (const name of Object.keys(process.env)) if (/(API_KEY|TOKEN|SECRET|ACCESS_KEY|CREDENTIALS)/i.test(name)) delete process.env[name];
  const project = path.join(f.root, 'project');
  await mkdir(project);
  const models = Object.fromEntries(['thinker', 'endless', 'mute', 'circle', 'empty'].map((id) => [id, { modelID: id, name: id, capabilities: { tools: true, input: ['text'], output: ['text'] }, limit: { context: 200000, output: 4000 }, cost: [{ input: 0, output: 0, cache: { read: 0, write: 0 } }] }]));
  const nothing = path.join(f.root, 'nothing');
  await mkdir(nothing);
  const settings = path.join(process.env.XDG_CONFIG_HOME!, 'opencode');
  await mkdir(settings, { recursive: true });
  let folder = project;
  await writeFile(path.join(project, 'readme.md'), 'x');
  await writeFile(path.join(settings, 'opencode.json'), JSON.stringify({ policies: [{ action: 'provider.use', resource: 'fixture', effect: 'allow' }], providers: { fixture: { name: 'Fixture', package: '@opencode/ai/providers/openai-compatible', settings: { baseURL: `http://127.0.0.1:${port}/v1`, apiKey: 'synthetic' }, models } } }));
  const openCode = new AutoOpenCode(f.repo, {
    projects: { get: () => ({ kind: 'folder', path: folder, available: true, name: 'project' }) } as never,
    leases: new ExecutionLeases(f.repo),
    unattended: () => ({ readOnly: true, folder: project, installs: false }) as never,
    connection: () => new OpenCodeConnection(async () => ({ installed: true, version: '2.0.32', compatible: true, executable: BIN! })),
    waits: { quiet: 4000, silent: 4000, lead: 4000, think: 14_000 },
  });
  const ask = async (model: string) => {
    const id = f.repo.createChat(model, null).id;
    f.repo.saveSetting(`cliRuntime.choice/${id}/opencode`, { model: `fixture/${model}` });
    const from = Date.now();
    const { outcome, text, issue } = await openCode.sendAndWait(id, 'Plan it.');
    return { outcome, text, why: issue?.message || '', seconds: (Date.now() - from) / 1000 };
  };
  try {
    const thinker = await ask('thinker');
    assert.deepEqual([thinker.outcome, thinker.text], ['complete', 'THE PLAN'], JSON.stringify(thinker));
    assert.ok(thinker.seconds > 8, 'it thought for longer than a silent model gets');
    const mute = await ask('mute');
    assert.match(mute.why, /did not answer any more/);
    assert.ok(mute.seconds < 14, `${mute.seconds}`);
    const endless = await ask('endless');
    assert.match(endless.why, /did not answer any more/);
    assert.ok(endless.seconds > 14 && endless.seconds < 30, `${endless.seconds}`);
    const circle = await ask('circle');
    assert.deepEqual([circle.outcome, told], ['complete', 1], JSON.stringify(circle));
    assert.match(circle.text, /THE PLAN$/);
    folder = nothing;
    const empty = await ask('empty');
    assert.deepEqual([empty.outcome, empty.text], ['complete', 'THE PLAN'], JSON.stringify(empty));
    assert.deepEqual([...new Set(bare)], [''], 'no tools in an empty folder, and none after it went in circles');
    // Who only reads does not see the tools that it may not use.
    assert.deepEqual([offered.has('read'), ['write', 'edit', 'patch', 'shell', 'bash'].filter((t) => offered.has(t))], [true, []], [...offered].join());
  } finally {
    await openCode.close();
    await f.close();
    server.close();
    server.closeAllConnections();
  }
});
