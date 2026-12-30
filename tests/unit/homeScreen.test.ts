import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agentsWidget, fitsNow, gather, gitHubWidget, miloWidget, placeOf, projectsWidget, readPlace, usageWidget } from '../../phone/src/homeScreen';

const agent = (o: object) => ({ chatId: 'c1', key: 'c1', title: 'My secret plan', runtime: 'codex', who: 'Codex', doing: 'Reads salary.xlsx', asks: false, ...o }) as never;

test('home screen: nothing of a conversation stands on a widget', () => {
  const all = JSON.stringify([agentsWidget([agent({}), agent({ asks: true, chatId: 'c2' })]), miloWidget([agent({ asks: true })])]);
  assert.doesNotMatch(all, /secret|salary/);
  assert.match(all, /Waits for you/);
  // The name of an account can be an address.
  const usage = usageWidget([{ runtime: 'codex', route: 'a', name: 'me@example.com', plan: 'plus', limits: [{ label: '5 hours', usedPercent: 91.6, resetsAt: null, reached: false }] }, { runtime: 'codex', route: 'b', name: 'other', plan: null, limits: [{ label: 'Week', usedPercent: null, resetsAt: '2020-01-01T00:00:00Z', reached: false }] }] as never);
  assert.doesNotMatch(JSON.stringify(usage), /example|other/);
  assert.deepEqual(usage.rows!.map((r) => [r.text, r.tag, r.part, r.low, r.small]), [['Codex 1, 5 hours', '92% used', 92, true, undefined], ['Codex 2, Week', 'Not reported', undefined, undefined, undefined]]);
});

test('home screen: Milo says who needs the user, and a tap leads there', () => {
  assert.deepEqual(miloWidget([]), { text: 'All quiet', small: 'Nothing needs you', go: 'milo://open/home' });
  assert.equal(miloWidget([agent({})]).text, 'Codex is working');
  const one = miloWidget([agent({}), agent({ asks: true, chatId: 'a b' })]);
  assert.equal(one.text, 'Codex needs you');
  assert.deepEqual(readPlace(one.go!), { page: 'chat', id: 'a b' });
  assert.deepEqual(readPlace(miloWidget([agent({ asks: true }), agent({ asks: true })]).go!), { page: 'home' });
});

test('home screen: never more at once than one new page holds', () => {
  assert.ok(fitsNow([], 'usage') && fitsNow(['milo'], 'usage') && fitsNow(['usage'], 'github'));
  assert.ok(!fitsNow(['usage', 'github'], 'milo') && !fitsNow(['milo', 'agents'], 'usage'));
});

test('home screen: links open pages and nothing else', () => {
  assert.deepEqual(readPlace(placeOf.files('C:\\Work & Co\\Shop', 'Shop')), { page: 'files', project: { path: 'C:\\Work & Co\\Shop', name: 'Shop' }, path: '' });
  assert.deepEqual(readPlace(placeOf.page('start')), { page: 'start' });
  for (const url of ['milo://pair/abc', 'milo://open/settings', 'milo://open/chat', 'https://example.com', 'milo://open/send?text=x']) assert.equal(readPlace(url), null, url);
});

test('home screen: GitHub’s days keep their place in the week', () => {
  const day = (level: number) => ({ date: '2026-12-01', count: level, level });
  const graph = gitHubWidget({ total: 1234, weeks: [[day(1), day(2)], Array(7).fill(day(0)), [day(4), day(3), day(2)]] });
  assert.equal(graph.days, '.....12' + '0000000' + '432....');
  assert.equal(graph.small, '3 days in a row');
  assert.equal(graph.today, undefined);
  const dated = (date: string, count: number) => ({ date, count, level: 1 });
  const weeks = [[dated('2026-12-29', 1200), dated('2026-12-30', 5)]];
  assert.deepEqual(gitHubWidget({ total: 1205, weeks }, new Date(2026, 11, 30, 0, 5)).today, { date: '2026-12-30', text: '5 today' });
  // Just past midnight here, and GitHub has no such day yet.
  assert.equal(gitHubWidget({ total: 1205, weeks }, new Date(2026, 11, 31, 0, 5)).today, undefined);
});

test('home screen: only what is placed is asked for, and what fails stays away', async () => {
  const asked: string[] = [];
  const data = await gather(['milo', 'projects', 'github'], async (op) => {
    asked.push(op);
    if (op === 'phone.contributions') throw Error('no');
    return op === 'home.agents' ? [] : op === 'snapshot' ? { projects: [{ id: 'b', updatedAt: '2' }, { id: 'a', updatedAt: '1' }], chats: [{ projectId: 'a', messageCount: 1, updatedAt: '3' }] } : { projects: [{ id: 'b', name: 'B', path: 'b', available: true }, { id: 'a', name: 'A', path: 'a', available: true }], folders: [{ id: 'c', name: 'C', path: 'c', available: false }] };
  });
  assert.deepEqual(asked.sort(), ['home.agents', 'phone.contributions', 'project.choices', 'snapshot']);
  assert.deepEqual(Object.keys(data), ['milo', 'projects']);
  assert.deepEqual(data.projects!.rows!.map((r) => r.text), ['A', 'B']);
  assert.deepEqual(projectsWidget({ projects: [], folders: [] } as never, { projects: [], chats: [] }), { small: 'No projects yet.' });
});
