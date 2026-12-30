import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { cliServiceFixture } from '../support/cliServiceFixture';
import { AccountHub } from '../../src/main/accountHub';
import { Repository } from '../../src/main/database';
import { claudeSignInLink, waitForLink } from '../../src/main/signInLink';
import { CodexAppServer, codexArguments } from '../../src/main/codexAppServer';
import { runtimeEnvironment, type RouteCredential } from '../../src/main/cliRuntimeEnv';
import { schemas as operationSchemas } from '../../src/shared/validation';
import type { CliRoute } from '../../src/shared/runtimes';

type Home = { credential: RouteCredential; signedIn: boolean; email: string; sent: string[]; threads: number; live: number; logouts: number; turn: null | { notification: (m: string, p: any) => void }; closed: string[]; blocked?: string; hold?: boolean; abandon?: () => void };

/** The real service with one stand-in Codex per credential, as each account has a process and folder of its own. */
async function fixture(options: { idleAccountMs?: number } = {}) {
  const homes = new Map<string, Home>();
  const removed: string[] = [];
  const recovered: string[] = [];
  const opened: string[] = [];
  const home = (credential: RouteCredential) => {
    const existing = homes.get(credential.route);
    if (existing) return existing;
    const made: Home = { credential, signedIn: credential.route === 'subscription', email: `${credential.route}@example.invalid`, sent: [], threads: 0, live: 0, logouts: 0, turn: null, closed: [] };
    homes.set(credential.route, made);
    return made;
  };
  const f = await cliServiceFixture({
    timing: { idleAccountMs: options.idleAccountMs },
    openUrl: async (url) => void opened.push(url),
    unpublish: (runtime, route) => removed.push(`${runtime}:${route}`),
    recover: async (_chat, _ws, _runtime, exclude) => {
      recovered.push(exclude);
      return { text: 'SAVED HISTORY', files: [] };
    },
    makeCodex: (_exe, credential, closed) => {
      const h = home(credential);
      h.live++;
      const opened = new Set<string>();
      const account = () => ({ checked: true, checkedAt: new Date().toISOString(), signedIn: h.signedIn, method: h.signedIn ? 'chatgpt' : 'none', plan: h.signedIn ? 'plus' : null, error: '', email: h.signedIn ? h.email : null });
      const server = {
        stopped: false,
        start: async () => account(),
        readAccount: async () => account(),
        models: async () => structuredClone(f.stub.models),
        requireSandbox: async () => {
          if (h.blocked) throw Error(h.blocked);
        },
        rateLimits: async () => [{ label: '5-hour limit', usedPercent: 10, resetsAt: null }],
        hasThread: (id: string) => opened.has(id),
        forget: (id: string) => opened.delete(id),
        resumeThread: async (id: string, _r: string, _m: string, _model: unknown, events: any) => void (opened.add(id), (h.turn = events)),
        startThread: async (_r: string, _m: string, _model: unknown, events: any) => {
          h.turn = events;
          const id = `${credential.route}-thread-${++h.threads}`;
          opened.add(id);
          return id;
        },
        startTurn: async (_thread: string, text: string) => (h.sent.push(text), `turn-${h.sent.length}`),
        interrupt: async () => {},
        startChatgptLogin: async () => {
          if (h.hold) return { url: 'https://auth.openai.com/x', loginId: 'l', done: new Promise((resolve) => (h.abandon = () => resolve({ ok: false, error: 'Sign-in was cancelled.' }))) };
          h.signedIn = true;
          return { url: 'https://auth.openai.com/x', loginId: 'l', done: Promise.resolve({ ok: true, error: '' }) };
        },
        cancelLogin: async () => h.abandon?.(),
        logout: async () => {
          h.logouts++;
          h.signedIn = false;
          return account();
        },
        close: (reason: string) => {
          if (server.stopped) return;
          server.stopped = true;
          h.live--;
          h.closed.push(reason);
          closed(reason);
        },
      };
      return server as never;
    },
  });
  const finish = (route: string) => {
    const h = homes.get(route)!;
    h.turn!.notification('item/agentMessage/delta', { delta: `answer from ${route}` });
    h.turn!.notification('turn/completed', { turn: { id: `turn-${h.sent.length}`, status: 'completed' } });
  };
  const add = async (name: string) => {
    const route = f.service.addAccount('codex', name).at(-1)!.route;
    await f.service.login('codex', route);
    return route;
  };
  return { ...f, homes, opened, removed, recovered, finish, add };
}

