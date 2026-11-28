// Opt-in LIVE plugin checks (MILO_LIVE_PLUGINS=1), run with --dns-result-order=ipv4first (Node's
// own fetch; the app uses Electron's network stack). Real public MCP servers that need no account,
// through Milo's PluginService: install from the catalog, connect, discover, one harmless read-only
// call each. Evidence: artifacts/v0.10.5-verification/live/plugins-live.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { PluginSecrets } from '../../src/main/pluginSecrets';
import { PluginService } from '../../src/main/pluginService';
import { PLUGIN_CATALOG } from '../../src/shared/pluginCatalog';

const live = process.env.MILO_LIVE_PLUGINS === '1';
const evidence = path.resolve('artifacts/v0.10.5-verification/live');
const fakeCrypto = { encrypt: async (v: string) => Buffer.from(`enc:${v}`), decrypt: async (b: Buffer) => b.toString().slice(4), valid: (b: Buffer) => b.toString().startsWith('enc:') };

const CHECKS: { id: string; tool: string; args: Record<string, unknown>; expect: RegExp }[] = [
  { id: 'microsoft-learn', tool: 'microsoft_docs_search', args: { query: 'Electron WebView2 vs Chromium' }, expect: /./ },
  { id: 'context7', tool: 'resolve-library-id', args: { libraryName: 'react', query: 'react hooks' }, expect: /react/i },
  { id: 'deepwiki', tool: 'read_wiki_structure', args: { repoName: 'modelcontextprotocol/typescript-sdk' }, expect: /./ },
  { id: 'cloudflare-docs', tool: 'search_cloudflare_documentation', args: { query: 'Workers KV limits' }, expect: /./ },
];

test('LIVE plugins: public MCP servers through Milo (catalog → connect → discover → one read-only call)', { skip: !live, timeout: 300_000 }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-plugins-live-'));
  mkdirSync(evidence, { recursive: true });
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const service = new PluginService(repo, { secrets: new PluginSecrets(path.join(root, 's'), fakeCrypto), workspace: () => null, timeoutMs: 45000 });
  const results: unknown[] = [];
  try {
    for (const c of CHECKS) {
      const entry = PLUGIN_CATALOG.find((e) => e.id === c.id)!;
      const started = Date.now();
      const p = await service.install({ name: entry.name, transport: entry.install.transport, url: entry.install.url, headers: (entry.install.headers || []).map((h) => ({ name: h.name, secret: h.secret })), catalogId: entry.id });
      const t = await service.test(p.id);
      let call: { ok: boolean; ms: number; preview: string; error?: string } | null = null;
      if (t.health.state === 'ready' && t.discovery?.tools.some((x) => x.name === c.tool)) {
        await service.update(p.id, { readOnlyTools: [c.tool] });
        try {
          const r = await service.call(p.id, c.tool, c.args);
          const text = (r.content as { type: string; text?: string }[]).filter((x) => x.type === 'text').map((x) => x.text).join('\n');
          call = { ok: !r.isError && c.expect.test(text), ms: r.durationMs, preview: text.slice(0, 200) };
        } catch (e) {
          call = { ok: false, ms: 0, preview: '', error: String((e as Error).message).slice(0, 200) };
        }
      }
      results.push({ id: c.id, state: t.health.state, error: t.health.error, server: t.discovery ? `${t.discovery.serverName} ${t.discovery.serverVersion}` : null, protocol: t.discovery?.protocolVersion, tools: t.discovery?.tools.map((x) => x.name), connectMs: t.discovery?.latencyMs, totalMs: Date.now() - started, call });
    }
    writeFileSync(path.join(evidence, 'plugins-live.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
    const ok = results.filter((r) => (r as { call: { ok: boolean } | null }).call?.ok);
    assert.ok(ok.length >= 3, `at least three public servers answered (${ok.length})`);
  } finally {
    await service.close();
    repo.close();
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});
