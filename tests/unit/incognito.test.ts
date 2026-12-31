import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AttachmentService } from '../../src/main/attachments';
import { Repository } from '../../src/main/database';
import { Incognito, type NativeSession } from '../../src/main/incognito';

const WORD = 'zebrafish';
const session = '0f0e0d0c-1111-4222-8333-444455556666';
const other = '0f0e0d0c-1111-4222-8333-444455557777';

test('an incognito conversation is in no list, and closing it leaves nothing of it', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'milo-incognito-'));
  const file = path.join(dir, 'milo.sqlite3');
  const repo = new Repository(file);
  try {
    const home = path.join(dir, 'home');
    for (const id of [session, other]) {
      mkdirSync(path.join(home, 'projects', 'C--x', id), { recursive: true });
      writeFileSync(path.join(home, 'projects', 'C--x', `${id}.jsonl`), WORD);
      mkdirSync(path.join(home, 'file-history', id), { recursive: true });
    }
    let running = false;
    const removed: string[] = [];
    const incognito = new Incognito(repo, { remove: async (id) => repo.removeChat(id), openCode: async (id) => running && Boolean(removed.push(id)), home: (_: NativeSession) => home });
    const chat = await incognito.open();
    assert.equal((await incognito.open()).id, chat.id, 'there is only one');
    const usual = repo.beginChat(null, false);
    assert.notEqual(usual.id, chat.id, 'a new usual chat is never the incognito one');

    const files = new AttachmentService(repo, path.join(dir, 'files'));
    const [kept] = await files.take(usual.id, [{ name: 'both.txt', data: Buffer.from('in both') }]);
    const mine = await files.take(chat.id, [{ name: 'a.txt', data: Buffer.from(`only here ${WORD}`) }, { name: 'both.txt', data: Buffer.from('in both') }]);
    repo.saveSetting(`chat.draft/${chat.id}`, WORD);
    repo.submitDraft(chat.id, `A secret about ${WORD}`);
    repo.saveMessage(chat.id, `More about ${WORD}`);
    repo.saveRuntimeSession({ chatId: chat.id, runtime: 'claude-code', route: 'subscription', nativeId: session, workspaceId: null, directory: dir, model: null, effort: null });
    repo.forgetRuntimeSessions(chat.id);
    repo.saveSetting('tells.phone', [{ chatId: chat.id, text: 'x' }, { chatId: usual.id, text: 'y' }]);
    repo.saveSetting('sidechat.parent/side', chat.id);

    const seen = repo.snapshot();
    assert.equal(seen.incognito?.id, chat.id);
    assert.ok(!seen.chats.some((c) => c.id === chat.id));
    assert.ok(!JSON.stringify(seen.activity).includes(WORD) && !seen.activity.some((a) => a.itemId === chat.id));
    assert.deepEqual(repo.search(WORD), []);
    assert.equal(repo.chat(chat.id).chat.title, 'Incognito chat');
    assert.ok(repo.isIncognito('side') && !repo.isIncognito(usual.id));

    await files.erase(mine.map((a) => a.id));
    await incognito.close(chat.id);
    assert.equal(repo.snapshot().incognito, null);
    assert.throws(() => repo.chat(chat.id));
    assert.deepEqual(repo.setting('tells.phone', []), [{ chatId: usual.id, text: 'y' }]);
    assert.equal(files.list(usual.id)[0].id, kept.id);
    assert.equal((await files.preview(usual.id, kept.id)).text?.trim(), 'in both');
    assert.ok(!existsSync(path.join(home, 'projects', 'C--x', `${session}.jsonl`)) && !existsSync(path.join(home, 'file-history', session)));
    assert.ok(existsSync(path.join(home, 'projects', 'C--x', `${other}.jsonl`)) && existsSync(path.join(home, 'file-history', other)), 'other sessions stay');
    for (const name of [...['milo.sqlite3', 'milo.sqlite3-wal'].map((n) => path.join(dir, n)), ...readdirSync(path.join(dir, 'files')).map((n) => path.join(dir, 'files', n))])
      if (existsSync(name)) assert.ok(!readFileSync(name).includes(WORD), `${path.basename(name)} still has it`);

    // OpenCode was not running: its session goes at the next start.
    repo.saveSetting('incognito.later', { native: [], remote: ['ses_1'] });
    await incognito.tidy();
    assert.deepEqual(removed, []);
    running = true;
    const left = await incognito.open();
    await incognito.tidy();
    assert.deepEqual(removed, ['ses_1']);
    assert.throws(() => repo.chat(left.id), 'one that a crash left behind is deleted at the start');
  } finally {
    repo.close?.();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
