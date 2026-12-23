import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { ContextArchive } from '../../src/main/contextArchive';
import { HandoffService, estimateTokens } from '../../src/main/handoffService';
import { SideChatService } from '../../src/main/sideChatService';
import { middleCut, tooLong } from '../../src/main/cliRuntimeService';
import { MAX_HANDOFF_CHARS } from '../../src/shared/handoff';
import { schemas } from '../../src/shared/validation';
import type { CodingRuntime } from '../../src/shared/antigravity';
import { cliServiceFixture } from '../support/cliServiceFixture';

/** Real CLI, handoff, side chat and record services on one database, STUB runtimes. */
async function setup(tokens: number | null = 200_000, documents = true) {
  let handoffs!: HandoffService;
  const f = await cliServiceFixture({ recover: (chatId, workspaceId, runtime, exclude) => handoffs.recover(chatId, workspaceId, runtime, exclude) });
  const archive = new ContextArchive(path.join(f.root, 'records'));
  handoffs = new HandoffService(f.repo, { root: () => f.root, git: async () => ({ available: true, repository: false, root: f.root, branch: '', files: [] }) } as never, {
    runtimeOf: (chatId) => f.repo.chat(chatId).runtime as CodingRuntime,
    busy: (chatId) => f.service.busy(chatId),
    unsaved: () => 0,
    destination: async () => ({ blocked: null, contextWindow: tokens, windowSource: 'reported', mode: null }),
    openCodeSession: () => null,
    archive,
    ...(documents
      ? {
          documents: async (messages, budget) => {
            const refs = messages.flatMap((m) => (m.contextRefs as { name: string }[]) || []);
            return { refs, files: refs.length ? ['C:\\copies\\slides.pdf'] : [], block: refs.map((r) => `### ${r.name}\n${'notes '.repeat(200)}`).join('\n').slice(0, budget) };
          },
        }
      : {}),
  });
  const sides = new SideChatService(f.repo, {
    handoffs,
    runtimeOf: (chatId) => f.repo.chat(chatId).runtime as CodingRuntime,
    busy: (chatId) => f.service.busy(chatId),
    window: () => ({ tokens: 200_000, source: 'reported' }),
    live: (chatId) => f.service.live(chatId),
    writeRecord: (file, text) => archive.write(file, text),
  });
  const chat = (messages: [string, string, unknown[]?][], runtime: 'codex' | 'claude-code' = 'codex') => {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, runtime);
    for (const [role, text, toolEvents] of messages) f.repo.addRuntimeMessage(id, role as 'user', text, { runtime, ...(toolEvents ? { toolEvents } : {}) } as never);
    return id;
  };
  return { f, handoffs, sides, archive, chat };
}
const tick = () => new Promise((r) => setTimeout(r, 25));

test('a conversation far larger than the old limits goes over whole, uncut by the preview, the approval or the message', async () => {
  const { f, handoffs, chat } = await setup();
  try {
    // About 440,000 characters: over the former 200,000-character cut and the former 32,000-token fallback.
    const turns = Array.from({ length: 110 }, (_, i) => [['user', `Question ${i}: ${'why '.repeat(250)}`], ['assistant', `Answer ${i} MARK-${i}. ${'because '.repeat(370)}`]] as [string, string][]).flat();
    const id = chat(turns);
    const p = await handoffs.prepare(id, undefined, 'claude-code');
    assert.ok(p.text.length > 400_000, String(p.text.length));
    assert.equal(p.checkpoint.compression.shortened + p.checkpoint.compression.omitted, 0);
    await handoffs.approve(p.id);
    await f.service.send('claude-code', id, undefined, 'Go on.');
    const sent = f.claudes[0].sent!;
    for (const i of [0, 54, 109]) assert.ok(sent.includes(`MARK-${i}.`), `answer ${i} arrived`);
    assert.ok(sent.endsWith('Go on.'));
  } finally {
    await f.close();
  }
});

