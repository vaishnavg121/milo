// Opt-in LIVE native-runtime plugin checks (MILO_LIVE_PLUGIN_RUNTIMES=1) on the REAL installed Codex
// and Cursor CLIs, with their existing sign-ins. One short prompt each. Milo's real adapters receive
// the fixture MCP server (stdio, local, harmless) exactly as PluginService builds it for a turn; the
// fixture logs every call it really served. Claude Code is not run here (standing rule: no Claude
// Code turns from inside a Claude Code session); its hand-off is covered by the stub-CLI tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { PluginSecrets } from '../../src/main/pluginSecrets';
import { PluginService } from '../../src/main/pluginService';
import { CodexAppServer, type CodexThreadEvents } from '../../src/main/codexAppServer';
import { CursorAcp, resolveCursorLaunch } from '../../src/main/cursorAcp';
import { findCli } from '../../src/main/cliDiscovery';

const live = process.env.MILO_LIVE_PLUGIN_RUNTIMES === '1';
const evidence = path.resolve('artifacts/v0.10.5-verification/live');
const fixture = path.resolve('tests/fixtures/mcp/fixture-server.mjs');
const fakeCrypto = { encrypt: async (v: string) => Buffer.from(`enc:${v}`), decrypt: async (b: Buffer) => b.toString().slice(4), valid: (b: Buffer) => b.toString().startsWith('enc:') };
const ASK = 'Call the echo tool of the MCP server named milo-fixture with the text "plugin-live-check", then reply with exactly what it returned. Do not do anything else.';

async function setup() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-plugin-runtimes-'));
  const project = path.join(root, 'project');
  mkdirSync(project);
  writeFileSync(path.join(project, 'README.md'), '# Disposable project\n');
  mkdirSync(evidence, { recursive: true });
  const log = path.join(root, 'fixture.log');
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const plugins = new PluginService(repo, {
    secrets: new PluginSecrets(path.join(root, 's'), fakeCrypto),
    workspace: () => ({ id: '00000000-0000-4000-8000-000000000002', name: 'project', path: project }),
    timeoutMs: 30000,
  });
  // The fixture writes its call log through FIXTURE_LOG, a non-secret variable of the plugin.
  const p = await plugins.install({ name: 'Fixture', transport: 'stdio', command: process.execPath, args: [fixture, 'stdio'], env: [{ name: 'FIXTURE_LOG', secret: false, value: log }] });
  await plugins.test(p.id);
  await plugins.update(p.id, { runtimes: { codex: true, cursor: true }, readOnlyTools: ['echo'] });
  return { root, project, log, repo, plugins, chat: repo.createChat('Plugin live').id };
}

test('LIVE: Codex and Cursor receive a Milo plugin through their own session interfaces and call it', { skip: !live, timeout: 900_000 }, async () => {
  const s = await setup();
  const results: Record<string, unknown> = {};
  try {
    // ---------------------------------------------------------------- Codex (thread config mcp_servers)
    const codexCli = await findCli('codex');
    if (codexCli.path && process.env.MILO_LIVE_SKIP_CODEX !== '1') {
      const work = await s.plugins.forRuntime(s.chat, 'codex', 'work');
      const server = new CodexAppServer(codexCli.path, { route: 'subscription' }, () => {}, undefined);
      const items: unknown[] = [];
      const approvals: unknown[] = [];
      let finish: (v: string) => void = () => {};
      const done = new Promise<string>((r) => (finish = r));
      const events: CodexThreadEvents = {
        notification: (method, params) => {
          if (method === 'item/completed' && params?.item?.type === 'mcpToolCall') items.push({ server: params.item.server, tool: params.item.tool, status: params.item.status, result: JSON.stringify(params.item.result || params.item.error || '').slice(0, 300) });
          if (method === 'turn/completed') finish(String(params?.turn?.status));
        },
        // Milo's approval for a plugin tool: accepted here (the tool is the fixture's read-only echo).
        approval: async (request) => {
          approvals.push({ kind: request.kind, keys: Object.keys(request.params || {}).slice(0, 12), server: request.params?.serverName || request.params?.server || null });
          return request.kind === 'tool' ? 'accept' : 'decline';
        },
      };
      try {
        const account = await server.start();
        const thread = await server.startThread(s.project, 'chat', null, events, work.codex);
        await server.startTurn(thread, ASK, 'chat', null, null);
        const status = await Promise.race([done, new Promise<string>((r) => setTimeout(() => r('timeout'), 240_000))]);
        results.codex = { signedIn: account.signedIn, status, mcpToolCalls: items, approvals, servedByFixture: existsSync(s.log) ? readFileSync(s.log, 'utf8').split('\n').filter((l) => / echo /.test(l)) : [] };
      } catch (e) {
        results.codex = { error: String((e as Error).message).slice(0, 300) };
      } finally {
        server.close();
      }
    } else results.codex = { skipped: 'Codex CLI not installed' };

    // ---------------------------------------------------------------- Cursor (ACP session/new mcpServers)
    const cursorCli = await findCli('cursor');
    const launch = cursorCli.path ? await resolveCursorLaunch(path.dirname(cursorCli.path)) : null;
    if (launch) {
      const acpServers = (await s.plugins.forRuntime(s.chat, 'cursor', 'work')).acp;
      const acp = new CursorAcp(launch, { route: 'subscription' }, () => {});
      const updates: string[] = [];
      const permissions: unknown[] = [];
      try {
        await acp.start();
        const session = await acp.newSession(s.project, {
          update: (u) => {
            const kind = String(u?.sessionUpdate || '');
            if (/tool_call/.test(kind)) updates.push(JSON.stringify({ kind, title: u.title, status: u.status }).slice(0, 300));
          },
          permission: async (params) => {
            permissions.push({ title: params?.toolCall?.title, kind: params?.toolCall?.kind });
            return params?.options?.find((o: { kind: string }) => o.kind === 'allow_once')?.optionId || null;
          },
        }, acpServers);
        await acp.setOption(session.sessionId, 'mode', process.env.MILO_LIVE_CURSOR_MODE || 'ask').catch(() => {});
        const before = existsSync(s.log) ? readFileSync(s.log, 'utf8').split('\n').filter((l) => / echo /.test(l)).length : 0;
        const stop = await Promise.race([acp.prompt(session.sessionId, ASK), new Promise<string>((r) => setTimeout(() => r('timeout'), 240_000))]);
        const served = existsSync(s.log) ? readFileSync(s.log, 'utf8').split('\n').filter((l) => / echo /.test(l)) : [];
        results.cursor = { stop, mcpServersSent: acpServers.map((a) => a.name), toolUpdates: updates.slice(-6), permissions, servedByFixture: served.slice(before) };
      } catch (e) {
        results.cursor = { error: String((e as Error).message).slice(0, 300) };
      } finally {
        acp.close('done');
      }
    } else results.cursor = { skipped: 'Cursor CLI not installed' };

    writeFileSync(path.join(evidence, process.env.MILO_LIVE_CURSOR_MODE ? `plugin-runtimes-live-cursor-${process.env.MILO_LIVE_CURSOR_MODE}.json` : 'plugin-runtimes-live.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
    const codexServed = (results.codex as { servedByFixture?: string[] })?.servedByFixture?.length || 0;
    const cursorServed = (results.cursor as { servedByFixture?: string[] })?.servedByFixture?.length || 0;
    assert.ok(codexServed + cursorServed > 0, 'at least one real runtime called the Milo plugin');
  } finally {
    await s.plugins.close();
    s.repo.close();
    await rm(s.root, { recursive: true, force: true }).catch(() => {});
  }
});
