import { test } from 'node:test';
import '../support/localPrograms';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AgentService } from '../../src/main/agentService';
import { AntigravityService } from '../../src/main/antigravityService';
import { CliRuntimeService } from '../../src/main/cliRuntimeService';
import { Repository } from '../../src/main/database';
import { WorkspaceService } from '../../src/main/workspace';

test('installed runtime inventory reads native status without sending inference', {
  skip: process.env.MILO_RELIABILITY_INVENTORY !== '1', timeout: 180_000,
}, async () => {
  const output = path.resolve(process.env.MILO_RELIABILITY_OUTPUT || 'artifacts/runtime-reliability-verification');
  await mkdir(output, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-runtime-inventory-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const workspace = new WorkspaceService(repo);
  const workRoot = path.join(root, 'workspace');
  await mkdir(workRoot);
  const workspaceId = workspace.select(workRoot).activeId!;
  const cli = new CliRuntimeService(repo, workspace, {
    has: () => false, get: async () => null,
    set: async () => { throw Error('This probe has no secret store'); },
    remove: async () => { throw Error('This probe has no secret store'); },
  }, {
    approvals: null as never,
    dataRoot: path.join(root, 'cli'),
    openUrl: async () => { throw Error('This probe never starts sign-in'); },
  });
  const opencode = new AgentService(repo, workspace);
  const antigravity = new AntigravityService(repo, workspace);
  const evidence: Record<string, unknown> = {};
  try {
    for (const runtime of ['codex', 'claude-code', 'cursor'] as const) {
      const { detection, account, gate } = await cli.status(runtime, true);
      const models = account.signedIn && runtime !== 'claude-code' ? await cli.models(runtime, 'subscription').catch(() => null) : null;
      evidence[runtime] = {
        version: detection.version, installed: detection.installed,
        status: account.error ? 'status-error' : !account.checked ? 'unchecked' : account.signedIn ? 'signed-in' : 'signed-out',
        executionEnabled: gate.executionEnabled, workEnabled: gate.workEnabled,
        nativeCatalogueCount: models?.length ?? null,
        inferenceRequests: 0,
      };
    }
    const agy = await antigravity.detect();
    evidence.antigravity = { version: agy.version, installed: agy.installed, compatible: agy.compatible, isolatedProfile: Boolean(agy.isolationSupported), status: 'discovery-only', inferenceRequests: 0 };
    const state = await opencode.connect(workspaceId);
    evidence.opencode = { version: state.version, installed: state.installed, status: state.phase, configuredModelCount: state.catalogue.models.filter((model) => model.inProject && model.enabled && model.auth === 'configured').length, inferenceRequests: 0 };
  } finally {
    cli.close();
    antigravity.close();
    try { await opencode.disconnect(); } finally {
      repo.close();
      await writeFile(path.join(output, 'runtime-inventory.json'), JSON.stringify(evidence, null, 2) + '\n');
    }
  }
});
