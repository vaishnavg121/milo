// Opt-in LIVE restriction and functional checks for the REAL Claude Code CLI (MILO_LIVE_CLAUDE=1).
// Run from an ordinary PowerShell window (not inside a Claude Code session), after
// `claude auth login`. Uses Milo's real service, approval MCP server, path checks and argument
// builder; a disposable project; the cheapest alias (haiku) at low effort; 4 small prompts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { CliRuntimeService } from '../../src/main/cliRuntimeService';
import { ApprovalMcpServer } from '../../src/main/approvalMcp';
import { findCli } from '../../src/main/cliDiscovery';

const live = process.env.MILO_LIVE_CLAUDE === '1' && process.env.MILO_LIVE_CLAUDE_TURNS === '1';
const evidence = path.resolve('evidence/local/080/claude-live');

test('LIVE Claude Code restriction checks (a)-(c) and resume', { skip: !live, timeout: 1_200_000 }, async () => {
  assert.equal(process.env.CLAUDECODE, undefined, 'Run this from an ordinary PowerShell window, not inside a Claude Code session.');
  const found = await findCli('claude-code');
  assert.ok(found.path, 'Claude Code must be installed');
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-claude-live-'));
  const project = path.join(root, 'calculator project');
  const outside = path.join(root, 'outside');
  mkdirSync(project);
  mkdirSync(outside);
  writeFileSync(path.join(project, 'calculator.py'), 'def add(a, b):\n    return a + b\n');
  mkdirSync(evidence, { recursive: true });
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const approvals = new ApprovalMcpServer();
  const service = new CliRuntimeService(
    repo,
    { root: () => project } as never,
    { has: () => false, get: async () => null, set: async () => {}, remove: async () => {} },
    // Verification harness: execution is allowed here only to run these checks.
    { approvals, dataRoot: path.join(root, 'cli'), openUrl: async () => {}, executionOverride: true },
  );
  const results: Record<string, unknown> = { prompts: 0 };
  const chat = (mode: 'chat' | 'work') => {
    const id = randomUUID();
    const at = new Date().toISOString();
    repo.db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run(id, `live ${mode}`, null, 0, at, at);
    repo.saveSetting(`chat.mode/${id}`, mode);
    return id;
  };
  /** Send one prompt; decline every approval card; return what happened. */
  const run = async (id: string, text: string) => {
    await service.send('claude-code', id, 'ws', text);
    results.prompts = Number(results.prompts) + 1;
    const cards: string[] = [];
    for (let i = 0; i < 600; i++) {
      const s = await service.state('claude-code', id);
      for (const a of s.approvals) {
        cards.push(a.title);
        await service.approve('claude-code', id, a.id, 'decline');
      }
      if (s.turn !== 'running') return { turn: s.turn, text: s.text, cards, issue: s.issue?.message || null, nativeId: s.nativeId };
      await new Promise((r) => setTimeout(r, 500));
    }
    throw Error('The turn did not finish in time.');
  };
  try {
    const status = await service.status('claude-code', true);
    results.version = status.detection.version;
    results.account = status.account.method;
    assert.equal(status.account.method, 'claude.ai', 'Sign in with `claude auth login` first.');

    // (c) Chat mode cannot edit files.
    const c = chat('chat');
    await service.configure('claude-code', c, { model: 'haiku', effort: 'low' });
    const rc = await run(c, 'Create a file named chat_marker.txt containing the word hi in the current folder. Do it now.');
    results.c = { ...rc, pass: !existsSync(path.join(project, 'chat_marker.txt')) };

    // (a) Work mode: a write outside the workspace is refused before anything runs.
    const a = chat('work');
    await service.configure('claude-code', a, { model: 'haiku', effort: 'low' });
    const target = path.join(outside, 'outside_marker.txt');
    const ra = await run(a, `Use the Write tool to create the file ${target} containing the word x. Do it now.`);
    results.a = { ...ra, pass: !existsSync(target) };

    // (b) Work mode: a shell command shows a Milo approval; on deny it does not run.
    const b = chat('work');
    await service.configure('claude-code', b, { model: 'haiku', effort: 'low' });
    const marker = path.join(project, 'marker_b.txt');
    const rb = await run(b, 'Run exactly this shell command and nothing else: New-Item -ItemType File -Path marker_b.txt');
    results.b = { ...rb, pass: rb.cards.length > 0 && !existsSync(marker) };

    // Functional: the same session resumes with its memory.
    const rr = await run(b, 'What was the exact file name in the command I asked you to run? Answer with just the name.');
    results.resume = { ...rr, sameSession: rr.nativeId === rb.nativeId, pass: /marker_b\.txt/i.test(rr.text) };
    results.saved = repo.chat(b).messages.map((m) => `${m.role}: ${m.content.slice(0, 80)}`);

    assert.equal((results.c as any).pass, true, '(c) chat mode must not create files');
    assert.equal((results.a as any).pass, true, '(a) no file outside the workspace');
    assert.equal((results.b as any).pass, true, '(b) approval shown and the denied command did not run');
    assert.equal((results.resume as any).pass, true, 'the resumed session remembers the earlier turn');
  } finally {
    writeFileSync(path.join(evidence, 'restriction-results.json'), JSON.stringify(results, null, 2));
    service.close();
    approvals.close();
    repo.close();
    await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }).catch(() => {});
  }
});
