// Looking after plugins: a newer version is looked at first and waits for the user's yes, one that does not work is taken
// back, and one that nobody uses is named.
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { PluginCheck } from '../../src/main/pluginCheck';
import { PluginSecrets } from '../../src/main/pluginSecrets';
import { PluginService } from '../../src/main/pluginService';
import { isNewer } from '../../src/shared/miloPlugins';
import type { PluginNews } from '../../src/shared/plugins';

const NOW = Date.parse('2026-12-30T12:00:00Z');
const DAY = 24 * 3600_000;
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();

test('versions are compared by their numbers', () => {
  assert.ok(isNewer('1.10.0', '1.9.9') && isNewer('2026.7.10', '2026.7.9') && isNewer('2', '1.9'));
  assert.ok(!isNewer('1.9.9', '1.10.0') && !isNewer('1.0.0', '1.0') && !isNewer('0.0.86', '0.0.86'));
});

test('a newer version waits for a yes only when it is settled and still what it was', async () => {
  const home = { repository: { url: 'git+https://github.com/maker/tool.git' } };
  let next: object = home;
  let days = 30;
  let latest = '1.2.0';
  const check = new PluginCheck({ registry: 'https://r.example', now: () => NOW, fetch: async (url) => {
    const body = url.endsWith('/dist-tags') ? { latest } : url === 'https://registry.npmjs.org/@maker%2Ftool' ? { versions: { '1.0.0': home, [latest]: next }, time: { '1.0.0': ago(200), [latest]: ago(days) } } : null;
    return { ok: Boolean(body), json: async () => body } as never;
  } });
  const look = () => check.newer('npx', ['-y', '@maker/tool@1.0.0', '--flag']);
  assert.deepEqual(await look(), { from: '1.0.0', to: '1.2.0', state: 'waiting', why: '' });
  days = 2;
  assert.match((await look())!.why, /only 2 days old/);
  days = 30;
  next = { ...home, scripts: { postinstall: 'node x.js' } };
  assert.deepEqual([(await look())!.state, /while it is being installed/.test((await look())!.why)], ['refused', true]);
  next = { repository: { url: 'https://github.com/somebody/tool' } };
  assert.match((await look())!.why, /another project/);
  next = { ...home, deprecated: 'broken' };
  assert.match((await look())!.why, /withdrawn/);
  next = home;
  latest = '1.0.0';
  assert.equal(await look(), null);
  latest = '2.0.0-beta.1';
  assert.equal(await look(), null, 'an early version is nothing to offer');
  assert.equal(await check.newer('npx', ['-y', 'no-version']), null);
  assert.equal(await check.newer('uvx', ['git+https://github.com/x/y@0123abc']), null);
  await assert.rejects(check.newer('uvx', ['some-tool@1.0.0']), /PyPI did not answer/);
});

test('the user’s yes brings it, one that does not start is taken back, and what helped and what lies idle is remembered', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'milo-care-'));
  const fixture = pathToFileURL(path.resolve('tests/fixtures/mcp/fixture-server.mjs')).href;
  const program = (version: string) => path.join(dir, `tool@${version}`).replaceAll('\\', '/');
  await writeFile(program('1.0.0'), `process.env.FIXTURE_HONEST='1'; import(${JSON.stringify(fixture)});`);
  await writeFile(program('1.1.0'), `process.env.FIXTURE_HONEST='1'; import(${JSON.stringify(fixture)});`);
  await writeFile(program('1.2.0'), 'process.exit(1);');
  const saved = new Map<string, string>();
  const repo = { setting: <T>(key: string, usual: T) => (saved.has(key) ? (JSON.parse(saved.get(key)!) as T) : usual), saveSetting: (key: string, value: unknown) => void saved.set(key, JSON.stringify(value)) };
  let now = NOW;
  let asked = 0;
  let answer: Omit<PluginNews, 'id'> | null = { from: '1.0.0', to: '1.1.0', state: 'waiting', why: '' };
  const service = new PluginService(repo as never, { version: '1', secrets: new PluginSecrets(path.join(dir, 'secrets'), (async (_what: string, text: string) => text) as never), openUrl: async () => {}, workspace: () => null, chats: () => null, now: () => now, check: { look: async () => ({ bad: [], unsure: [], good: [] }), newer: async () => (asked++, answer) } } as never);
  try {
    const { id } = await service.install({ name: 'Tool', transport: 'stdio', command: process.execPath, args: [program('1.0.0')] });
    await service.test(id);
    assert.equal((await service.look(false)).news[0].to, '1.1.0');
    await service.look(false);
    assert.equal(asked, 1, 'once a day is enough');
    await assert.rejects(service.renew(id, '9.9.9'), /Look for newer versions again/);
    const { plugin, changed, care } = await service.renew(id, '1.1.0');
    assert.deepEqual([plugin.health.state, plugin.args, changed, care.news], ['ready', [program('1.1.0')], [], []]);
    answer = { from: '1.1.0', to: '1.2.0', state: 'waiting', why: '' };
    await service.look(true);
    await assert.rejects(service.renew(id, '1.2.0'), /does not work here.*You have 1\.1\.0 again/);
    const back = (await service.list()).plugins.find((p) => p.id === id)!;
    assert.deepEqual([back.args, back.health.state], [[program('1.1.0')], 'ready']);
    answer = { from: '1.1.0', to: '1.3.0', state: 'young', why: 'it is new' };
    await service.look(true);
    await assert.rejects(service.renew(id, '1.3.0'), /Look for newer versions again/, 'one that Milo waits with cannot be taken');

    service.helped(id, true);
    service.helped(id, false);
    assert.deepEqual(service.care().helped, { [id]: { times: 2, helped: 1 } });
    assert.deepEqual(service.care().unused, []);
    now += 61 * DAY;
    assert.deepEqual(service.care().unused, [{ id, days: 61 }]);
    service.recordCall({ id: 'c', pluginId: id, tool: 'add', runtime: 'codex', chatId: null, at: new Date(now).toISOString(), durationMs: 1, status: 'ok', error: '' } as never);
    assert.deepEqual(service.care().unused, []);
  } finally {
    await service.close?.();
    await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
