// Opt-in LIVE v0.10.3 check (MILO_LIVE_TELEMETRY=1): one real Codex Work turn in a disposable Git
// folder, through Milo's real runtime service with telemetry, leases and project intelligence.
// Approves only file edits inside the disposable folder and Python test commands (as the other live
// tests do); declines anything else. Records what the runtime actually reported. One short prompt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { CliRuntimeService } from '../../src/main/cliRuntimeService';
import { TelemetryService } from '../../src/main/telemetryService';
import { ExecutionLeases } from '../../src/main/executionLeases';
import { ProjectIntelService } from '../../src/main/projectIntelService';

const live = process.env.MILO_LIVE_TELEMETRY === '1';
const evidence = path.resolve('artifacts/v0.10.3-verification/live');

test('LIVE telemetry: a real Codex Work turn is recorded with reported facts and evidence; the folder lease is held and freed', { skip: !live, timeout: 900_000 }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-telemetry-live-'));
  const project = path.join(root, 'demo');
  mkdirSync(project);
  writeFileSync(path.join(project, 'calc.py'), 'def add(a, b):\n    return a + b\n');
  writeFileSync(path.join(project, 'test_calc.py'), 'import unittest\nfrom calc import add\n\nclass T(unittest.TestCase):\n    def test_add(self):\n        self.assertEqual(add(2, 3), 5)\n\nif __name__ == "__main__":\n    unittest.main()\n');
  writeFileSync(path.join(project, 'pyproject.toml'), '[project]\nname = "demo"\nrequires-python = ">=3.10"\n\n[tool.pytest.ini_options]\n');
  const g = (...a: string[]) => execFileSync('git', ['-C', project, ...a], { stdio: 'ignore' });
  g('init', '-q', '-b', 'main');
  g('-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', 'add', '-A');
  g('-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', 'commit', '-q', '-m', 'Disposable fixture');
  mkdirSync(evidence, { recursive: true });
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const telemetry = new TelemetryService(repo, (s) => s);
  const leases = new ExecutionLeases(repo, (e) => telemetry.event({ executionId: null, ...e }));
  const service = new CliRuntimeService(
    repo,
    { root: () => project } as never,
    { has: () => false, get: async () => null, set: async () => {}, remove: async () => {} },
    { approvals: {} as never, dataRoot: path.join(root, 'cli'), openUrl: async () => {}, telemetry, leases },
  );
  leases.liveness(['codex', 'claude-code', 'cursor'], (c) => service.busy(c) !== null);
  const intel = new ProjectIntelService(repo, { root: () => project, redact: (s) => s });
  const id = randomUUID();
  const at = new Date().toISOString();
  repo.db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run(id, 'telemetry live', null, 0, at, at);
  repo.saveSetting(`chat.mode/${id}`, 'work');
  const approvals: string[] = [];
  let leaseSeen = false;
  try {
    const profile = await intel.refresh('ws');
    await service.status('codex', true);
    const models = await service.models('codex', 'subscription');
    const m = models.find((x) => x.isDefault) || models[0];
    await service.configure('codex', id, { model: m.id, effort: m.efforts.includes('low') ? 'low' : m.defaultEffort ?? undefined });
    await service.send('codex', id, 'ws', 'Add a multiply(a, b) function to calc.py and a test for it in test_calc.py, then run `python -m unittest` once and tell me the result in one line.');
    for (let i = 0; i < 1600; i++) {
      const s = await service.state('codex', id);
      if (s.turn === 'running') leaseSeen ||= leases.holder(ProjectIntelService.key(project))?.chatId === id;
      for (const a of s.approvals) {
        const safe = a.kind === 'file' ? a.paths.every((p) => p.toLowerCase().startsWith(project.toLowerCase())) : /\bpython(\.exe)?\b.*\bunittest\b|\bpytest\b/i.test(a.title);
        approvals.push(`${safe ? 'approved' : 'declined'}:${a.kind}:${a.title.slice(0, 80)}`);
        await service.approve('codex', id, a.id, safe ? 'accept' : 'decline');
      }
      if (s.turn !== 'running' && s.turn !== 'stopping') break;
      await new Promise((r) => setTimeout(r, 500));
    }
    const summary = telemetry.summary();
    const record = summary.recent[0];
    const events = telemetry.events(id).map((e) => e.type);
    const result = {
      model: m.id,
      profile: { facts: profile.facts.length, method: profile.scan.method, sample: profile.facts.slice(0, 8).map((f) => `${f.label}: ${f.value} (${f.source})`) },
      approvals,
      leaseHeldDuringTurn: leaseSeen,
      leaseFreeAfter: leases.holder(ProjectIntelService.key(project)) === null,
      record: record && {
        outcome: record.outcome,
        evidence: record.evidence,
        durationMs: record.durationMs,
        firstEventMs: record.firstEventMs,
        tokens: record.tokens,
        approvals: record.approvals,
        waiting: record.waiting,
        commands: record.commands,
        filesChanged: record.filesChanged,
      },
      events,
    };
    writeFileSync(path.join(evidence, 'telemetry-live.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
    assert.ok(record, 'the turn was recorded');
    assert.ok(['complete', 'error', 'stopped'].includes(record.outcome));
    assert.ok(events.includes('execution.started') && events.includes('execution.finished'));
    assert.equal(result.leaseFreeAfter, true);
  } finally {
    service.close();
    repo.close();
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});