test('a second question waits until Codex has started, instead of asking a program that is not ready', async () => {
  let started = false, made = 0;
  const f = await cliServiceFixture({
    makeCodex: () => {
      made++;
      const ready = <T>(value: T) => async () => {
        if (!started) throw Error('Not initialized');
        return value;
      };
      const account = { checked: true, checkedAt: new Date().toISOString(), signedIn: true, method: 'chatgpt', plan: 'plus', error: '', email: null };
      return { stopped: false, start: async () => (await new Promise((r) => setTimeout(r, 150)), (started = true), account), readAccount: ready(account), models: ready([]), rateLimits: ready([]), close: () => {} } as never;
    },
  });
  try {
    const [first, second] = await Promise.all([f.service.status('codex', true), f.service.models('codex', 'subscription')]);
    assert.deepEqual([first.account.signedIn, first.account.error, second, made], [true, '', [], 1]);
  } finally {
    await f.close();
  }
});

test('each account gets its own Codex folder; nothing about the main sign-in changes', () => {
  const source = { PATH: 'x', CODEX_HOME: 'C:\\mine', OPENAI_API_KEY: 'sk-no' } as NodeJS.ProcessEnv;
  assert.equal(runtimeEnvironment('codex', { route: 'subscription' }, source).CODEX_HOME, undefined);
  const env = runtimeEnvironment('codex', { route: 'account-0a1b2c3d', home: 'D:\\milo\\codex-accounts\\account-0a1b2c3d' }, source);
  assert.equal(env.CODEX_HOME, 'D:\\milo\\codex-accounts\\account-0a1b2c3d');
  assert.equal(env.OPENAI_API_KEY, undefined);
  assert.throws(() => runtimeEnvironment('cursor', { route: 'account-0a1b2c3d', home: 'D:\\x' }, source), /Only Codex and Claude Code/);
  const claude = runtimeEnvironment('claude-code', { route: 'account-0a1b2c3d', home: 'D:\\milo\\c' }, { ...source, CLAUDE_CONFIG_DIR: 'C:\\mine', CLAUDE_CODE_OAUTH_TOKEN: 'no' });
  assert.deepEqual([claude.CLAUDE_CONFIG_DIR, claude.CLAUDE_CODE_OAUTH_TOKEN, claude.CODEX_HOME], ['D:\\milo\\c', undefined, undefined]);
  // An account runs with the main account's safety arguments, plus its own Windows sandbox: a new home has none.
  assert.deepEqual(codexArguments('account-0a1b2c3d', 'linux'), codexArguments('subscription', 'linux'));
  for (const route of ['account-0a1b2c3d', 'api-key'] as const)
    assert.deepEqual(codexArguments(route, 'win32'), [...codexArguments(route, 'linux'), '-c', 'windows.sandbox="unelevated"']);
  // The person's own Codex keeps the sandbox they chose.
  assert.deepEqual(codexArguments('subscription', 'win32'), codexArguments('subscription', 'linux'));
});

