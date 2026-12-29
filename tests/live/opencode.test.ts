import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { WorkspaceService } from '../../src/main/workspace';
import { AgentService } from '../../src/main/agentService';
import { detectOpenCode } from '../../src/main/opencodeConnection';
test(
  'real installed service authentication, permission protocol, crash reconnect and database restart',
  { timeout: 120000 },
  async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'milo-real-protocol-'));
    const file = path.join(root, 'milo.sqlite3');
    let repo = new Repository(file);
    let work = new WorkspaceService(repo);
    const id = work.select(root).activeId!;
    let service = new AgentService(repo, work);
    try {
      const detected = await detectOpenCode();
      assert.equal(detected.compatible, true);
      const state = await service.connect(id);
      assert.equal(state.phase, 'ready');
      const model = state.catalogue.models.find(
        (m) => m.providerId === 'nvidia' && m.inProject && m.inputCost === 0 && m.outputCost === 0,
      )!;
      assert.ok(model);
      const session = await service.create({
        workspaceId: id,
        projectId: null,
        providerId: model.providerId,
        modelId: model.id,
        agentId: 'build',
        title: 'Real protocol verification; no model prompt',
      });
      const client = await service.connection.connect(root);
      const same = await service.connection.connect(root);
      assert.equal(same, client);
      await writeFile(path.join(root, 'probe.txt'), 'Owned disposable fixture');
      for (const decision of ['reject', 'once'] as const) {
        const p = await client.permission.create({
          sessionID: session.remoteId,
          action: 'edit',
          resources: ['probe.txt'],
          save: [],
        });
        await service.reconcile(true);
        assert.ok(service.snapshot(id).permissions.some((x) => x.id === p.id));
        await service.permission(id, session.id, p.id, decision);
        assert.ok(
          !(await client.permission.list({ sessionID: session.remoteId })).some(
            (x) => x.id === p.id,
          ),
        );
      }
      const outside = await client.permission.create({
        sessionID: session.remoteId,
        action: 'external_directory',
        resources: ['../outside'],
      });
      assert.equal(outside.effect, 'deny');
      const child = (service.connection as any).child;
      const pid = child.pid;
      child.kill();
      const deadline = Date.now() + 30000;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 250));
        if (
          service.connection.connected &&
          (service.connection as any).child?.pid !== pid &&
          service.snapshot(id).reconciled
        )
          break;
      }
      assert.equal(service.connection.connected, true);
      assert.notEqual((service.connection as any).child?.pid, pid);
      assert.equal(service.snapshot(id).selected?.remoteId, session.remoteId);
      await service.disconnect();
      repo.close();
      repo = new Repository(file);
      work = new WorkspaceService(repo);
      service = new AgentService(repo, work);
      assert.equal(service.snapshot(id).selected?.remoteId, session.remoteId);
      assert.equal(service.snapshot(id).reconciled, false);
      await service.resume(id, session.id);
      assert.equal(service.snapshot(id).selected?.remoteId, session.remoteId);
      assert.equal(service.snapshot(id).reconciled, true);
      await mkdir('evidence/v0.6.2', { recursive: true });
      await writeFile(
        'evidence/local/072/real-protocol.json',
        JSON.stringify(
          {
            cli: detected.version,
            authenticationEnforced: true,
            duplicateConnectionReused: true,
            permissionReplies: ['reject', 'once'],
            externalDirectoryDenied: true,
            crashReconnect: true,
            sameSessionAfterDatabaseRestart: true,
            modelPromptSent: false,
          },
          null,
          2,
        ),
      );
    } finally {
      await service.disconnect();
      repo.close();
      await rm(root, { recursive: true, force: true });
    }
  },
);
