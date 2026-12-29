// Opt-in LIVE Side Chat check (MILO_LIVE_SIDECHAT=1): a real Cursor side agent (Chat/Ask mode, the
// existing sign-in) answers a question about a main conversation it only sees through Milo's
// context package. One short prompt; disposable folder and database. Claude Code is not used here.
import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { CliRuntimeService } from '../../src/main/cliRuntimeService';
import { HandoffService } from '../../src/main/handoffService';
import { SideChatService } from '../../src/main/sideChatService';
import type { CodingRuntime } from '../../src/shared/antigravity';

const live = process.env.MILO_LIVE_SIDECHAT === '1';
const evidence = path.resolve('artifacts/v0.10.4-verification/live');

test('LIVE Side Chat: a real Cursor side agent answers from the main conversation’s context', { skip: !live, timeout: 600_000 }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-side-live-'));
  const project = path.join(root, 'demo');
  mkdirSync(project);
  writeFileSync(path.join(project, 'auth.py'), 'def refresh(token):\n    return token\n');
  mkdirSync(evidence, { recursive: true });
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const service = new CliRuntimeService(repo, { root: () => project } as never, { has: () => false, get: async () => null, set: async () => {}, remove: async () => {} }, { approvals: {} as never, dataRoot: path.join(root, 'cli'), openUrl: async () => {} });
  const runtimeOf = (id: string) => repo.setting<string>(`chat.runtime/${id}`, 'opencode') as CodingRuntime;
  const handoffs = new HandoffService(repo, { root: () => project, git: async () => ({ available: true, repository: false, root: project, branch: '', files: [] }) } as never, {
    runtimeOf,
    busy: (id) => service.busy(id),
    unsaved: () => 0,
    destination: async () => ({ blocked: null, contextWindow: null, mode: null }),
    openCodeSession: () => null,
  });
  const side = new SideChatService(repo, { handoffs, runtimeOf, busy: (id) => service.busy(id), window: () => null });
  try {
    // The main conversation (as saved; no main agent is run here).
    const main = repo.createChat('Token refresh').id;
    repo.saveSetting(`chat.runtime/${main}`, 'codex');
    repo.addRuntimeMessage(main, 'user', 'Add token refresh to auth.py. The secret word for this task is MARIGOLD-42.', { runtime: 'codex' });
    repo.addRuntimeMessage(main, 'assistant', 'Plan: add refresh_token() with one retry on HTTP 401.', { runtime: 'codex' });
    const s = side.create(main, 'cursor');
    await service.status('cursor', true);
    const p = await side.prepare(s.id);
    await service.send('cursor', s.id, undefined, 'In one short line: what is the secret word for the main task, and how many retries does the plan use?');
    let st;
    for (let i = 0; i < 600; i++) {
      st = await service.state('cursor', s.id);
      if (st.turn !== 'running' && st.turn !== 'stopping') break;
      await new Promise((r) => setTimeout(r, 500));
    }
    const reply = repo.chat(s.id).messages.filter((m) => m.role === 'assistant').at(-1)?.content || '';
    const result = { turn: st?.turn, contextTokens: p.tokens, reply: reply.slice(0, 400), mainUntouched: repo.chat(main).messages.length === 2, sideMode: repo.setting(`chat.mode/${s.id}`, '') };
    writeFileSync(path.join(evidence, 'side-chat-live.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
    assert.equal(st?.turn, 'complete');
    assert.match(reply, /MARIGOLD-42/i, 'the side agent saw the main conversation');
    assert.equal(result.mainUntouched, true);
  } finally {
    service.close();
    repo.close();
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});