test('IPC accepts account names and generated routes only', () => {
  const accounts = operationSchemas['cliRuntime.accounts'];
  assert.ok(accounts.safeParse({ action: 'add', runtime: 'codex', name: 'College' }).success);
  assert.ok(!accounts.safeParse({ action: 'add', runtime: 'cursor', name: 'College' }).success);
  for (const bad of [{ action: 'add', name: ' ' }, { action: 'add', name: 'x'.repeat(41) }, { action: 'remove', route: 'api-key' }, { action: 'remove', route: 'account-../../x' }, { action: 'add', name: 'a', path: 'C:\\' }])
    assert.ok(!accounts.safeParse({ runtime: 'codex', ...bad }).success, JSON.stringify(bad));
  assert.ok(operationSchemas['cliRuntime.login'].safeParse({ runtime: 'codex', route: 'account-0a1b2c3d' }).success);
  assert.ok(!operationSchemas['cliRuntime.login'].safeParse({ runtime: 'codex', route: 'api-key' }).success);
  assert.ok(!operationSchemas['cliRuntime.configure'].safeParse({ runtime: 'codex', chatId: 'c', route: 'account-..\\x' }).success);
});

test('add, name, choose for new conversations: one account shows no account name, several always do', async () => {
  const f = await fixture();
  try {
    const first = f.chat();
    assert.equal((await f.service.state('codex', first)).accountName, null);
    const college = await f.add('College');
    assert.deepEqual(f.service.namedAccounts('codex').map((a) => [a.name, a.main, a.isDefault]), [['Main account', true, true], ['College', false, false]]);
    assert.equal((await f.service.state('codex', first)).accountName, 'Main account');
    assert.throws(() => f.service.addAccount('codex', ' college '), /already have/);
    f.service.renameAccount('codex', 'subscription', 'Personal');
    f.service.setDefaultAccount('codex', college);
    // An unused conversation follows the account for new conversations.
    const s = await f.service.state('codex', first);
    assert.deepEqual([s.route, s.accountName], [college, 'College']);
    const status = f.service.account('codex', college);
    assert.deepEqual([status.name, status.state, status.email], ['College', 'signed-in', `${college}@example.invalid`]);
    assert.equal(f.service.account('codex', 'subscription').email !== status.email, true);
    assert.deepEqual((await f.service.status('codex', false, college)).rateLimits.length, 1);
    for (let i = 0; i < 6; i++) f.service.addAccount('codex', `More ${i}`);
    assert.throws(() => f.service.addAccount('codex', 'One too many'), /up to 8/);
  } finally {
    await f.close();
  }
});

test('two conversations run at the same time on different accounts and never mix', async () => {
  const f = await fixture();
  try {
    const college = await f.add('College');
    const a = f.chat(), b = f.chat();
    await f.service.configure('codex', b, { route: college });
    await f.service.send('codex', a, undefined, 'question for main');
    await f.service.send('codex', b, undefined, 'question for college');
    assert.equal((await f.service.state('codex', a)).turn, 'running');
    assert.equal((await f.service.state('codex', b)).turn, 'running');
    f.finish(college);
    assert.equal(f.assistant(a).length, 0);
    assert.match(f.assistant(b)[0].content, new RegExp(`answer from ${college}`));
    f.finish('subscription');
    assert.match(f.assistant(a)[0].content, /answer from subscription/);
    assert.deepEqual(f.homes.get('subscription')!.sent, ['question for main']);
    assert.deepEqual(f.homes.get(college)!.sent, ['question for college']);
    assert.equal(f.repo.runtimeSession(b, 'codex')!.route, college);
  } finally {
    await f.close();
  }
});

