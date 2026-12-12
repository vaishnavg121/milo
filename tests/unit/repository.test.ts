import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migration1, migration2, migration3, migration4, migration5, migration6, migration7, Repository } from '../../src/main/database';
import { schemas } from '../../src/shared/validation';
import {
  externalURL,
  isTrustedFrame,
  resourcePath,
  restoreBounds,
  selectedDirectory,
} from '../../src/main/policy';

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), 'milo-unit-'));
  const file = join(directory, 'test.sqlite3');
  const repository = new Repository(file);
  return {
    repository,
    directory,
    file,
    close: () => {
      repository.close();
      rmSync(directory, { recursive: true, force: true });
    },
  };
}

test('last conversation metadata survives navigation and reopening without a schema migration', () => {
  const f = fixture();
  let repository = f.repository;
  try {
    const chat = repository.createChat('Keep this conversation');
    repository.saveSetting('ui.lastConversation', chat.id);
    repository.saveSetting('ui.route', { page: 'settings' });
    repository.close();
    repository = new Repository(f.file);
    assert.equal(repository.snapshot().lastConversationId, chat.id);
    repository.removeChat(chat.id);
    assert.equal(repository.snapshot().lastConversationId, null);
    assert.equal((repository.db.prepare('PRAGMA user_version').get() as any).user_version, 8);
  } finally {
    repository.close();
    rmSync(f.directory, { recursive: true, force: true });
  }
});
test('migrations initialize once and preserve existing data after reopen', () => {
  const f = fixture();
  const project = f.repository.createProject('Compass', 'A design notebook', null);
  const chat = f.repository.createChat('Architecture', project.id);
  f.repository.saveMessage(chat.id, 'SQLite WAL is enabled.');
  f.repository.close();
  const reopened = new Repository(f.file);
  try {
    assert.equal(reopened.project(project.id).name, 'Compass');
    assert.equal(reopened.chat(chat.id).messages[0].content, 'SQLite WAL is enabled.');
    assert.equal((reopened.db.prepare('PRAGMA user_version').get() as any).user_version, 8);
    assert.equal((reopened.db.prepare('PRAGMA foreign_keys').get() as any).foreign_keys, 1);
  } finally {
    reopened.close();
    rmSync(f.directory, { recursive: true, force: true });
  }
});
test('unsupported future schema is rejected without downgrading', () => {
  const f = fixture();
  f.repository.close();
  const db = new DatabaseSync(f.file);
  db.exec('PRAGMA user_version=99');
  db.close();
  assert.throws(() => new Repository(f.file), /newer application/);
  const check = new DatabaseSync(f.file);
  assert.equal((check.prepare('PRAGMA user_version').get() as any).user_version, 99);
  check.close();
  rmSync(f.directory, { recursive: true, force: true });
});
test('chat rename, pin, reassociation, message metadata, and deletion', () => {
  const f = fixture();
  try {
    const p = f.repository.createProject('Project', '', null);
    const c = f.repository.createChat();
    f.repository.updateChat({ id: c.id, title: 'Pinned note', pinned: true, projectId: p.id });
    const m = f.repository.saveMessage(c.id, '# Hello\n```ts\nconst n = 3;\n```');
    assert.equal(m.role, 'user');
    assert.equal(m.agentId, null);
    assert.equal(m.state, 'complete');
    assert.deepEqual(m.toolEvents, []);
    assert.deepEqual(m.contextRefs, []);
    assert.equal(f.repository.snapshot().chats[0].pinned, true);
    assert.equal(f.repository.chat(c.id).chat.projectId, p.id);
    f.repository.updateChat({ id: c.id, pinned: false, projectId: null });
    assert.equal(f.repository.chat(c.id).chat.projectId, null);
    assert.equal(f.repository.removeChat(c.id), true);
    assert.throws(() => f.repository.chat(c.id), /no longer exists/);
    assert.equal((f.repository.db.prepare('SELECT count(*) n FROM messages').get() as any).n, 0);
  } finally {
    f.close();
  }
});
test('removing project metadata preserves its filesystem and conversations', () => {
  const f = fixture();
  try {
    const sentinel = join(f.directory, 'actual-source.txt');
    writeFileSync(sentinel, 'leave this untouched');
    const project = f.repository.createProject(
      'Linked',
      'Local repository',
      selectedDirectory(f.directory),
    );
    const c = f.repository.createChat('Keep this chat', project.id);
    f.repository.saveMessage(c.id, 'Keep this note');
    f.repository.updateProject(project.id, 'Renamed', 'New description');
    assert.equal(f.repository.project(project.id).directory, f.directory);
    f.repository.removeProject(project.id);
    assert.equal(readFileSync(sentinel, 'utf8'), 'leave this untouched');
    assert.equal(f.repository.chat(c.id).chat.projectId, null);
    assert.equal(f.repository.chat(c.id).messages.length, 1);
  } finally {
    f.close();
  }
});
test('search queries persisted project descriptions, titles, and saved messages', () => {
  const f = fixture();
  try {
    const p = f.repository.createProject('Project alpha', 'Lighthouse design language', null);
    const c = f.repository.createChat('Lighthouse architecture', p.id);
    f.repository.saveMessage(c.id, 'Use a lighthouse as a metaphor for guidance.');
    assert.deepEqual(
      f.repository.search('lighthouse').map((r) => r.kind),
      ['project', 'chat', 'message'],
    );
    assert.equal(f.repository.search('lighthouse')[2].chatId, c.id);
    assert.equal(f.repository.search("' OR 1=1 --").length, 0);
    assert.equal(f.repository.search('%').length, 0);
    assert.equal(f.repository.search('').length, 0);
  } finally {
    f.close();
  }
});
test('settings and window placement survive restart', () => {
  const f = fixture();
  f.repository.updatePreferences({
    theme: 'warm',
    motion: 'reduced',
    sidebarCollapsed: true,
    sendWithEnter: false,
  });
  f.repository.saveSetting('window', { x: 100, y: 100, width: 1110, height: 730, maximized: true });
  f.repository.close();
  const next = new Repository(f.file);
  assert.deepEqual(next.preferences(), {
    theme: 'warm',
    motion: 'reduced',
    sidebarCollapsed: true,
    sendWithEnter: false,
  });
  assert.equal(next.setting<any>('window', null).width, 1110);
  next.close();
  rmSync(f.directory, { recursive: true, force: true });
});
test('failed transactions roll back all writes', () => {
  const f = fixture();
  try {
    assert.throws(() =>
      f.repository.transaction(() => {
        f.repository.db.exec("INSERT INTO settings VALUES('temporary','true')");
        throw new Error('rollback');
      }),
    );
    assert.equal(f.repository.setting('temporary', null), null);
    assert.throws(() => f.repository.createChat('Invalid project', 'missing'));
    assert.equal(f.repository.snapshot().chats.length, 0);
  } finally {
    f.close();
  }
});
test('first saved note supplies a title without inventing an assistant response', () => {
  const f = fixture();
  try {
    const c = f.repository.createChat();
    f.repository.saveMessage(c.id, '# My local idea');
    assert.equal(f.repository.chat(c.id).chat.title, 'My local idea');
    assert.deepEqual(
      f.repository.chat(c.id).messages.map((m) => m.role),
      ['user'],
    );
  } finally {
    f.close();
  }
});
test('IPC schemas reject arbitrary paths, roles, commands, malformed IDs, and oversized content', () => {
  assert.equal(
    schemas['project.create'].safeParse({ name: 'A', description: '', directory: 'C:\\secret' })
      .success,
    false,
  );
  assert.equal(schemas['chat.get'].safeParse({ id: '../data' }).success, false);
  assert.equal(
    schemas['message.save'].safeParse({
      chatId: crypto.randomUUID(),
      content: 'hello',
      role: 'assistant',
    }).success,
    false,
  );
  assert.equal(
    schemas['message.save'].safeParse({ chatId: crypto.randomUUID(), content: 'a'.repeat(100001) })
      .success,
    false,
  );
  assert.equal(
    schemas['preferences.update'].safeParse({ apiKey: 'never-store-this' }).success,
    false,
  );
  assert.equal(
    schemas['project.create'].safeParse({ name: '   ', description: '' }).success,
    false,
  );
});
test('only exact app or loopback development main-frame URLs are trusted', () => {
  assert.equal(isTrustedFrame('milo://app/index.html'), true);
  for (const url of [
    'https://evil.example/',
    'file:///C:/index.html',
    'milo://evil/index.html',
    'milo://app/other.html',
  ])
    assert.equal(isTrustedFrame(url), false);
  assert.equal(isTrustedFrame('http://localhost:5173/', 'http://localhost:5173'), true);
  assert.equal(isTrustedFrame('http://localhost:5174/', 'http://localhost:5173'), false);
  assert.equal(isTrustedFrame('http://localhost:5173/attack', 'http://localhost:5173'), false);
});
test('custom protocol prevents resource path escape and external handlers reject executable schemes', () => {
  const root = join(tmpdir(), 'milo-resources');
  assert.equal(resourcePath('milo://app/assets/index.js', root), join(root, 'assets/index.js'));
  for (const url of [
    'milo://app/..%2f..%2fsecret',
    'milo://evil/index.html',
    'milo://app/C:%5cfile',
    'milo://app/%00',
  ])
    assert.throws(() => resourcePath(url, root));
  for (const value of [
    'file:///C:/Windows/system32/cmd.exe',
    'javascript:alert(1)',
    'ms-settings:privacy',
    'https://user:password@example.com',
  ])
    assert.throws(() => externalURL(value));
  assert.equal(externalURL('https://example.com/docs'), 'https://example.com/docs');
});
test('window restoration corrects offscreen and invalid dimensions', () => {
  const displays = [{ x: 0, y: 0, width: 1440, height: 900 }];
  assert.equal(
    restoreBounds({ x: 99999, y: 99999, width: 1800, height: 1000, maximized: false }, displays).x,
    undefined,
  );
  assert.equal(
    restoreBounds({ x: 100, y: 100, width: 1200, height: 700, maximized: true }, displays)
      .maximized,
    true,
  );
  assert.equal(restoreBounds({ width: NaN, height: 800, maximized: false }, displays).width, 1280);
});

