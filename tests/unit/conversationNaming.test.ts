import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Repository } from '../../src/main/database';
import { AgentRepository } from '../../src/main/agentRepository';
import type { Message } from '../../src/shared/contracts';
test('bound untitled sessions adopt the first user line while fresh chats and explicit names stay independent', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'milo061-title-')),
    repo = new Repository(path.join(root, 'data.sqlite3'));
  try {
    const chat = repo.createChat(),
      fresh = repo.createChat(),
      store = new AgentRepository(repo);
    const session = store.create({
      chatId: chat.id,
      projectId: null,
      workspaceId: randomUUID(),
      directory: root,
      providerId: 'fixture',
      modelId: 'fixture',
      agentId: 'build',
      variantId: null,
      remoteId: randomUUID(),
      title: 'OpenCode conversation',
    });
    const message: Message = {
      id: randomUUID(),
      chatId: chat.id,
      content: '# Fix the parser\nMore detail stays in the message.',
      role: 'user',
      agentId: 'build',
      modelId: 'fixture',
      accountId: null,
      state: 'complete',
      toolEvents: [],
      contextRefs: [],
      createdAt: new Date().toISOString(),
    };
    store.save(session, [message]);
    assert.equal(repo.chat(chat.id).chat.title, 'Fix the parser');
    assert.equal(repo.chat(chat.id).chat.agentSessionId, session.id);
    assert.equal(repo.chat(fresh.id).messages.length, 0);
    assert.equal(repo.chat(fresh.id).chat.title, 'Untitled chat');
    repo.updateChat({ id: chat.id, title: 'My explicit title' });
    store.save(session, [message]);
    assert.equal(repo.chat(chat.id).chat.title, 'My explicit title');
  } finally {
    repo.close();
    rmSync(root, { recursive: true, force: true });
  }
});
