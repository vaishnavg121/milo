import assert from 'node:assert/strict';
import test from 'node:test';
import type { AutoRun, AutoView } from '../../src/shared/auto';
import { pick, REACTIONS, readTyping } from '../../src/renderer/src/mascot/reactions';
import { FRAMES, HEIGHT, LOOKS, MOVES, pose, WIDTH } from '../../src/renderer/src/mascot/sprite';
import { newsOf, sceneOf, scoresOf, visit } from '../../src/renderer/src/mascot/story';

test('every move can be drawn, and every outfit can be seen in every move', () => {
  const inside = (move: (typeof MOVES)[number], f: number, look?: (typeof LOOKS)[number]) => {
    const grid = pose(move, f, look);
    return Array.from({ length: WIDTH * HEIGHT }, (_, i) => grid[Math.floor(i / WIDTH)]?.[i % WIDTH] || '.').join('');
  };
  for (const move of MOVES)
    for (let f = 0; f < FRAMES; f++) {
      const plain = inside(move, f);
      assert.ok(plain.replaceAll('.', '').length > 150, move);
      // The builder has his helmet on already.
      for (const look of LOOKS.filter((l) => !(move === 'build' && l === 'helmet'))) assert.notEqual(inside(move, f, look), plain, `${look} while ${move}`);
    }
});
test('Milo never reacts in the same way twice in a row, and uses everything he can do', () => {
  for (const [what, acts] of Object.entries(REACTIONS)) {
    if (what === 'idle') continue;
    assert.ok(acts.length >= 3, what);
    const seen = new Set<unknown>();
    let before: unknown;
    for (let i = 0; i < acts.length * 6; i++) {
      const now = pick(what as keyof typeof REACTIONS);
      assert.notEqual(now, before, what);
      seen.add((before = now));
    }
    assert.equal(seen.size, acts.length, what);
  }
});
test('typing, deleting and asking are told apart', () => {
  assert.equal(readTyping('Hell', 'Hello'), 'typing');
  assert.equal(readTyping('A whole sentence is gone', 'A'), 'erase');
  assert.equal(readTyping('What', 'What?'), 'wondering');
});

const at = '2026-12-26T08:00:00.000Z';
const say = (text: string) => ({ at, text });
const run = {
  phase: 'work', status: 'working', lead: { chatId: 'lead' },
  steps: [{ id: 's1', title: 'Exam page', kind: 'build', status: 'working', attempts: [{ chatId: 'c1' }] }],
} as unknown as AutoRun;

test('the log becomes scenes at the agent they are about', () => {
  assert.deepEqual(scoresOf([say('Small test: A got 40 of 100 points (slow).'), say('Small test: B got 90 of 100 points.')]), [{ name: 'B', points: 90 }, { name: 'A', points: 40 }]);
  const lead = sceneOf(say('Codex GPT-6.1 Terra (high) is the primary agent. Plans well.'), run)!;
  assert.deepEqual([lead.at, lead.line, lead.why], ['lead', 'Codex GPT-6.1 Terra, you lead this project.', 'Plans well.']);
  const given = sceneOf(say('“Exam page” goes to Claude Sonnet 5.6 (high). Good with pages.'), run)!;
  assert.deepEqual([given.at, given.line, given.why], ['c1', 'Claude Sonnet 5.6, “Exam page” is yours.', 'Good with pages.']);
  assert.equal(sceneOf(say('“Exam page” needs a fix: the button is dead.'), run)!.react, 'wondering');
  assert.equal(sceneOf(say('Something else happened.'), run), null);
});
test('news is short, newest first, and leaves the scores to the board', () => {
  const news = newsOf([say('“Exam page” goes to Claude Sonnet 5.6 (high). Good with pages.'), say('Small test: A got 40 of 100 points.'), say('“Exam page” is done. All good.')]);
  assert.deepEqual(news.map((n) => n.text), ['“Exam page” is done', 'Claude Sonnet 5.6 takes “Exam page”']);
});
test('Milo looks in on every agent at work, and says in plain words what it does', () => {
  const live = ['c1', 'c2'].map((chatId) => ({ chatId, who: 'Codex X (low)', role: 'worker', doing: 'npm test', stepId: 's1' }));
  const view = { live, checking: [] } as unknown as AutoView;
  assert.deepEqual([0, 1, 2, 3].map((n) => visit(run, view, n)?.at || null), ['c1', 'c2', null, 'c1']);
  assert.equal(visit(run, view, 0)!.reply, 'Runs the tests');
  assert.equal(visit(run, { ...view, live: [] }, 0), null);
});