test('changing account mid-conversation starts a new Codex session with the whole conversation, once', async () => {
  const f = await fixture();
  try {
    const college = await f.add('College');
    const chat = f.chat();
    await f.service.send('codex', chat, undefined, 'first');
    await assert.rejects(f.service.configure('codex', chat, { route: college }), /working|running|Wait|finish/i);
    f.finish('subscription');
    await f.service.configure('codex', chat, { route: college });
    assert.equal((await f.service.state('codex', chat)).nativeId, null);
    await f.service.send('codex', chat, undefined, 'second');
    const h = f.homes.get(college)!;
    assert.match(h.sent[0], /SAVED HISTORY[\s\S]*second/);
    assert.equal(f.recovered.length, 1);
    f.finish(college);
    const steps = JSON.stringify(f.assistant(chat).at(-1)!.toolEvents);
    assert.match(steps, /Codex continues with “College”/);
    await f.service.send('codex', chat, undefined, 'third');
    assert.equal(h.sent[1], 'third');
    assert.equal(f.recovered.length, 1);
    f.finish(college);
    // Billing never changes inside a conversation.
    f.keys.set('codex', 'k'.repeat(30));
    await assert.rejects(f.service.configure('codex', chat, { route: 'api-key' }), /original sign-in route/);
  } finally {
    await f.close();
  }
});

test('a Codex sign-in left open in the browser can be cancelled, at any point, and tried again', async () => {
  const f = await fixture();
  try {
    const route = f.service.addAccount('codex', 'College').at(-1)!.route;
    await f.service.status('codex', true, route);
    const h = f.homes.get(route)!;
    h.hold = true;
    for (const wait of [0, 20]) {
      const login = f.service.login('codex', route);
      if (wait) await new Promise((r) => setTimeout(r, wait));
      assert.equal(f.service.account('codex', route).busy, 'signing-in');
      await assert.rejects(f.service.login('codex', 'subscription'), /already waiting in your browser/);
      // Cancelling another account's sign-in changes nothing.
      await f.service.cancelLogin('subscription');
      assert.equal(f.service.account('codex', route).busy, 'signing-in');
      await f.service.cancelLogin(route);
      assert.equal((await login).signedIn, false);
      assert.equal(f.service.account('codex', route).busy, null);
    }
    h.hold = false;
    assert.equal((await f.service.login('codex', route)).signedIn, true);
  } finally {
    await f.close();
  }
});

test('Codex sign-in link: available while its sign-in waits, with or without opening the browser', async () => {
  const f = await fixture();
  try {
    const route = f.service.addAccount('codex', 'College').at(-1)!.route;
    await f.service.status('codex', true, route);
    f.homes.get(route)!.hold = true;
    const before = f.opened.length;
    for (const linkOnly of [true, false]) {
      const login = f.service.login('codex', route, linkOnly);
      assert.equal(await waitForLink(() => f.service.signInLink(route)), 'https://auth.openai.com/x');
      assert.throws(() => f.service.signInLink('subscription'), /no longer waiting/);
      assert.equal(f.opened.length, before + (linkOnly ? 0 : 1));
      await f.service.cancelLogin(route);
      assert.throws(() => f.service.signInLink(route), /no longer waiting/);
      await login;
    }
    await assert.rejects(waitForLink(() => null, 1), /did not arrive/);
  } finally {
    await f.close();
  }
});

test('Claude Code sign-in link: read from its terminal, whole again after line wraps, and only to Claude', () => {
  const url = `https://claude.com/cai/oauth/authorize?code=true&client_id=stub&scope=${'user%3Aprofile+'.repeat(12)}&state=abc`;
  const intro = 'Opening browser to sign in…\r\nIf the browser didn\'t open, visit:\r\n';
  const prompt = '\r\nPaste code here if prompted > ';
  // As 2.1.332 prints it: a terminal hyperlink.
  assert.equal(claudeSignInLink(`${intro}\x1b]8;;${url}\x07\x1b[94m${url}\x1b[39m\x1b]8;;\x07${prompt}`), url);
  const wrapped = url.replace(/(.{80})/g, '$1\r\n');
  assert.equal(claudeSignInLink(`${intro}\x1b[94m${wrapped}\x1b[39m${prompt}`), url);
  // Not complete yet, another site, or no link at all.
  assert.equal(claudeSignInLink(`${intro}${url.slice(0, 90)}`), null);
  assert.equal(claudeSignInLink(''), null);
  for (const bad of ['https://claude.ai.example.com/oauth/authorize?x', 'http://claude.ai/oauth/authorize?x', 'https://claude.ai/other', 'https://u:p@claude.ai/oauth/authorize'])
    assert.equal(claudeSignInLink(`${intro}\x1b]8;;${bad}\x07${bad}\x1b]8;;\x07${prompt}`), null, bad);
  // A second sign-in in the same terminal: the newest link counts.
  assert.equal(claudeSignInLink([1, 2].map((n) => `${intro}\x1b]8;;https://claude.ai/oauth/authorize?z${n}\x07x\x1b]8;;\x07${prompt}`).join('')), 'https://claude.ai/oauth/authorize?z2');
});

