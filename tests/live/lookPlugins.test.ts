/**
 * The look-up plugins of Milo's catalog that need no account, for real and through Milo's gate, as a step of Milo mode
 * uses them. It asks public services two general questions and starts nothing on this computer.
 *
 *   MILO_LIVE_LOOK=1 node --import tsx --test tests/live/lookPlugins.test.ts
 */
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { Repository } from '../../src/main/database';
import { PluginSecrets } from '../../src/main/pluginSecrets';
import { PluginService } from '../../src/main/pluginService';
import type { PluginGrant } from '../../src/shared/miloPlugins';

const ASK: Record<string, [tool: string, args: Record<string, unknown>][]> = {
  context7: [['resolve-library-id', { query: 'useOptimistic hook', libraryName: 'react' }], ['query-docs', { libraryId: '/facebook/react', query: 'useOptimistic hook example' }]],
  deepwiki: [['read_wiki_structure', { repoName: 'facebook/react' }]],
  'microsoft-learn': [['microsoft_docs_search', { query: 'PowerShell Get-ChildItem recurse' }]],
};
test('look-up plugins answer through the gate', { skip: !process.env.MILO_LIVE_LOOK, timeout: 110_000 }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-look-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  let grant: PluginGrant | null = null;
  const refused: string[] = [];
  const plugins = new PluginService(repo, {
    secrets: new PluginSecrets(path.join(root, 'secrets'), { encrypt: async (v: string) => Buffer.from(v), decrypt: async (b: Buffer) => b.toString(), valid: () => true }),
    workspace: () => null,
    baseEnv: () => ({ PATH: process.env.PATH || '' }),
    grant: () => grant,
  });
  try {
    const wrong: string[] = [];
    for (const [id, uses] of Object.entries(ASK)) {
      const plan = await plugins.addFromCatalog(id);
      console.log(id, plan.state, plan.note, plan.version, plan.tools.map((t) => `${t.name}${t.asks ? ' (asks)' : ''}${t.blocked ? ` BLOCKED ${t.blocked}` : ''}`).join(', '));
      grant = { root, secret: true, plugins: [{ id: plan.id, print: plan.print, tools: plan.tools.filter((t) => !t.blocked) }], ask: () => 'asked', changed: (p, why) => void refused.push(`${p}: ${why}`), refused: (a, why) => void refused.push(`${a}: ${why}`) };
      const [server] = Object.values((await plugins.forRuntime('chat', 'codex', 'work', root)).codex) as { url: string }[];
      if (!server) { wrong.push(`${id}: not handed out`); continue; }
      const client = new Client({ name: 'agent', version: '1' });
      await client.connect(new StreamableHTTPClientTransport(new URL(server.url)));
      for (const [name, args] of uses) {
        const r = await client.callTool({ name, arguments: args });
        const text = r.content.map((c) => (c.type === 'text' ? c.text : '')).join('\n');
        console.log(' ', name, r.isError ? 'ERROR' : 'ok', text.length, text.slice(80, 260).replace(/\s+/g, ' '));
        if (r.isError || text.length < 200) wrong.push(`${id} ${name}: ${text.slice(0, 300)}`);
      }
      await client.close();
    }
    assert.deepEqual([wrong, refused], [[], []]);
  } finally {
    await plugins.close();
    repo.close();
  }
});
