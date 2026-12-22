// v0.10.3 performance bounds (deterministic, local): telemetry with thousands of records, project
// discovery on a large synthetic folder, freshness checks. Prints the measured times.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { TelemetryService } from '../../src/main/telemetryService';
import { ProjectIntelService } from '../../src/main/projectIntelService';

const ms = (start: bigint) => Number(process.hrtime.bigint() - start) / 1e6;

test('performance: 5,000 recorded turns summarise quickly; recording one turn is cheap', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'milo-perf-'));
  const repo = new Repository(path.join(dir, 'milo.db'));
  try {
    const t = new TelemetryService(repo, (s) => s);
    const chats = Array.from({ length: 20 }, () => repo.createChat('c').id);
    const runtimes = ['codex', 'claude-code', 'cursor'] as const;
    let start = process.hrtime.bigint();
    repo.transaction(() => {
      for (let i = 0; i < 5000; i++)
        t.record({
          chatId: chats[i % 20], workspaceId: 'ws', runtime: runtimes[i % 3], model: `m${i % 4}`, effort: null, mode: 'work', route: 'subscription',
          startedAt: Date.now() - 60_000, endedAt: Date.now() - 60_000 + 1000 + (i % 50) * 100, firstEventAt: Date.now() - 59_500, outcome: i % 7 ? 'complete' : 'error', errorKind: null,
          activity: [{ kind: 'file', paths: ['a.py'] }, { kind: 'command', command: 'pytest', exitCode: i % 5 ? 0 : 1 }], approvals: { asked: 1, approved: 1, declined: 0 }, questions: 0,
          usage: { inputTokens: 1000, outputTokens: 100, contextWindow: 200000 }, handoffId: null,
        });
    });
    const recordAll = ms(start);
    start = process.hrtime.bigint();
    const s = t.summary();
    const summary = ms(start);
    start = process.hrtime.bigint();
    t.summary({ runtime: 'codex', sinceDays: 7 });
    const filtered = ms(start);
    console.log(`record 5000: ${recordAll.toFixed(0)} ms (${(recordAll / 5000).toFixed(2)} ms each); summary: ${summary.toFixed(0)} ms; filtered: ${filtered.toFixed(0)} ms`);
    assert.equal(s.total, 5000);
    assert.ok(recordAll / 5000 < 5, 'recording a turn stays well under 5 ms');
    assert.ok(summary < 1500, 'the Performance view loads in well under a few seconds');
  } finally {
    repo.close();
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

test('performance: discovery of a 6,000-file folder and a freshness check', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'milo-perf-intel-'));
  const root = path.join(dir, 'project');
  const repo = new Repository(path.join(dir, 'milo.db'));
  try {
    await mkdir(root);
    await writeFile(path.join(root, 'package.json'), JSON.stringify({ scripts: { test: 'vitest' } }));
    for (let d = 0; d < 60; d++) {
      const sub = path.join(root, 'src', `m${d}`);
      await mkdir(sub, { recursive: true });
      await Promise.all(Array.from({ length: 100 }, (_, f) => writeFile(path.join(sub, `f${f}.ts`), 'export {}')));
    }
    await mkdir(path.join(root, 'node_modules', 'big'), { recursive: true });
    await Promise.all(Array.from({ length: 500 }, (_, f) => writeFile(path.join(root, 'node_modules', 'big', `x${f}.js`), '')));
    const intel = new ProjectIntelService(repo, { root: () => root, redact: (s) => s });
    let start = process.hrtime.bigint();
    const p = await intel.refresh('ws');
    const refresh = ms(start);
    start = process.hrtime.bigint();
    await intel.freshness('ws');
    const fresh = ms(start);
    console.log(`discovery: ${p.scan.files} files in ${refresh.toFixed(0)} ms (${p.scan.method}); freshness: ${fresh.toFixed(1)} ms`);
    assert.equal(p.scan.files, 6001, 'dependencies are not listed');
    assert.ok(refresh < 15000);
    assert.ok(fresh < 500, 'freshness re-hashes manifests only');
  } finally {
    repo.close();
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});