test('a signed-out account is never replaced by another one', async () => {
  const f = await fixture();
  try {
    const college = await f.add('College');
    const chat = f.chat();
    await f.service.configure('codex', chat, { route: college });
    f.homes.get(college)!.signedIn = false;
    await assert.rejects(f.service.send('codex', chat, undefined, 'hello'), /“College” is not signed in[\s\S]*Nothing was sent/);
    assert.equal(f.homes.get('subscription')?.sent.length ?? 0, 0);
    const other = f.service.addAccount('codex', 'Work').at(-1)!.route;
    await assert.rejects(f.service.configure('codex', chat, { route: other }), /Sign in to the Codex account “Work” first/);
  } finally {
    await f.close();
  }
});

test('an account whose Windows sandbox is not ready sends nothing; the other accounts keep working', async () => {
  const f = await fixture();
  try {
    const college = await f.add('College');
    f.homes.get(college)!.blocked = 'Codex’s Windows sandbox is not ready for this account (notConfigured), so nothing was sent.';
    const blocked = f.chat(), other = f.chat();
    await f.service.configure('codex', blocked, { route: college });
    const s = await f.service.send('codex', blocked, undefined, 'hello');
    assert.match(JSON.stringify(s), /sandbox is not ready/);
    assert.deepEqual([f.homes.get(college)!.sent, f.homes.get(college)!.threads], [[], 0]);
    await f.service.send('codex', other, undefined, 'hello');
    assert.equal(f.homes.get('subscription')!.sent.length, 1);
  } finally {
    await f.close();
  }
});

test('Codex sandbox check: only homes Milo owns on Windows, and only “ready” passes', async () => {
  for (const [route, platform, status, ok] of [
    ['account-0a1b2c3d', 'win32', 'ready', true],
    ['account-0a1b2c3d', 'win32', 'notConfigured', false],
    ['account-0a1b2c3d', 'win32', 'updateRequired', false],
    ['account-0a1b2c3d', 'win32', 'unknown', false],
    ['api-key', 'win32', 'notConfigured', false],
    ['subscription', 'win32', 'notConfigured', true],
    ['account-0a1b2c3d', 'linux', 'notConfigured', true],
  ] as const) {
    const credential = route === 'subscription' ? { route } : route === 'api-key' ? { route, key: 'k', codexHome: 'D:\\k' } : { route, home: 'D:\\a' };
    const server = new CodexAppServer('codex', credential, () => {});
    server.sandboxReady = async () => status;
    if (ok) await server.requireSandbox(platform);
    else await assert.rejects(server.requireSandbox(platform), new RegExp(`not ready for this account \\(${status}\\), so nothing was sent`));
  }
});

