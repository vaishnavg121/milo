import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Repository } from '../../src/main/database';
import { conversationTitle } from '../../src/shared/conversationTitle';
import { compareModels, compareProviders } from '../../src/shared/modelOrder';
test('unsent drafts stay outside history, promote atomically, preserve projects and manual titles', () => {
  const r = new Repository(':memory:');
  try {
    const p = r.createProject('Project', '', null);
    const d = r.beginChat(p.id);
    for (let i = 0; i < 5; i++) assert.equal(r.beginChat(p.id).id, d.id);
    r.saveSetting(`chat.draft/${d.id}`, 'hello');
    assert.equal(r.snapshot().chats.length, 0);
    assert.equal(r.search('hello').length, 0);
    assert.throws(() => r.submitDraft(d.id, '  '));
    assert.equal(r.snapshot().chats.length, 0);
    r.submitDraft(d.id, 'hello', true, {
      providerId: 'fixture',
      modelId: 'fixture',
      agentId: 'build',
      variantId: 'deep-review',
    });
    r.submitDraft(d.id, 'hello', true);
    const saved = r.chat(d.id);
    assert.equal(saved.chat.title, 'Hello');
    assert.equal(saved.chat.projectId, p.id);
    assert.equal(saved.messages.length, 1);
    assert(r.pendingFirst(d.id));
    assert.equal(saved.pendingConfiguration?.variantId, 'deep-review');
    r.updateChat({ id: d.id, title: 'Untitled chat' });
    r.autoTitle(d.id, 'different title');
    assert.equal(r.chat(d.id).chat.title, 'Untitled chat');
    const legacy = r.createChat('Untitled chat');
    r.saveMessage(legacy.id, 'Leave explicit names alone');
    assert.equal(r.chat(legacy.id).chat.title, 'Untitled chat');
  } finally {
    r.close();
  }
});
test('local titles handle opening instructions, markdown, multilingual input and non-language fallback', () => {
  assert.equal(conversationTitle('hello'), 'Hello');
  assert.equal(
    conversationTitle('Help me build a portfolio website.'),
    'Build a portfolio website',
  );
  assert.equal(
    conversationTitle('Implement a calculator with unit tests'),
    'A calculator with unit tests',
  );
  assert.equal(conversationTitle('Explain binary search in C++'), 'Binary search in C++');
  assert.equal(
    conversationTitle('**Create a Python calculator with tests.**'),
    'Create a Python calculator with tests',
  );
  assert.equal(conversationTitle('如何实现二分查找'), '如何实现二分查找');
  assert.match(conversationTitle('```log\n123 ERROR\n```'), /^Conversation/);
  assert.equal(conversationTitle('My shop sells three lamps: Moon (20 euros), Sun (35 euros)'), 'My shop sells three lamps');
  assert.equal(conversationTitle('Add a list (sorted) to the page'), 'Add a list (sorted) to the page');
  assert.equal(conversationTitle('Hi! Which day is it'), 'Hi! Which day is it');
  assert.equal(conversationTitle('A small page for one person that counts glasses of water'), 'A small page for one person');
  assert.equal(conversationTitle('Add a file hours.html with a small table of our hours'), 'Add a file hours.html');
  assert.equal(conversationTitle('@Codex make a page about our shop. @Free make another'), 'Make a page about our shop');
  assert.equal(conversationTitle('@Codex and @Claude-2, compare both'), 'Compare both');
  assert.equal(conversationTitle('In one sentence: why is the sky blue?'), 'Why is the sky blue');
  assert.equal(conversationTitle('Which day of the week was 1 January 2000?'), 'Which day of the week');
  assert(conversationTitle('a '.repeat(100)).length <= 64);
});

test('configured discovery ordering uses metadata and rejects non-text output readiness', () => {
  const base = {
    inProject: true,
    enabled: true,
    auth: 'configured',
    capabilities: { tools: true, input: ['text'], output: ['text'] },
    favorite: false,
    recentAt: null,
    readiness: 'CONFIGURED',
    verification: null,
    providerId: 'z',
    id: 'a',
    name: 'Z',
  } as any;
  const setup = { ...base, providerId: 'a', auth: 'required', readiness: 'AUTH_REQUIRED' };
  const favorite = { ...base, id: 'favorite', favorite: true };
  assert.deepEqual(
    [setup, base, favorite].sort(compareModels).map((m) => m.id),
    ['favorite', 'a', 'a'],
  );
  const verified = { ...base, id: 'verified', readiness: 'VERIFIED', verification: { state: 'VERIFIED', at: new Date().toISOString() } };
  assert(compareModels(verified, favorite) < 0, 'verified readiness precedes configured favorites');
  const unavailable = {
    ...base,
    id: 'image',
    capabilities: { ...base.capabilities, output: ['image'] },
  };
  assert(compareModels(base, unavailable) < 0);
  const provider = {
    id: 'z',
    name: 'Z',
    auth: 'configured',
    enabled: true,
    inProject: true,
    connected: true,
  } as any;
  assert(
    compareProviders(provider, {
      ...provider,
      id: 'a',
      name: 'A',
      auth: 'required',
      connected: false,
    }) < 0,
  );
});
