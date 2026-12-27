import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, unlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import type { Evaluate } from '../../src/main/autoRouter';
import { JevService } from '../../src/main/jevService';
import { fakeJevKey } from '../support/jevKey';
import { autoFixture, json, step } from '../support/autoFixture';

test('Milo picks the agents without a key, Jev with one, and the user’s choice is kept', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-picker-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const open = async () => {
    const jev = new JevService(repo, root);
    await jev.load();
    return jev;
  };
  try {
    let jev = await open();
    assert.equal(jev.status().picker, 'milo');
    assert.throws(() => jev.choose('jev'), /needs a key/);
    const file = await fakeJevKey(root);
    jev = await open();
    assert.equal(jev.status().picker, 'jev');
    assert.equal(jev.choose('milo').picker, 'milo');
    assert.equal(jev.status().keyPresent, true, 'the key stays');
    assert.equal((await open()).status().picker, 'milo');
    // Without its key Jev is never the one, whatever was chosen before.
    jev.choose('jev');
    await unlink(file);
    assert.equal((await open()).status().picker, 'milo');
  } finally {
    repo.close();
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
  }
});

test('a switch counts from the next choice on, and Jev is not asked any more', async () => {
  let who = 'jev';
  let asked = 0;
  const evaluate: Evaluate = async () => {
    asked++;
    throw Error('stand-in');
  };
  const f = await autoFixture(
    (t) => {
      if (t.role === 'lead' && /You lead|plan/i.test(t.text) && t.text.includes('"steps"')) return json({ title: 'T', summary: 's', steps: [step('one')], prompt: 'Build one.' });
      return json({ verdict: 'accept', reason: 'ok' });
    },
    null,
    { jev: () => (who === 'jev' ? evaluate : null), picker: { hasKey: () => true, choose: (p: string) => (who = p) } },
  );
  try {
    assert.deepEqual([f.auto.view(f.chatId).picker, f.auto.view(f.chatId).jevKey], ['jev', true]);
    const view = f.auto.picker(f.chatId, 'milo');
    assert.deepEqual([view.picker, view.jevKey], ['milo', true]);
    f.auto.start(f.chatId, 'x', { installs: false });
    for (const end = Date.now() + 20_000; !f.run()?.lead && Date.now() < end; ) await new Promise((r) => setTimeout(r, 10));
    assert.ok(f.run().lead);
    assert.equal(f.run().lead!.by, 'rules');
    assert.doesNotMatch(f.run().lead!.why, /Jev/);
    assert.equal(asked, 0);
    await f.auto.stop(f.chatId);
  } finally {
    await f.close();
  }
});