test('what does not fit stays readable: a full record on disk, numbered, with line numbers that match', async () => {
  const { f, handoffs, chat } = await setup(12_000);
  try {
    const output = Array.from({ length: 400 }, (_, i) => `case ${i} ok`).join('\n') + '\nFAILED tests/test_io.py::test_bom';
    const id = chat([
      ['user', 'Build the importer. Use the token ghp_abcdefghijklmnopqrstuvwxyz0123456789.'],
      ['assistant', 'Ran the tests.', [{ id: 'c1', name: 'pytest', status: 'failed', target: '', kind: 'command', command: 'pytest -q', exitCode: 1, detail: output }, { id: 'r', name: 'Thinking', status: '', target: '', kind: 'reasoning', detail: 'private reasoning' }]],
      ...Array.from({ length: 60 }, (_, i) => [['user', `Step ${i} ${'detail '.repeat(60)}`], ['assistant', `Done ${i}. ${'word '.repeat(90)}NEEDLE-${i}`]] as [string, string][]).flat(),
    ]);
    const p = await handoffs.prepare(id, undefined, 'claude-code');
    assert.ok(p.estimate.tokens <= p.budget.tokens, `${p.estimate.tokens} ≤ ${p.budget.tokens}`);
    assert.ok(p.checkpoint.compression.omitted + p.checkpoint.compression.listed > 0, 'not everything fits');
    const file = p.checkpoint.record!.file;
    assert.ok(p.text.includes(file));
    await assert.rejects(stat(file), 'nothing is written before you continue');
    await handoffs.approve(p.id);
    const record = await readFile(file, 'utf8');
    for (let i = 0; i < 60; i++) assert.ok(record.includes(`NEEDLE-${i}\n`), `reply ${i} is in the record`);
    assert.ok(record.includes('FAILED tests/test_io.py::test_bom') && record.includes('case 0 ok') && record.includes('exit code 1'));
    assert.ok(!record.includes('ghp_abcdefghijklmnop') && !record.includes('private reasoning'));
    const lines = record.split('\n');
    assert.equal(lines.length, p.checkpoint.record!.lines);
    for (const m of p.checkpoint.recent) assert.match(lines[m.line! - 1], new RegExp(`^=== #${m.n} · `));
    // Claude Code may read exactly this file, although it is outside the project.
    await f.service.send('claude-code', id, undefined, 'Go on.');
    const run = [...(f.service as any).runs.values()].find((r: any) => r.state.runtime === 'claude-code');
    for (const [toolName, input, behavior] of [['Read', { file_path: file, offset: 100 }, 'allow'], ['Grep', { pattern: 'NEEDLE', path: file }, 'allow'], ['Read', { file_path: path.join(f.root, '..', 'elsewhere', 'for-codex.md') }, 'deny']] as const)
      assert.equal((await (f.service as any).claudePermission(run, f.root, { toolName, input, toolUseId: null })).behavior, behavior, `${toolName} ${JSON.stringify(input)}`);
  } finally {
    await f.close();
  }
});

