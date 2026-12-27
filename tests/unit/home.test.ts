import assert from 'node:assert/strict';
import test from 'node:test';
import { GitHubService } from '../../src/main/githubService';
import { HomeService } from '../../src/main/homeService';
import { moved, streak, type HomeWidget } from '../../src/shared/home';
import { schemas } from '../../src/shared/validation';

const TOKEN = 'gho_' + 'a'.repeat(36);
const day = (date: string, contributionCount: number, contributionLevel = contributionCount ? 'FOURTH_QUARTILE' : 'NONE') => ({ date, contributionCount, contributionLevel });

test('the GitHub graph: read once, asked again only later, and refused in plain words', async () => {
  const asked: { url: string; body: any }[] = [];
  let graph: unknown = { data: { viewer: { login: 'ada', contributionsCollection: { contributionCalendar: { totalContributions: 5, weeks: [{ contributionDays: [day('2026-12-24', 0), day('2026-12-25', 5), day('2026-12-26', 1, 'SOMETHING_NEW')] }] } } } } };
  const settings = new Map<string, unknown>([['github.signin', 'git']]);
  const service = new GitHubService({ setting: (k: string, d: unknown) => settings.get(k) ?? d, saveSetting: (k: string, v: unknown) => void settings.set(k, v) } as never, {
    api: 'https://api.test',
    secrets: { set: async () => {}, get: async () => null, remove: async () => {} },
    signIn: { fill: async () => ({ username: 'ada', password: TOKEN }), reject: async () => {} },
    fetch: async (url, init) => {
      if (url.endsWith('/user')) return new Response(JSON.stringify({ login: 'ada', id: 7 }));
      asked.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(graph));
    },
  });
  const read = await service.graph();
  assert.deepEqual(read, { login: 'ada', total: 5, weeks: [[{ date: '2026-12-24', count: 0, level: 0 }, { date: '2026-12-25', count: 5, level: 4 }, { date: '2026-12-26', count: 1, level: 0 }]] });
  await service.graph();
  assert.equal(asked.length, 1);
  assert.equal(asked[0].url, 'https://api.test/graphql');
  assert.doesNotMatch(asked[0].body.query, /mutation/);
  // After signing out nothing of the account is left.
  await service.signOut();
  await assert.rejects(service.graph(), /Sign in to GitHub first/);
  await service.signIn();
  graph = { data: null, errors: [{ message: 'Resource not accessible' }] };
  await assert.rejects(service.graph(), /no contributions for this sign-in/);
});

test('days in a row: today may still be empty', () => {
  const days = (...counts: number[]) => [counts.map((count, i) => ({ date: `2026-12-${10 + i}`, count, level: 0 }))];
  assert.equal(streak(days(1, 0, 2, 3)), 2);
  assert.equal(streak(days(1, 0, 2, 3, 0)), 2);
  assert.equal(streak(days(1, 0, 0)), 0);
  assert.equal(streak([]), 0);
});

test('widgets: moved to a place, and saved only once each', () => {
  const list: HomeWidget[] = [{ kind: 'github', wide: true }, { kind: 'projects', wide: false }, { kind: 'usage', wide: false }];
  const kinds = (l: HomeWidget[]) => l.map((w) => w.kind).join();
  assert.equal(kinds(moved(list, 'github', 1)), 'projects,github,usage');
  assert.equal(kinds(moved(list, 'usage', 0)), 'usage,github,projects');
  assert.equal(kinds(moved(list, 'agents', 0)), kinds(list));
  const ok = (homeWidgets: unknown) => schemas['preferences.update'].safeParse({ homeWidgets }).success;
  assert.ok(ok(list));
  assert.ok(ok([]));
  assert.ok(!ok([list[0], list[0]]));
  assert.ok(!ok([{ kind: 'clock', wide: true }]));
});

test('agents at work: helpers under their main conversation, those that wait first', () => {
  const settings: Record<string, string> = { 'auto.parent/step': 'project', 'team.parent/helper': 'chat', 'sidechat.parent/side': 'chat' };
  const run = (chatId: string, extra = {}) => ({ chatId, runtime: 'codex', approvals: 0, questions: 0, running: true, ...extra });
  const home = new HomeService({ setting: (k: string, d: unknown) => settings[k] ?? d, chat: (id: string) => ({ chat: { title: `Title of ${id}` } }) } as never, {
    cli: { activeRuns: () => [run('step'), run('helper'), run('side'), run('failed', { running: false }), run('asks', { approvals: 1 })], live: () => ({ doing: null }) } as never,
    auto: () => ({ atWork: () => [{ chatId: 'project', key: 'step', runtime: 'codex' as const, who: 'GPT', doing: 'Runs the tests', asks: false }] }),
    team: () => ({ atWork: () => [{ chatId: 'chat', key: 'helper', runtime: 'claude-code' as const, who: 'Claude', doing: '', asks: false }] }),
    openCode: () => null,
    root: () => null,
  });
  assert.deepEqual(home.agents().map((a) => [a.key, a.chatId, a.title, a.asks]), [
    ['asks', 'asks', 'Title of asks', true],
    ['step', 'project', 'Title of project', false],
    ['helper', 'chat', 'Title of chat', false],
    ['side', 'chat', 'Title of chat', false],
  ]);
});

test('plan usage: only accounts that are signed in, named only when there are several', async () => {
  const asked: string[] = [];
  const home = new HomeService({} as never, {
    cli: {
      namedAccounts: (runtime: string) => (runtime === 'codex' ? [{ route: 'subscription', name: 'Main account' }, { route: 'account-00000001', name: 'College' }, { route: 'account-00000002', name: 'Never used' }] : [{ route: 'subscription', name: 'Main account' }]),
      lastSignedIn: (_r: string, route: string) => (route === 'account-00000002' ? null : { method: 'x' }),
      status: async (runtime: string, _f: boolean, route: string) => {
        asked.push(`${runtime}:${route}`);
        if (runtime === 'claude-code') throw Error('not there');
        return { account: { signedIn: true, plan: 'plus' }, rateLimits: [{ label: 'Weekly', usedPercent: 40, resetsAt: null }] };
      },
    } as never,
    auto: () => ({ atWork: () => [] }), team: () => ({ atWork: () => [] }), openCode: () => null, root: () => null,
  });
  assert.deepEqual((await home.usage()).map((u) => [u.runtime, u.name, u.limits.length]), [['codex', 'Main account', 1], ['codex', 'College', 1]]);
  assert.ok(!asked.includes('codex:account-00000002'));
});
