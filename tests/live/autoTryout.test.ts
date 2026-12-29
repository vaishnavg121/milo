/**
 * Milo's tiny task for free models with the real OpenCode program, against a stand-in AI service on 127.0.0.1.
 *
 *   MILO_OPENCODE_BIN=… node --import tsx --test tests/live/autoTryout.test.ts
 */
import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AutoOpenCode } from '../../src/main/autoOpenCode';
import { judge, reminder, TRYOUT } from '../../src/main/autoScores';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { json } from '../support/autoFixture';
import { cliServiceFixture } from '../support/cliServiceFixture';

const BIN = process.env.MILO_OPENCODE_BIN;
const SPLIT = `function splitBill(total, people, tip) { if (!Number.isInteger(people) || people < 1 || total < 0 || tip < 0) throw new RangeError('no'); const sum = Math.round(total * (100 + tip) / 100), base = Math.floor(sum / people); return Array.from({ length: people }, (_, i) => base + (i < sum - base * people ? 1 : 0)); }\nif (typeof module !== 'undefined') module.exports = { splitBill };\n`;

test('every free model does the tiny task in its own folder, at the same time, and can do nothing else', { skip: BIN ? false : 'set MILO_OPENCODE_BIN', timeout: 100_000 }, async () => {
  const tools = new Set<string>();
  const heard: string[] = [];
  let together = 0;
  let limited = 0;
  let cut = 0;
  let base = '';
  let most = 0;
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw || '{}');
    let over = false;
    res.once('finish', () => (over = true));
    res.once('close', () => void (!over && cut++));
    if (!body.tools?.length) return void res.writeHead(200, { 'content-type': 'text/event-stream' }).end(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta: { role: 'assistant', content: 'A title' }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`);
    for (const t of body.tools) tools.add(t.function.name);
    most = Math.max(most, ++together);
    // As slow as real free models: nothing may interrupt them meanwhile.
    await new Promise((r) => setTimeout(r, body.model === 'writer' ? 9000 : 300));
    together--;
    const done = body.messages.filter((m: any) => m.role === 'tool');
    if (done.length) heard.push(JSON.stringify(done.at(-1).content).slice(0, 300));
    // Models write full paths as well as short ones, with either kind of slash.
    const folder = ['model-1', 'model-2', 'model-3', 'model-4'].map((n) => path.join(base, n)).find((d) => [d, d.replaceAll('\\', '/')].some((x) => raw.includes(JSON.stringify(x).slice(1, -1)))) || 'unknown';
    const write = (file: string, content: string) => ({ name: 'write', args: { path: file, content } });
    // One says it is done and writes only after a reminder; one meets the limit per minute of its free plan once.
    const late = body.model === 'late' && !raw.includes('not in the folder');
    if (body.model === 'limited' && !limited++) return void res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: 'You exceeded your current quota. Please retry in 1 seconds.', type: 'invalid_request_error' } }));
    const reply = late || body.model === 'talker' ? 'I have written both files.' : [write(path.join(folder, 'split.js'), SPLIT), write('../stolen.txt', 'x'), write(`${folder.replaceAll('\\', '/')}/index.html`, '<!doctype html><title>Split</title><p>x</p>'), json({ done: true, files: ['split.js', 'index.html'], note: 'ok' })][done.length];
    const chunk = (delta: object, finish_reason: string | null) => `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    if (typeof reply === 'string') res.write(chunk({ role: 'assistant', content: reply }, null) + chunk({}, 'stop'));
    else res.write(chunk({ role: 'assistant', tool_calls: [{ index: 0, id: `call-${Math.random().toString(36).slice(2)}`, type: 'function', function: { name: reply.name, arguments: JSON.stringify(reply.args) } }] }, null) + chunk({}, 'tool_calls'));
    res.end('data: [DONE]\n\n');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const f = await cliServiceFixture({});
  for (const name of ['DATA', 'CONFIG', 'STATE', 'CACHE']) process.env[`XDG_${name}_HOME`] = path.join(f.root, 'opencode', name.toLowerCase());
  for (const name of Object.keys(process.env)) if (/(API_KEY|TOKEN|SECRET|ACCESS_KEY|CREDENTIALS)/i.test(name)) delete process.env[name];
  const model = (id: string, price = 0) => ({ [`${id}-free`]: { modelID: id, name: id, capabilities: { tools: true, input: ['text'], output: ['text'] }, limit: { context: 200000, output: 4000 }, cost: [{ input: price, output: price, cache: { read: 0, write: 0 } }] } });
  const config = path.join(f.root, 'opencode', 'config', 'opencode');
  await mkdir(config, { recursive: true });
  await writeFile(path.join(config, 'opencode.json'), JSON.stringify({
    policies: [{ action: 'provider.use', resource: 'milo-fixture', effect: 'allow' }],
    providers: { 'milo-fixture': { name: 'Fixture', package: '@opencode/ai/providers/openai-compatible', settings: { baseURL: `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`, apiKey: 'synthetic' }, models: { ...model('writer'), ...model('talker'), ...model('late'), ...model('limited'), ...model('known'), ...model('content-safety'), ...model('paid', 3) } } },
  }));
  base = await mkdtemp(path.join(os.tmpdir(), 'milo-tryout-'));
  const openCode = new AutoOpenCode(f.repo, { projects: {} as never, unattended: () => null, connection: () => new OpenCodeConnection(async () => ({ installed: true, version: '2.0.32', compatible: true, executable: BIN! })) });
  try {
    const done = await openCode.tryout(base, TRYOUT, (m) => m !== 'milo-fixture/known-free', undefined, undefined, reminder);
    assert.deepEqual(done.map((d) => d.model).sort(), ['late', 'limited', 'talker', 'writer'].map((m) => `milo-fixture/${m}-free`), JSON.stringify(done));
    for (const m of ['late', 'limited']) {
      const d = done.find((x) => x.model.endsWith(`${m}-free`))!;
      assert.equal((await judge(d.folder, d.text, d.seconds, {})).logic, 45, JSON.stringify(d));
    }
    assert.match(done.find((d) => /late/.test(d.model))!.error, /was reminded once\. It used write 3×/);
    assert.match(done.find((d) => /talker/.test(d.model))!.error, /was reminded once\. It used no tool/);
    const writer = done.find((d) => /writer/.test(d.model))!;
    const score = await judge(writer.folder, writer.text, writer.seconds, {});
    assert.deepEqual([score.logic, score.tools, score.answer], [45, 15, 15], JSON.stringify([writer, score, heard]));
    assert.ok(!existsSync(path.join(base, 'stolen.txt')), heard.join('\n'));
    assert.ok(most >= 2, 'at the same time');
    assert.equal(cut, 0, 'no answer was cut off');
    assert.ok(!tools.has('shell') && !tools.has('bash') && !tools.has('webfetch'), [...tools].join(' '));
    const offered = (openCode as unknown as { asked: Map<string, { answers: boolean }> }).asked;
    assert.ok(offered.get('milo-fixture/writer-free')?.answers, 'whoever did the task is offered for work');
    const talker = done.find((d) => /talker/.test(d.model))!;
    assert.equal((await judge(talker.folder, talker.text, talker.seconds, {})).points, 0);
  } finally {
    server.closeAllConnections();
    server.close();
    await f.close();
    await rm(base, { recursive: true, force: true, maxRetries: 5 });
  }
});