test('remove: signs out, deletes only that account’s folder, and its conversations wait for a choice', async () => {
  const f = await fixture();
  try {
    const college = await f.add('College');
    f.service.setDefaultAccount('codex', college);
    const chat = f.chat();
    await f.service.send('codex', chat, undefined, 'hello');
    f.finish(college);
    await f.service.send('codex', chat, undefined, 'still running');
    const folder = path.join(f.root, 'cli', 'codex-accounts', college);
    await writeFile(path.join(folder, 'auth.json'), '{}');
    await assert.rejects(f.service.removeAccount('codex', 'subscription'), /belongs to Codex on this computer/);
    await f.service.removeAccount('codex', college);
    assert.equal(existsSync(folder), false);
    assert.equal(f.homes.get(college)!.logouts, 1);
    assert.equal(f.homes.get(college)!.live, 0);
    assert.deepEqual(f.removed, [`codex:${college}`]);
    assert.deepEqual(f.service.namedAccounts('codex').map((a) => [a.route, a.isDefault]), [['subscription', true]]);
    const s = await f.service.state('codex', chat);
    assert.equal(s.accountName, 'Removed account');
    assert.match(s.account.error, /removed from Milo/);
    await assert.rejects(f.service.send('codex', chat, undefined, 'again'), /removed from Milo/);
    // Choosing the remaining account continues with the saved conversation.
    await f.service.configure('codex', chat, { route: 'subscription' });
    await f.service.send('codex', chat, undefined, 'on main');
    assert.match(f.homes.get('subscription')!.sent.at(-1)!, /SAVED HISTORY[\s\S]*on main/);
  } finally {
    await f.close();
  }
});

test('an idle account closes its Codex process, never during a turn, and resumes its session later', async () => {
  const f = await fixture({ idleAccountMs: 40 });
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  try {
    const college = await f.add('College');
    const chat = f.chat();
    await f.service.configure('codex', chat, { route: college });
    await f.service.send('codex', chat, undefined, 'long work');
    await wait(150);
    assert.equal(f.homes.get(college)!.live, 1);
    f.finish(college);
    await wait(150);
    assert.equal(f.homes.get(college)!.live, 0);
    assert.equal((await f.service.state('codex', chat)).error, '');
    await f.service.send('codex', chat, undefined, 'more');
    assert.equal(f.homes.get(college)!.threads, 1);
    assert.equal(f.homes.get(college)!.sent.at(-1), 'more');
    f.finish(college);
  } finally {
    await f.close();
  }
});

test('Side Chat starts on its main conversation’s account', async () => {
  const f = await fixture();
  try {
    const college = await f.add('College');
    const main = f.chat(), side = f.chat();
    await f.service.configure('codex', main, { route: college });
    f.repo.saveSetting(`sidechat.parent/${side}`, main);
    assert.equal((await f.service.state('codex', side)).route, college);
  } finally {
    await f.close();
  }
});

test('account hub forgets a removed account and tells every view', () => {
  const hub = new AccountHub();
  const seen: number[] = [];
  hub.set({ runtime: 'codex', route: 'account-0a1b2c3d', state: 'signed-in' } as never);
  hub.on((s) => seen.push(s.accounts.length));
  hub.remove('codex', 'account-0a1b2c3d');
  hub.remove('codex', 'account-0a1b2c3d');
  assert.deepEqual(seen, [0]);
});

test('migration 9 keeps every session and accepts an account route for Codex and Claude Code only', async () => {
  const f = await cliServiceFixture();
  try {
    const chat = f.chat();
    f.repo.saveRuntimeSession({ chatId: chat, runtime: 'codex', route: 'subscription', nativeId: 'n1', workspaceId: null, directory: 'd', model: 'm', effort: null, syncedAt: '2026-01-01' });
    const file = path.join(f.root, 'milo.sqlite3');
    const copy = path.join(f.root, 'v8.sqlite3');
    f.repo.db.exec(`VACUUM INTO '${copy.replace(/'/g, "''")}'`);
    const old = new DatabaseSync(copy);
    old.exec(`CREATE TABLE s(chatId TEXT NOT NULL, runtime TEXT NOT NULL, route TEXT NOT NULL CHECK(route IN ('subscription','api-key')), nativeId TEXT, workspaceId TEXT, directory TEXT, model TEXT, effort TEXT, syncedAt TEXT, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL, PRIMARY KEY(chatId, runtime));
      INSERT INTO s SELECT * FROM runtime_sessions; DROP TABLE runtime_sessions; ALTER TABLE s RENAME TO runtime_sessions; PRAGMA user_version=8;`);
    old.close();
    const repo = new Repository(copy);
    try {
      assert.deepEqual({ ...repo.runtimeSession(chat, 'codex') }, { ...f.repo.runtimeSession(chat, 'codex') });
      const row = { chatId: chat, nativeId: 'n2', workspaceId: null, directory: 'd', model: null, effort: null };
      repo.saveRuntimeSession({ ...row, runtime: 'codex', route: 'account-0a1b2c3d' });
      assert.equal(repo.runtimeSession(chat, 'codex')!.route, 'account-0a1b2c3d' as CliRoute);
      assert.throws(() => repo.saveRuntimeSession({ ...row, runtime: 'cursor', route: 'account-0a1b2c3d' }), /CHECK/);
    } finally {
      repo.close();
    }
    assert.ok(existsSync(file));
  } finally {
    await f.close();
  }
});