test('the last command output and attached files travel with the switch', async () => {
  const { f, handoffs, chat } = await setup();
  try {
    const id = chat([['user', 'Fix the test.'], ['assistant', 'It still fails.', [{ id: 'c1', name: 'npm test', status: 'failed', target: '', kind: 'command', command: 'npm test', exitCode: 1, detail: `${'noise\n'.repeat(3000)}TypeError: x is undefined at parse.ts:42` }]]]);
    const first = f.repo.chat(id).messages[0];
    f.repo.db.prepare('UPDATE messages SET contextRefs=? WHERE id=?').run(JSON.stringify([{ id: 'a', name: 'slides.pdf', kind: 'pdf' }]), first.id);
    const p = await handoffs.prepare(id, undefined, 'claude-code');
    assert.match(p.text, /TypeError: x is undefined at parse\.ts:42/);
    assert.match(p.text, /earlier characters left out/);
    assert.match(p.text, /## Attached files[\s\S]*notes notes/);
    assert.ok(!p.checkpoint.warnings.some((w) => /attachment\(s\) stay in Milo/.test(w)));
    await handoffs.approve(p.id);
    assert.ok(f.repo.setting<string[]>(`chat.readableFiles/${id}`, []).includes('C:\\copies\\slides.pdf'));
  } finally {
    await f.close();
  }
});

test('Custom keeps left-out messages out of the record too, and the record can be turned off', async () => {
  const { f, handoffs, chat } = await setup();
  try {
    const id = chat([['user', 'Private thing.'], ['assistant', 'Private answer.'], ['user', 'Public thing.'], ['assistant', 'Public answer.']]);
    const ids = f.repo.chat(id).messages.map((m) => m.id);
    const p = await handoffs.prepare(id, undefined, 'claude-code', { strategy: 'custom', messageIds: ids.slice(2) });
    await handoffs.approve(p.id);
    const record = await readFile(p.checkpoint.record!.file, 'utf8');
    assert.ok(record.includes('Public answer.') && !record.includes('Private'));
    const id2 = chat([['user', 'One.'], ['assistant', 'Two.']]);
    const off = await handoffs.prepare(id2, undefined, 'claude-code', { record: false });
    assert.ok(!off.checkpoint.record && !/The whole conversation, when/.test(off.text));
    await handoffs.approve(off.id);
    assert.deepEqual(f.repo.setting(`chat.readableFiles/${id2}`, []), []);
    // Removing the pointer from the text while reviewing also means no record.
    const id3 = chat([['user', 'One.'], ['assistant', 'Two.']]);
    const edited = await handoffs.prepare(id3, undefined, 'claude-code');
    await handoffs.approve(edited.id, 'Only this sentence.');
    await assert.rejects(stat(edited.checkpoint.record!.file));
  } finally {
    await f.close();
  }
});

test('an agent that says the context is too long gets a compact version, and the message can be sent again', async () => {
  const { f, handoffs, chat } = await setup();
  try {
    const id = chat(Array.from({ length: 60 }, (_, i) => [['user', `Question ${i} ${'why '.repeat(300)}`], ['assistant', `Answer ${i} ${'because '.repeat(400)}`]] as [string, string][]).flat());
    const p = await handoffs.prepare(id, undefined, 'claude-code');
    assert.ok(p.estimate.tokens > 60_000);
    await handoffs.approve(p.id);
    await f.service.send('claude-code', id, undefined, 'Go on.');
    f.claudes[0].event({ type: 'result', ok: false, text: '', error: 'Prompt is too long', usage: { input: null, output: null, contextWindow: null } });
    f.claudes[0].exit(1, true);
    await tick();
    assert.match(f.repo.chat(id).messages.at(-1)!.content, /shorter version.*Send your message again/);
    await f.service.send('claude-code', id, undefined, 'Go on.');
    const again = f.claudes[1].sent!;
    assert.ok(estimateTokens(again) <= 17_000, String(estimateTokens(again)));
    assert.ok(again.includes(p.checkpoint.record!.file), 'and it can still read everything');
  } finally {
    await f.close();
  }
});

test('when an agent has deleted its own session, the new one starts with the saved conversation', async () => {
  const { f, chat } = await setup();
  try {
    const id = chat([['user', 'My project is called Heron.'], ['assistant', 'Noted: Heron.']], 'claude-code');
    f.repo.saveRuntimeSession({ chatId: id, runtime: 'claude-code', route: 'subscription', nativeId: 'gone', workspaceId: null, directory: null, model: null, effort: null } as never);
    await f.service.send('claude-code', id, undefined, 'What is it called?');
    assert.equal(f.claudes[0].sent, 'What is it called?');
    f.claudes[0].event({ type: 'result', ok: false, text: '', error: 'No conversation found with session ID: gone', usage: { input: 0, output: 0, contextWindow: null } });
    f.claudes[0].exit(1, true);
    await tick();
    const again = f.claudes[1].sent!;
    assert.match(again, /^\[Milo context recovery/);
    assert.match(again, /My project is called Heron\./);
    assert.equal(again.split('What is it called?').length, 2, 'the new message is sent once');
    assert.notEqual(f.repo.runtimeSession(id, 'claude-code')!.nativeId, 'gone');
    f.claudes[1].event({ type: 'text', delta: 'Heron.' });
    f.claudes[1].event({ type: 'result', ok: true, text: 'Heron.', error: '', usage: { input: 1, output: 1, contextWindow: 200_000 } });
    f.claudes[1].exit(0, true);
    await tick();
    const messages = f.repo.chat(id).messages;
    assert.equal(messages.filter((m) => m.role === 'user').length, 2, 'no duplicate message');
    assert.equal(messages.at(-1)!.content, 'Heron.');
  } finally {
    await f.close();
  }
});

test('Side Chat sees the reply the main agent is still writing, and the finished one afterwards', async () => {
  const { f, sides, chat } = await setup();
  try {
    const id = chat([['user', 'Explain hashing.'], ['assistant', 'Hashing maps keys to slots.']]);
    const side = sides.create(id, 'claude-code');
    const ask = async (text: string) => {
      const preview = await sides.prepare(side.id);
      await f.service.send('claude-code', side.id, undefined, text);
      const turn = f.claudes.at(-1)!;
      turn.event({ type: 'text', delta: 'ok' });
      turn.event({ type: 'result', ok: true, text: 'ok', error: '', usage: { input: 1, output: 1, contextWindow: 200_000 } });
      turn.exit(0, true);
      await tick();
      return { preview, sent: turn.sent! };
    };
    assert.match((await ask('First?')).sent, /Hashing maps keys to slots/);
    await f.service.send('codex', id, undefined, 'Now explain chaining.');
    f.codex.events!.notification('item/agentMessage/delta', { itemId: 'm', delta: 'Chaining keeps a list in each slot', turnId: 'turn-1' });
    const during = await ask('What did it just say?');
    assert.match(during.sent, /Now explain chaining\./);
    assert.match(during.sent, /unfinished[\s\S]*Chaining keeps a list in each slot/);
    f.codex.events!.notification('item/agentMessage/delta', { itemId: 'm', delta: ' so collisions are fine.', turnId: 'turn-1' });
    const still = await ask('And now?');
    assert.match(still.sent, /no finished messages[\s\S]*so collisions are fine\./);
    f.codex.events!.notification('turn/completed', { turnId: 'turn-1', turn: { id: 'turn-1', status: 'completed' } });
    const after = await ask('Done?');
    assert.match(after.sent, /Chaining keeps a list in each slot so collisions are fine\./);
    assert.ok(!/unfinished/.test(after.sent));
    const record = await readFile(f.repo.setting<string[]>(`chat.readableFiles/${side.id}`, []).find((x) => x.endsWith('main-conversation.md'))!, 'utf8');
    assert.ok(record.includes('Hashing maps keys') && record.includes('collisions are fine'), 'the record holds the whole main conversation');
  } finally {
    await f.close();
  }
});

test('limits: other scripts cost more tokens, long outputs keep their end, and the validator accepts a full package', () => {
  assert.equal(estimateTokens('a'.repeat(400)), 100);
  assert.ok(estimateTokens('తెలుగు'.repeat(100)) >= 600);
  const cut = middleCut(`start${'x'.repeat(100_000)}the error`, 10_000);
  assert.ok(cut.startsWith('start') && cut.endsWith('the error') && cut.length < 10_100);
  for (const m of ['Prompt is too long', "Codex ran out of room in the model's context window.", 'Your input exceeds the context window of this model.', 'contextWindowExceeded']) assert.ok(tooLong(m), m);
  for (const m of ['Invalid API key', 'Usage limit reached', 'read ECONNRESET']) assert.ok(!tooLong(m), m);
  const id = '11111111-1111-4111-8111-111111111111';
  assert.doesNotThrow(() => schemas['handoff.approve'].parse({ id, text: 'x'.repeat(MAX_HANDOFF_CHARS) }));
  assert.throws(() => schemas['handoff.approve'].parse({ id, text: 'x'.repeat(MAX_HANDOFF_CHARS + 1) }));
});