test('v1 to v2 additive migration preserves existing chat, project and preferences', () => {
  const directory = mkdtempSync(join(tmpdir(), 'milo-v1-migration-'));
  const file = join(directory, 'old.sqlite3');
  const db = new DatabaseSync(file);
  db.exec(migration1);
  db.exec('PRAGMA user_version=1');
  db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?)').run(
    'project',
    'Preserved',
    'Description',
    null,
    '2026-01-01',
    '2026-01-01',
  );
  db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run(
    'chat',
    'Old notes',
    'project',
    1,
    '2026-01-01',
    '2026-01-01',
  );
  db.prepare('INSERT INTO settings VALUES(?,?)').run(
    'test.preference',
    JSON.stringify({ theme: 'forest' }),
  );
  db.close();
  const repo = new Repository(file);
  try {
    assert.equal(repo.project('project').name, 'Preserved');
    assert.equal(repo.chat('chat').chat.pinned, true);
    assert.deepEqual(repo.setting('test.preference', null), { theme: 'forest' });
    assert.equal(repo.db.prepare('SELECT COUNT(*) AS n FROM agent_sessions').get()?.n, 0);
  } finally {
    repo.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('v2 to v3 preserves sessions, old response metadata and user preferences', () => {
  const root = mkdtempSync(join(tmpdir(), 'milo-v2-upgrade-'));
  const file = join(root, 'data.sqlite3');
  const db = new DatabaseSync(file);
  db.exec(migration1 + migration2);
  db.exec(`INSERT INTO chats VALUES('chat','Existing agent conversation',NULL,1,'created','updated');
    INSERT INTO messages(id,chatId,content,role,agentId,modelId,createdAt) VALUES('message','chat','Original response','assistant','build','original-model','created');
    INSERT INTO agent_sessions VALUES('session','chat',NULL,'workspace','C:/fixture','provider','original-model','build','native-session','Existing agent conversation','idle','created','updated',NULL,NULL,'');
    INSERT INTO settings VALUES('theme','"aurora"'); PRAGMA user_version=2;`);
  db.close();
  const repo = new Repository(file);
  try {
    const session: any = repo.db.prepare('SELECT * FROM agent_sessions').get();
    assert.equal(session.remoteId, 'native-session');
    assert.equal(session.modelId, 'original-model');
    assert.equal(session.variantId, null);
    assert.equal(repo.chat('chat').messages[0].content, 'Original response');
    assert.equal(repo.chat('chat').messages[0].execution, null);
    assert.equal(repo.setting('theme', ''), 'aurora');
    assert.equal((repo.db.prepare('PRAGMA user_version').get() as any).user_version, 8);
  } finally {
    repo.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('migration 8 preserves a v7 reviewed queue and isolated conversation bindings after reopen', () => {
  const root = mkdtempSync(join(tmpdir(), 'milo-v7-qa-'));
  const file = join(root, 'legacy.sqlite3');
  const legacy = new DatabaseSync(file);
  legacy.exec(migration1 + migration2 + migration3 + migration4 + migration5 + migration6 + migration7);
  legacy.exec(`INSERT INTO chats VALUES('qa-main','Saved requirements',NULL,0,'2026-01-01','2026-01-01');
    INSERT INTO messages(id,chatId,content,role,createdAt) VALUES('qa-message','qa-main','Use the corrected requirement.','user','2026-01-01');
    PRAGMA user_version=7;`);
  const save = legacy.prepare('INSERT INTO settings VALUES(?,?)');
  const reviewed = { text: 'Use the corrected requirement.', handoffId: 'qa-review' };
  save.run('chat.pendingContext/qa-main/claude-code', JSON.stringify(reviewed));
  save.run('chat.project/qa-main', JSON.stringify({ kind: 'none' }));
  legacy.close();
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const repo = new Repository(file);
      try {
        assert.equal(repo.db.prepare('PRAGMA user_version').get()?.user_version, 8);
        assert.equal(repo.db.prepare('PRAGMA integrity_check').get()?.integrity_check, 'ok');
        assert.equal(repo.chat('qa-main').messages[0].content, reviewed.text);
        assert.deepEqual(repo.setting('chat.pendingContext/qa-main/claude-code', null), reviewed);
        assert.deepEqual(repo.setting('chat.project/qa-main', null), { kind: 'none' });
      } finally { repo.close(); }
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('browser URLs exclude privileged schemes and embedded credentials', async () => {
  const { previewURL } = await import('../../src/main/policy');
  assert.equal(previewURL('http://localhost:3000'), 'http://localhost:3000/');
  assert.equal(previewURL('https://example.com'), 'https://example.com/');
  for (const value of [
    'file:///C:/secret',
    'milo://app/index.html',
    'javascript:alert(1)',
    'https://user:secret@example.com',
  ])
    assert.throws(() => previewURL(value));
});