test('Claude Code accounts: own folder for status, turns and sign-out; a change of account carries the conversation', async () => {
  const signedIn = new Map<string, boolean>([['main', true]]);
  const key = (c: RouteCredential) => ('home' in c ? c.home : 'main');
  const used: { home: string; resume: boolean; route: string }[] = [];
  const turns: { sent: string; event: (e: any) => void; exit: (c: number | null, r: boolean) => void }[] = [];
  const f = await cliServiceFixture({
    recover: async () => ({ text: 'SAVED HISTORY', files: [] }),
    claudeStatus: async (_exe, credential) => {
      const on = signedIn.get(key(credential)) || false;
      return { checked: true, checkedAt: new Date().toISOString(), signedIn: on, method: on ? 'claude.ai' : 'none', plan: on ? 'pro' : null, error: '', email: on ? 'x@example.invalid' : null };
    },
    makeClaudeTurn: (_exe, credential, options, _cwd, onEvent, onExit) => {
      used.push({ home: key(credential), resume: options.resume, route: options.route });
      const turn = { sent: '', stopped: false, start: (t: string) => void (turn.sent = t), stop: () => {}, event: onEvent, exit: onExit };
      turns.push(turn);
      return turn as never;
    },
  });
  const finish = () => {
    turns.at(-1)!.event({ type: 'result', ok: true, text: 'done', error: '', usage: { input: 1, output: 1, contextWindow: null } });
    turns.at(-1)!.exit(0, true);
  };
  try {
    const route = f.service.addAccount('claude-code', 'College').at(-1)!.route;
    const home = path.join(f.root, 'cli', 'claude-code-accounts', route);
    // The two agents keep separate lists.
    assert.equal(f.service.namedAccounts('codex').length, 1);
    const chat = f.chat();
    await f.service.send('claude-code', chat, undefined, 'first');
    finish();
    await assert.rejects(f.service.configure('claude-code', chat, { route }), /Sign in to the Claude Code account “College” first/);
    signedIn.set(home, true);
    await f.service.configure('claude-code', chat, { route });
    await f.service.send('claude-code', chat, undefined, 'second');
    finish();
    await f.service.send('claude-code', chat, undefined, 'third');
    finish();
    assert.deepEqual(used, [
      { home: 'main', resume: false, route: 'subscription' },
      { home, resume: false, route },
      { home, resume: true, route },
    ]);
    assert.match(turns[1].sent, /SAVED HISTORY[\s\S]*second/);
    assert.equal(turns[2].sent, 'third');
    const out: string[] = [];
    await f.service.removeAccount('claude-code', route, async (_exe, credential) => {
      out.push(key(credential));
      signedIn.set(key(credential), false);
    });
    assert.deepEqual(out, [home]);
    assert.equal(existsSync(home), false);
    assert.equal(signedIn.get('main'), true);
    assert.equal((await f.service.state('claude-code', chat)).accountName, 'Removed account');
    assert.throws(() => f.service.addAccount('cursor', 'Two'), /one account at a time/);
  } finally {
    await f.close();
  }
});
