import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import * as acp from '@agentclientprotocol/sdk';
import { detectAntigravity, acpCommands } from '../../src/main/antigravityDiscovery';
import { AntigravityAdapter, activityUpdate } from '../../src/main/antigravityAdapter';

function fixture(
  config: { auth?: boolean; version?: number; resume?: boolean; load?: boolean; list?: boolean } = {},
) {
  let authorized = !config.auth;
  const calls: string[] = [];
  const options: acp.SessionConfigOption[] = [
    {
      id: 'native-model',
      type: 'select',
      name: 'Model',
      category: 'model',
      currentValue: 'fixture-model',
      options: [
        { value: 'fixture-model', name: 'Fixture model' },
        { value: 'other-model', name: 'Other fixture' },
      ],
    },
    {
      id: 'native-think',
      type: 'select',
      name: 'Thinking level',
      category: 'thought_level',
      currentValue: 'native-high',
      options: [
        { value: 'native-high', name: 'High' },
        { value: 'native-low', name: 'Low' },
      ],
    },
  ];
  const agent = acp
    .agent({ name: 'fixture' })
    .onRequest('initialize', ({ params }) => {
      assert.equal(params.clientInfo?.name, 'milo');
      assert.equal(params.clientCapabilities?.terminal, false);
      return {
        protocolVersion: config.version ?? 1,
        agentInfo: { name: 'Fixture ACP', version: '1' },
        authMethods: [{ id: 'gemini-api-key', name: 'Fixture sign-in' }],
        agentCapabilities: {
          loadSession: config.load ?? true,
          sessionCapabilities: {...(config.resume === false ? {} : { resume: {}, close: {} }),...(config.list?{list:{}}:{})},
        },
      };
    })
    .onRequest('session/list', () => {calls.push('list');return {sessions:[{sessionId:'agy-fixture-session',cwd:process.cwd(),title:'Fixture'}]};})
    .onRequest('authenticate', ({ params }) => {
      assert.equal(params.methodId, 'gemini-api-key');
      authorized = true;
      return {};
    })
    .onRequest('session/new', () => {
      calls.push('new');
      if (!authorized) throw new acp.RequestError(-32000, 'Authentication required');
      return { sessionId: 'agy-fixture-session', configOptions: options };
    })
    .onRequest('session/resume', ({ params }) => {
      calls.push(`resume:${params.sessionId}`);
      return { configOptions: options };
    })
    .onRequest('session/load', async ({ params, client }) => {
      calls.push(`load:${params.sessionId}`);
      await client.notify('session/update', {
        sessionId: params.sessionId,
        update: {
          sessionUpdate: 'agent_message_chunk',
          content: { type: 'text', text: 'Historical replay' },
        },
      });
      return { configOptions: options };
    })
    .onRequest('session/set_config_option', ({ params }) => {
      const o = options.find((o) => o.id === params.configId)!;
      o.currentValue = String(params.value);
      calls.push(`${params.configId}:${params.value}`);
      return { configOptions: options };
    })
    .onRequest('session/prompt', async ({ params, client }) => {
      calls.push('prompt');
      for (const text of ['O', 'K'])
        await client.notify('session/update', {
          sessionId: params.sessionId,
          update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } },
        });
      if (params.prompt[0].type === 'text' && params.prompt[0].text !== 'text-only') {
        const reply = await client.request('session/request_permission', {
          sessionId: params.sessionId,
          toolCall: {
            toolCallId: 'tool-1',
            title: 'Fixture edit',
            kind: 'edit',
            locations: [{ path: path.resolve('fixture.txt') }],
          },
          options: [
            { optionId: 'allow-1', name: 'Allow once', kind: 'allow_once' },
            { optionId: 'deny-1', name: 'Deny', kind: 'reject_once' },
          ],
        });
        calls.push(JSON.stringify(reply));
      }
      return { stopReason: 'end_turn' };
    });
  const updates: acp.SessionNotification[] = [];
  const permissions: string[] = [];
  const adapter = new AntigravityAdapter(process.cwd(), {
    update: (u) => updates.push(u),
    closed: () => calls.push('closed'),
    permission: (r) => {
      permissions.push(r.id);
    },
  }, undefined, { geminiDir: process.cwd(), authentication: 'gemini-api-key' });
  return { agent, adapter, calls, options, updates, permissions };
}
test('Antigravity discovery distinguishes missing, incompatible and supported CLI without inference', async () => {
  assert.equal((await detectAntigravity(async () => null)).installed, false);
  const commands: string[] = [];
  const r = await detectAntigravity(
    async () => path.resolve('agy.exe'),
    async (_file, args) => {
      commands.push(args.join(' '));
      return args[0] === '--version' ? '1.5.7' : 'Antigravity ACP help';
    },
  );
  assert.equal(r.compatible, true);
  assert.equal(r.version, '1.5.7');
  assert.deepEqual(
    commands,
    acpCommands.map((a) => a.join(' ')),
  );
  assert.equal(
    (
      await detectAntigravity(
        async () => path.resolve('agy.exe'),
        async () => {
          throw Error('unsupported');
        },
      )
    ).compatible,
    false,
  );
});
test('ACP handshake rejects incompatible protocol and closes connection', async () => {
  const f = fixture({ version: 2 });
  await assert.rejects(f.adapter.connect(f.agent), /protocol version/);
  assert.ok(f.calls.includes('closed'));
});
test('ACP auth and exact session option identifiers are negotiated', async () => {
  const f = fixture({ auth: true });
  try {
    await f.adapter.connect(f.agent);
    await assert.rejects(f.adapter.session(), /Authentication required/);
    await assert.rejects(f.adapter.authenticate('invented'), /configured for this connection/);
    await f.adapter.authenticate('gemini-api-key');
    assert.equal(await f.adapter.session(), 'agy-fixture-session');
    await assert.rejects(f.adapter.configure({ 'native-think': 'max' }), /not offered/);
    await f.adapter.configure({ 'native-model': 'other-model', 'native-think': 'native-low' });
    assert.ok(f.calls.includes('native-think:native-low'));
    assert.equal(f.adapter.options[0].currentValue, 'other-model');
  } finally {
    f.adapter.close();
  }
});
test('ACP streaming completes on prompt result and native resume does not replay prompts', async () => {
  const f = fixture();
  try {
    await f.adapter.connect(f.agent);
    await f.adapter.session();
    assert.equal((await f.adapter.prompt('text-only')).stopReason, 'end_turn');
    assert.equal(
      f.updates
        .map((u) =>
          u.update.sessionUpdate === 'agent_message_chunk' && u.update.content.type === 'text'
            ? u.update.content.text
            : '',
        )
        .join(''),
      'OK',
    );
    await f.adapter.session('agy-fixture-session');
    assert.equal(f.calls.filter((c) => c === 'prompt').length, 1);
    assert.ok(f.calls.includes('resume:agy-fixture-session'));
  } finally {
    f.adapter.close();
  }
});
test('ACP load fallback ignores historical replay and unsupported resume does not create a replacement', async () => {
  const f = fixture({ resume: false });
  try {
    await f.adapter.connect(f.agent);
    await f.adapter.session('saved');
    assert.equal(f.updates.length, 0);
    assert.deepEqual(f.calls, ['load:saved']);
  } finally {
    f.adapter.close();
  }
  const unsupported = fixture({ resume: false, load: false });
  try {
    await unsupported.adapter.connect(unsupported.agent);
    await assert.rejects(unsupported.adapter.session('saved'), /cannot resume/);
    assert.equal(unsupported.calls.includes('new'), false);
  } finally {
    unsupported.adapter.close();
  }
});
for (const choice of ['allow-1', 'deny-1', null])
  test(`ACP permission ${choice || 'cancel'} returns the real option or cancelled outcome`, async () => {
    const f = fixture();
    try {
      await f.adapter.connect(f.agent);
      await f.adapter.session();
      const result = f.adapter.prompt('edit');
      while (!f.permissions.length) await new Promise((r) => setImmediate(r));
      await assert.rejects(
        Promise.resolve().then(() => f.adapter.reply(f.permissions[0], 'invented')),
        /Invalid/,
      );
      if (choice) f.adapter.reply(f.permissions[0], choice);
      else await f.adapter.cancel();
      await result;
      assert.ok(f.calls.some((c) => c.includes(choice || 'cancelled')));
      assert.throws(() => f.adapter.reply(f.permissions[0], choice), /expired/);
    } finally {
      f.adapter.close();
    }
  });
test('ACP tool content keeps exact diffs and ignores non-text content', () => {
  const r = activityUpdate({
    sessionUpdate: 'tool_call',
    toolCallId: 'edit',
    title: 'Edit file',
    kind: 'edit',
    status: 'completed',
    content: [{ type: 'diff', path: 'a.txt', oldText: 'before', newText: 'after' }],
  });
  assert.equal(r?.newText, 'after');
  assert.equal(r?.oldText, 'before');
  assert.equal(r?.status, 'completed');
  assert.equal(
    activityUpdate({
      sessionUpdate: 'agent_message_chunk',
      content: { type: 'image', data: 'unused', mimeType: 'image/png' },
    }),
    null,
  );
});

test('ACP session listing requires advertised capability and uses the scoped native request',async()=>{const no=fixture();try{await no.adapter.connect(no.agent);await assert.rejects(no.adapter.listSessions(),/advertise/);assert(!no.calls.includes('list'));}finally{no.adapter.close();}const yes=fixture({list:true});try{await yes.adapter.connect(yes.agent);assert.equal((await yes.adapter.listSessions()).sessions[0].sessionId,'agy-fixture-session');assert(yes.calls.includes('list'));}finally{yes.adapter.close();}});
