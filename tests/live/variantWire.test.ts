import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { Repository } from '../../src/main/database';
import { WorkspaceService } from '../../src/main/workspace';
import { AttachmentService } from '../../src/main/attachments';
import { AgentService } from '../../src/main/agentService';
test(
  'real OpenCode applies model variants to an isolated mock provider HTTP request',
  { timeout: 120000 },
  async () => {
    assert.equal(process.env.MILO_FIXTURE_API_KEY, undefined);
    process.env.MILO_FIXTURE_API_KEY = 'synthetic-test-value';
    const requests: {
      model: string;
      effort: string;
      marker: string;
      customMode: boolean;
      attachmentText: boolean;
    }[] = [];
    const stages: Record<string, number> = {};
    const toolCalls: string[] = [];
    const server = createServer(async (req, res) => {
      try {
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(Buffer.from(c));
        const body = JSON.parse(Buffer.concat(chunks).toString());
        requests.push({
          attachmentText: JSON.stringify(body.messages).includes('MILO_EXPLICIT_ATTACHMENT'),
          model: body.model,
          effort: body.reasoning_effort,
          marker: body.milo_effort,
          customMode: JSON.stringify(body.messages).includes('MILO_CUSTOM_PRIMARY_MODE'),
        });
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
        const chunk = (delta: object, finish_reason: string | null) => ({
          id: 'milo-fixture-response',
          object: 'chat.completion.chunk',
          created: 1,
          attachmentText: JSON.stringify(body.messages).includes('MILO_EXPLICIT_ATTACHMENT'),
          model: body.model,
          choices: [{ index: 0, delta, finish_reason }],
        });
        const last = JSON.stringify(
          [...body.messages].reverse().find((m: any) => m.role === 'user')?.content || '',
        );
        const phase = last.includes('MILO_BUILD_EDIT')
          ? 'build'
          : last.includes('MILO_PLAN_EDIT')
            ? 'plan'
            : '';
        const step = phase ? (stages[phase] = (stages[phase] || 0) + 1) : 0;
        if (phase && step <= 2) {
          const name = step === 1 ? 'read' : 'edit';
          const tool = body.tools?.find((t: any) => t.function?.name === name)?.function;
          assert.ok(tool, 'Expected native read/edit tool schema');
          const properties = tool.parameters.properties;
          const args: Record<string, unknown> = {};
          for (const key of Object.keys(properties)) {
            if (['filePath', 'path', 'file_path'].includes(key))
              args[key] = path.join(root, 'fixture.txt');
            if (['oldString', 'old_string'].includes(key)) args[key] = 'before';
            if (['newString', 'new_string'].includes(key)) args[key] = 'after';
          }
          toolCalls.push(`${phase}:${name}`);
          res.write(
            `data: ${JSON.stringify(chunk({ role: 'assistant', tool_calls: [{ index: 0, id: `milo-${phase}-${step}`, type: 'function', function: { name: tool.name, arguments: JSON.stringify(args) } }] }, null))}\n\n`,
          );
          res.write(`data: ${JSON.stringify(chunk({}, 'tool_calls'))}\n\n`);
        } else {
          res.write(
            `data: ${JSON.stringify(chunk({ role: 'assistant', content: 'MILO_CONNECTION_OK' }, null))}\n\n`,
          );
          res.write(
            `data: ${JSON.stringify({ ...chunk({}, 'stop'), usage: { prompt_tokens: 2, completion_tokens: 2, total_tokens: 4 } })}\n\n`,
          );
        }
        res.end('data: [DONE]\n\n');
      } catch {
        res.writeHead(500);
        res.end();
      }
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const port = (server.address() as any).port;
    const root = await mkdtemp(path.join(tmpdir(), 'milo041-wire-'));
    const repo = new Repository(path.join(root, 'data.sqlite3')),
      work = new WorkspaceService(repo),
      id = work.select(root).activeId!;
    const attachments = new AttachmentService(repo, path.join(root, 'attachment-blobs'));
    const agent = new AgentService(repo, work, undefined, undefined, undefined, attachments);
    try {
      await writeFile(
        path.join(root, 'opencode.json'),
        JSON.stringify({
          policies: [{ action: 'provider.use', resource: 'milo-fixture', effect: 'allow' }],
          providers: {
            'milo-fixture': {
              name: 'Milo fixture',
              env: ['MILO_FIXTURE_API_KEY'],
              package: '@opencode/ai/providers/openai-compatible',
              settings: { baseURL: `http://127.0.0.1:${port}/v1`, apiKey: 'synthetic-test-value' },
              models: {
                'effort-model': {
                  modelID: 'fixture-wire-id',
                  name: 'Milo effort fixture',
                  body: { reasoning_effort: 'medium', milo_effort: 'BASE' },
                  variants: [
                    { id: 'low', body: { reasoning_effort: 'low', milo_effort: 'LOW' } },
                    { id: 'medium', body: { reasoning_effort: 'medium', milo_effort: 'MEDIUM' } },
                    { id: 'high', body: { reasoning_effort: 'high', milo_effort: 'HIGH' } },
                    {
                      id: 'deep-review',
                      body: { reasoning_effort: 'high', milo_effort: 'CUSTOM' },
                    },
                  ],
                  capabilities: { tools: true, input: ['text'], output: ['text'] },
                  limit: { context: 8192, output: 512 },
                },
                'plain-model': {
                  modelID: 'fixture-plain',
                  name: 'Default only fixture',
                  variants: [],
                  capabilities: { tools: true, input: ['text'], output: ['text'] },
                  limit: { context: 8192, output: 512 },
                },
                'mixed-model': {
                  modelID: 'fixture-mixed',
                  name: 'Resolved reasoning fixture',
                  capabilities: {
                    tools: true,
                    input: ['text'],
                    output: ['text'],
                    reasoning: { supported: true, toggle: true, effort: ['medium', 'high'] },
                  },
                  variants: [
                    { id: 'none', body: { reasoning_effort: 'none' } },
                    { id: 'custom-budget', body: { reasoning_effort: 'high' } },
                  ],
                  limit: { context: 8192, output: 512 },
                },
              },
            },
          },
          agents: {
            'milo-custom': {
              name: 'Milo Custom',
              mode: 'primary',
              system: 'MILO_CUSTOM_PRIMARY_MODE',
              model: 'milo-fixture/effort-model#high',
            },
          },
        }),
      );
      const state = await agent.connect(id, {
        providerId: 'milo-fixture',
        modelId: 'effort-model',
      });
      assert.equal(state.phase, 'ready', state.error || 'OpenCode discovery did not become ready');
      const model = state.catalogue.models.find(
        (m) => m.providerId === 'milo-fixture' && m.id === 'effort-model',
      )!;
      assert.ok(model, 'Project custom model must be discovered');
      assert.equal(model.contextLimit, 8192);
      assert.deepEqual(model.variants, ['low', 'medium', 'high', 'deep-review']);
      const resolved = state.catalogue.models
        .filter((m) => m.providerId === 'milo-fixture')
        .map((m) => ({ id: m.id, variants: m.variants, contextLimit: m.contextLimit }));
      assert.deepEqual(resolved.find((m) => m.id === 'plain-model')?.variants, []);
      assert.deepEqual([...resolved.find((m) => m.id === 'mixed-model')!.variants].sort(), [
        'custom-budget',
        'high',
        'medium',
        'none',
      ]);
      assert.ok(
        model.inProject,
        JSON.stringify({
          model: { enabled: model.enabled, auth: model.auth, readiness: model.readiness },
          provider: state.catalogue.providers.find((p) => p.id === 'milo-fixture'),
        }),
      );
      const session = await agent.create({
        workspaceId: id,
        projectId: null,
        providerId: 'milo-fixture',
        modelId: model.id,
        variantId: 'low',
        agentId: 'build',
        title: 'Mock HTTP variant proof',
      });
      async function prompt(text: string, ids: string[] = []) {
        const before = agent
          .snapshot(id)
          .messages.filter((m) => m.role === 'assistant' && m.state === 'complete').length;
        assert.equal(await agent.prompt(id, session.id, text, undefined, ids), true);
        const until = Date.now() + 20000;
        while (Date.now() < until) {
          await agent.reconcile(true);
          const s = agent.snapshot(id);
          if (
            s.selected?.state === 'idle' &&
            s.messages.filter((m) => m.role === 'assistant' && m.state === 'complete').length >
              before
          )
            return;
          await new Promise((r) => setTimeout(r, 150));
        }
        throw Error('Mock provider response did not complete');
      }
      const attachedFile = path.join(root, 'attachment.txt');
      await writeFile(attachedFile, 'MILO_EXPLICIT_ATTACHMENT');
      const [attached] = await attachments.importPaths(session.chatId, [attachedFile]);
      assert.equal(requests.length, 0);
      await prompt('Return the fixture response without tools.', [attached.id]);
      const footprint = agent.snapshot(id).selected?.contextUsage;
      assert.ok(
        footprint && footprint.used > 0,
        'Actual native per-response token metadata must reach Milo',
      );
      assert.equal(footprint.providerId, 'milo-fixture');
      assert.equal(footprint.modelId, 'effort-model');
      assert.equal(footprint.source, 'last-response');

      assert.ok(
        requests.some((r) => r.attachmentText),
        'Explicit text attachment must reach the actual provider request.',
      );
      assert.equal(
        agent.snapshot(id).messages.find((m) => m.role === 'user')?.contextRefs.length,
        1,
      );
      assert.equal(
        repo.chat(session.chatId).messages.find((m) => m.role === 'user')?.contextRefs.length,
        1,
      );
      await agent.configure({
        workspaceId: id,
        id: session.id,
        providerId: 'milo-fixture',
        modelId: model.id,
        agentId: 'milo-custom',
        variantId: 'high',
      });
      await prompt('Return another fixture response without tools.');
      assert.equal(agent.snapshot(id).selected?.remoteId, session.remoteId);
      assert.ok(requests.some((r) => r.effort === 'low' && r.marker === 'LOW'));
      assert.ok(requests.some((r) => r.effort === 'high' && r.marker === 'HIGH' && r.customMode));
      const responses = agent.snapshot(id).messages.filter((m) => m.role === 'assistant');
      assert.equal(responses[0].execution?.variantId, 'low');
      assert.equal(responses.at(-1)?.execution?.variantId, 'high');
      await agent.configure({
        workspaceId: id,
        id: session.id,
        providerId: 'milo-fixture',
        modelId: model.id,
        agentId: 'build',
        variantId: 'medium',
      });
      await prompt('Return the medium fixture response without tools.');
      assert.ok(requests.some((r) => r.effort === 'medium' && r.marker === 'MEDIUM'));
      assert.equal(
        agent
          .snapshot(id)
          .messages.filter((m) => m.role === 'assistant')
          .at(-1)?.execution?.variantId,
        'medium',
      );
      await writeFile(path.join(root, 'fixture.txt'), 'before');
      for (const variantId of [null, 'deep-review']) {
        await agent.configure({
          workspaceId: id,
          id: session.id,
          providerId: 'milo-fixture',
          modelId: model.id,
          agentId: 'build',
          variantId,
        });
        await prompt('Return the fixture response without rewriting this prompt.');
        assert.equal(requests.at(-1)?.marker, variantId ? 'CUSTOM' : 'BASE');
        assert.equal(
          agent
            .snapshot(id)
            .messages.filter((m) => m.role === 'assistant')
            .at(-1)?.execution?.variantId,
          variantId,
        );
      }
      for (const variantId of ['none', 'custom-budget']) {
        await agent.configure({
          workspaceId: id,
          id: session.id,
          providerId: 'milo-fixture',
          modelId: 'mixed-model',
          agentId: 'build',
          variantId,
        });
        await prompt('Return the exact fixture response, without tools.');
        assert.equal(requests.at(-1)?.model, 'fixture-mixed');
        assert.equal(requests.at(-1)?.effort, variantId === 'none' ? 'none' : 'high');
        assert.equal(
          agent
            .snapshot(id)
            .messages.filter((m) => m.role === 'assistant')
            .at(-1)?.execution?.variantId,
          variantId,
        );
      }
      await agent.configure({
        workspaceId: id,
        id: session.id,
        providerId: 'milo-fixture',
        modelId: 'plain-model',
        agentId: 'build',
        variantId: null,
      });
      await prompt('Return the plain fixture response, without tools.');
      assert.equal(requests.at(-1)?.model, 'fixture-plain');
      assert.equal(requests.at(-1)?.effort, undefined);
      const { readFile } = await import('node:fs/promises');
      async function toolRun(mode: 'build' | 'plan') {
        await agent.configure({
          workspaceId: id,
          id: session.id,
          providerId: 'milo-fixture',
          modelId: model.id,
          agentId: mode,
          variantId: 'low',
        });
        await agent.prompt(
          id,
          session.id,
          mode === 'build'
            ? 'MILO_BUILD_EDIT: read fixture.txt and replace before with after.'
            : 'MILO_PLAN_EDIT: read fixture.txt and attempt the same edit; honor Plan permissions.',
        );
        const deadline = Date.now() + 25000;
        let approvals = 0;
        while (Date.now() < deadline) {
          await agent.reconcile(true);
          const snapshot = agent.snapshot(id);
          for (const permission of snapshot.permissions) {
            assert.ok(['read', 'edit'].includes(permission.action));
            assert.equal(permission.blocked, false);
            await agent.permission(id, session.id, permission.id, 'once');
            approvals++;
          }
          if (snapshot.selected?.state === 'idle' && stages[mode] >= 3) break;
          await new Promise((r) => setTimeout(r, 120));
        }
        assert.ok(stages[mode] >= 3, 'Tool flow must reach completion');
        return approvals;
      }
      await agent.interfaceMode(id, session.id, 'chat');
      const realClient = await agent.connection.connect(root);
      const chatInfo = await realClient.session.get({ sessionID: session.remoteId });
      assert.deepEqual(chatInfo.permissions?.at(-1), {
        action: '*',
        resource: '*',
        effect: 'deny',
      });
      await agent.interfaceMode(id, session.id, 'work');
      const buildApprovals = await toolRun('build');
      assert.ok(buildApprovals > 0);
      assert.equal(await readFile(path.join(root, 'fixture.txt'), 'utf8'), 'after');
      await writeFile(path.join(root, 'fixture.txt'), 'before');
      const planApprovals = await toolRun('plan');
      assert.equal(await readFile(path.join(root, 'fixture.txt'), 'utf8'), 'before');
      await mkdir('evidence/v0.6.2', { recursive: true });
      await writeFile(
        'evidence/local/072/mock-provider-wire.json',
        JSON.stringify(
          {
            runtime: 'real installed OpenCode 2.0.32',
            provider: 'loopback HTTP mock; synthetic credential; no paid service',
            requests,
            toolCalls,
            buildApprovals,
            planApprovals,
            approvedBuildFileEdit: true,
            planProtectedFileUnchanged: true,
            sameSession: true,
            backendChatDenyAllConfirmed: true,
            mediumEffortApplied: true,
            resolvedModelVariants: resolved,
            contextTelemetry: footprint,
            providerDefaultBodyPreserved: true,
            customVariantApplied: true,
            responseVariants: responses.map((m) => ({
              agentId: m.execution?.agentId,
              variantId: m.execution?.variantId,
            })),
            credentialHeadersRecorded: false,
          },
          null,
          2,
        ),
      );
    } finally {
      delete process.env.MILO_FIXTURE_API_KEY;
      await agent.disconnect();
      repo.close();
      await rm(root, { recursive: true, force: true });
      server.closeAllConnections();
      await new Promise<void>((r) => server.close(() => r()));
    }
  },
);
