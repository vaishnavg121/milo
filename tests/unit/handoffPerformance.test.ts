import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { HandoffService } from '../../src/main/handoffService';
import type { CodingRuntime } from '../../src/shared/antigravity';
import { cliServiceFixture } from '../support/cliServiceFixture';

/** Context preparation stays fast on long conversations (measured; recorded for the release report). */
test('performance: preparing Maximum and Smart context for 2,000 messages', async () => {
  const f = await cliServiceFixture();
  const handoffs = new HandoffService(f.repo, { root: () => 'C:\\w', git: async () => ({ available: true, repository: true, root: 'C:\\w', branch: 'main', files: [] }) } as never, {
    runtimeOf: (chatId) => f.repo.chat(chatId).runtime as CodingRuntime,
    busy: () => null,
    unsaved: () => 0,
    destination: async () => ({ blocked: null, contextWindow: 200_000, mode: null }),
    openCodeSession: () => null,
    gitHead: async () => 'abc Start',
  });
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    f.repo.addRuntimeMessage(id, 'user', 'Build the importer. Never drop rows silently.', { runtime: 'codex' });
    for (let i = 0; i < 1000; i++) {
      f.repo.addRuntimeMessage(id, 'user', `Step ${i}: ${'detail '.repeat(60)}`, { runtime: 'codex' });
      f.repo.addRuntimeMessage(id, 'assistant', `Done ${i}.\n${'output line\n'.repeat(40)}${i % 10 === 0 ? '12 passed, 0 failed' : ''}`, { runtime: 'codex' });
    }
    const measure = async (strategy: 'maximum' | 'smart') => {
      const started = performance.now();
      const p = await handoffs.prepare(id, undefined, 'claude-code', { strategy });
      return { strategy, ms: Math.round(performance.now() - started), tokens: p.estimate.tokens, budget: p.budget.tokens, compression: p.checkpoint.compression };
    };
    const results = [await measure('maximum'), await measure('smart'), await measure('maximum')];
    mkdirSync('evidence/local/0100', { recursive: true });
    writeFileSync(path.join('evidence/local/0100', 'handoff-performance.json'), JSON.stringify(results, null, 2));
    for (const r of results) {
      assert.ok(r.ms < 5000, `${r.strategy} prepared in ${r.ms} ms`);
      assert.ok(r.tokens <= r.budget);
    }
  } finally {
    await f.close();
  }
});
