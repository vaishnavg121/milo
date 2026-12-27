import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Repository } from '../../src/main/database';
import { AttachmentService } from '../../src/main/attachments';
import { NextMessages } from '../../src/main/nextMessages';
import { brief, workLine } from '../../src/main/agentNews';
import { cliServiceFixture } from '../support/cliServiceFixture';

const soon = () => new Promise((r) => setTimeout(r, 10));

function fixture() {
  const repo = new Repository(':memory:');
  const chat = repo.createChat('Waiting').id;
  const state = { busy: true, refuse: '', sent: [] as { text: string; attachments: string[] }[], failed: [] as string[], during: null as null | (() => void) };
  const attachments = new AttachmentService(repo, '/nowhere');
  const file = { id: 'f1', name: 'notes.txt', size: 3, mime: 'text/plain', kind: 'text' as const };
  repo.saveSetting('attachment/f1', { ...file, blob: 'x' });
  repo.saveSetting(`attachments.draft/${chat}`, [file]);
  const make = () =>
    new NextMessages(repo, {
      busy: () => state.busy,
      send: async (id, m) => {
        // The files are where a message sent now looks for them.
        attachments.refs(id, m.attachments);
        state.during?.();
        if (state.refuse) throw Error(state.refuse);
        attachments.submitted(id, 'remote', attachments.refs(id, m.attachments));
        state.sent.push({ text: m.text, attachments: m.attachments });
        state.busy = true;
      },
      attachments,
      changed: () => {},
      failed: (_id, why) => void state.failed.push(why),
    });
  return { repo, chat, state, attachments, make };
}

test('waiting messages go one after the other, each after a finished answer, with their files', async () => {
  const { repo, chat, state, attachments, make } = fixture();
  const next = make();
  next.add(chat, 'first', undefined, ['f1']);
  next.add(chat, 'second');
  assert.deepEqual(attachments.list(chat), [], 'the file left the message box');
  assert.equal(next.waits(chat), true);
  await soon();
  assert.equal(state.sent.length, 0, 'nothing goes while the agent works');
  state.busy = false;
  await next.ended(chat, 'finished');
  assert.deepEqual(state.sent, [{ text: 'first', attachments: ['f1'] }]);
  assert.deepEqual(next.view(chat).items.map((i) => i.text), ['second']);
  assert.deepEqual(attachments.list(chat), []);
  state.busy = false;
  await next.ended(chat, 'finished');
  assert.deepEqual(state.sent.map((s) => s.text), ['first', 'second']);
  assert.equal(repo.setting(`chat.next/${chat}`, null), null);
  repo.close();
});

test('after Stop or a failure they stay until the user sends them', async () => {
  const { repo, chat, state, make } = fixture();
  const next = make();
  next.add(chat, 'later');
  state.busy = false;
  await next.ended(chat, 'stopped');
  assert.equal(state.sent.length, 0);
  assert.equal(next.waits(chat), false);
  assert.match(next.view(chat).held, /You stopped/);
  // Another answer that finishes does not send what was held.
  await next.ended(chat, 'finished');
  assert.equal(state.sent.length, 0);
  await next.send(chat);
  assert.deepEqual(state.sent.map((s) => s.text), ['later']);
  repo.close();
});

test('a message that could not be sent keeps its place and its files, and says why', async () => {
  const { repo, chat, state, attachments, make } = fixture();
  const next = make();
  next.add(chat, 'with a file', undefined, ['f1']);
  state.busy = false;
  state.refuse = 'Codex is working in this folder in another conversation.';
  await next.ended(chat, 'finished');
  assert.deepEqual(state.failed, [state.refuse]);
  assert.equal(next.view(chat).held, state.refuse);
  assert.deepEqual(next.view(chat).items[0].attachments.map((a) => a.name), ['notes.txt']);
  assert.deepEqual(attachments.list(chat), []);
  // Taken back for editing, the file is in the message box again.
  assert.equal(next.take(chat, next.view(chat).items[0].id, true).text, 'with a file');
  assert.deepEqual(attachments.list(chat).map((a) => a.id), ['f1']);
  assert.deepEqual(next.view(chat).items, []);
  repo.close();
});

test('the agent finishing first, a second trigger, and a message on its way are all safe', async () => {
  const { repo, chat, state, make } = fixture();
  const next = make();
  state.busy = false;
  state.during = () => {
    const id = next.view(chat).sending!;
    assert.throws(() => next.take(chat, id, false), /already on its way/);
    void next.ended(chat, 'finished');
    next.add(chat, 'written meanwhile');
  };
  next.add(chat, 'too late to wait');
  await soon();
  assert.deepEqual(state.sent.map((s) => s.text), ['too late to wait']);
  assert.deepEqual(next.view(chat).items.map((i) => i.text), ['written meanwhile']);
  repo.close();
});

test('after a restart nothing goes by itself, and at most ten wait', async () => {
  const { repo, chat, state, make } = fixture();
  const next = make();
  for (let i = 0; i < 10; i++) next.add(chat, `message ${i}`);
  assert.throws(() => next.add(chat, 'one more'), /At most 10/);
  state.busy = false;
  const again = make();
  assert.match(again.view(chat).held, /Milo was closed/);
  await again.ended(chat, 'finished');
  assert.equal(state.sent.length, 0);
  repo.close();
});

test('an agent tells when it starts, asks, goes on and ends', async () => {
  const told: [string, string][] = [];
  const f = await cliServiceFixture({ turn: (n) => void told.push([n.kind, n.title]) });
  try {
    const chat = f.repo.createChat('Told').id;
    f.repo.saveSetting(`chat.runtime/${chat}`, 'claude-code');
    await f.service.send('claude-code', chat, undefined, 'hello');
    const run = (f.service as any).liveRun(chat);
    const asked = (f.service as any).ask(run, { id: 'a', kind: 'command', title: 'Run npm test', detail: '', paths: [], choices: ['accept', 'decline'] });
    f.service.approve('claude-code', chat, 'a', 'accept');
    await asked;
    await f.service.stop(chat);
    f.claudes[0].exit(0, false);
    await soon();
    assert.deepEqual(told, [['started', 'Claude Code started'], ['asks', 'Claude Code needs your approval'], ['answered', 'Claude Code goes on'], ['stopped', 'Claude Code stopped']]);
  } finally {
    await f.close();
  }
});

test('notifications say it in plain words', () => {
  assert.equal(brief('## Done\n\n- I **fixed** the [login page](https://a.example) in `login.ts`.\n```ts\nlong code\n```\nTests pass.'), 'Done I fixed the login page in login.ts. Tests pass.');
  assert.ok(brief('word '.repeat(100)).length <= 161);
  assert.equal(workLine([]), 'Nothing is running');
  assert.equal(workLine([{ asks: false }]), '1 agent is working');
  assert.equal(workLine([{ asks: false }, { asks: false }, { asks: true }]), '2 agents are working, 1 agent waits for you');
});
