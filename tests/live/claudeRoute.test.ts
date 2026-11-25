// Opt-in LIVE route check against the REAL installed Claude Code CLI (MILO_LIVE_CLAUDE=1).
// Runs only `claude auth status` (no session, no prompt): a fake API key present in Milo's
// environment must not reach the subscription route; the API-key route must use only its own key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { findCli } from '../../src/main/cliDiscovery';
import { claudeAccount } from '../../src/main/claudeCodeRunner';

const live = process.env.MILO_LIVE_CLAUDE === '1';

test('LIVE Claude Code route check (d): an inherited API key cannot switch the subscription route', { skip: !live, timeout: 120_000 }, async () => {
  const found = await findCli('claude-code');
  assert.ok(found.path, 'Claude Code must be installed');
  const fake = 'sk-ant-milo-test-not-a-real-key-0000000000';
  const saved = { key: process.env.ANTHROPIC_API_KEY, token: process.env.ANTHROPIC_AUTH_TOKEN, oauth: process.env.CLAUDE_CODE_OAUTH_TOKEN };
  process.env.ANTHROPIC_API_KEY = fake;
  process.env.ANTHROPIC_AUTH_TOKEN = fake;
  process.env.CLAUDE_CODE_OAUTH_TOKEN = fake;
  try {
    const subscription = await claudeAccount(found.path!, { route: 'subscription' });
    const apiKey = await claudeAccount(found.path!, { route: 'api-key', key: fake });
    const result = { subscription: subscription.method, apiKeyRoute: apiKey.method };
    const dir = path.resolve('evidence/local/080/claude-live');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'route-check.json'), JSON.stringify(result, null, 2));
    assert.notEqual(subscription.method, 'api_key', 'the inherited key must not be used');
    assert.notEqual(subscription.method, 'oauth_token', 'an inherited OAuth token must not be used');
    assert.equal(apiKey.method, 'api_key', 'the API-key route uses only its own key');
  } finally {
    for (const [name, value] of [['ANTHROPIC_API_KEY', saved.key], ['ANTHROPIC_AUTH_TOKEN', saved.token], ['CLAUDE_CODE_OAUTH_TOKEN', saved.oauth]] as const)
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
  }
});
