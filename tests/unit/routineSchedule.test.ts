// When routines run, and what the user's rules make of a missed time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beginOf, expectedMs, look, nextSlot, ripe, slots, stamp } from '../../src/main/routines/schedule';
import { SUGGESTED, routineTimeSchema, timeText, type RoutineRules, type RoutineTime } from '../../src/shared/routines';

const time = (t: Partial<RoutineTime> = {}): RoutineTime => routineTimeSchema.parse({ mode: 'start', times: ['07:00'], repeat: 'week', days: [1, 2, 3, 4, 5], pauses: [], ...t });
// 2027-01-04 is a Monday.
const d = (day: number, h = 0, m = 0) => new Date(2027, 0, day, h, m);
const at = (all: { slot: string }[] | string[]) => all.map((x) => stamp(new Date(typeof x === 'string' ? x : x.slot)));
const routine = (rules: Partial<RoutineRules> = {}, t = time(), seen = d(4, 6)) => ({ time: t, rules: { ...SUGGESTED, ...rules }, seen: seen.toISOString(), due: [], runs: [] });

test('the times of a week and of a month', () => {
  assert.deepEqual(at(slots(time({ times: ['18:30', '07:00'] }), d(8, 7), d(11, 12)).map((x) => x.toISOString())), ['2027-01-08 18.30', '2027-01-11 07.00']);
  // The 31st is the last day of a shorter month, and once only.
  assert.equal(stamp(nextSlot(time({ repeat: 'month', days: [30, 31] }), new Date(2027, 1, 1))!), '2027-02-28 07.00');
  assert.equal(slots(time({ repeat: 'month', days: [30, 31] }), new Date(2027, 1, 1), new Date(2027, 2, 1)).length, 1);
  // Exams: nothing from the first to the last day.
  assert.equal(stamp(nextSlot(time({ pauses: [{ from: '2027-01-05', to: '2027-01-08' }] }), d(4, 8))!), '2027-01-11 07.00');
  assert.throws(() => time({ days: [8] }));
  assert.equal(timeText(time({ mode: 'ready' })), 'Ready by 07:00 every weekday');
  assert.equal(timeText(time({ repeat: 'month', days: [1, 22, 11] })), 'Starts at 07:00 on the 1st, 11th and 22nd of each month');
});

test('“ready by” begins earlier, by how long the last ones took', () => {
  const r = { ...routine({}, time({ mode: 'ready' })), runs: [10, 20, 60].map((min) => ({ status: 'done', ms: min * 60_000 })) as never };
  assert.equal(expectedMs(r), 31 * 60_000);
  assert.equal(stamp(beginOf(r.time, d(5, 7), expectedMs(r))), '2027-01-05 06.29');
  assert.deepEqual(look(r, d(4, 6, 20)).due, []);
  const now = look(r, d(4, 6, 30));
  assert.deepEqual(at(now.due), ['2027-01-04 07.00']);
  // The same time is not due again.
  assert.equal(look({ ...r, ...now }, d(4, 7, 5)).due.length, 1);
});

test('a time that Milo saw only waits its turn; one that came while it was off goes by the rule', () => {
  const seen = look(routine(), d(4, 7, 1));
  assert.equal(seen.due[0].onTime, true);
  assert.equal(ripe(seen.due, d(4, 20)).now.length, 1);
  assert.equal(ripe(seen.due, d(5, 1)).over.length, 1);

  const off = (missed: RoutineRules['missed'], now: Date, r = routine({ missed })) => look(r, now);
  assert.deepEqual(at(off('later', d(4, 9)).due), ['2027-01-04 07.00']);
  assert.match(off('later', d(4, 11)).skipped[0].why, /too late/);
  assert.equal(off('day', d(4, 22)).due.length, 1);
  assert.equal(off('skip', d(4, 9)).skipped.length, 1);
  assert.deepEqual(at(off('ask', d(4, 9)).ask), ['2027-01-04 07.00']);
  // The next day without a run is Saturday.
  assert.equal(stamp(new Date(off('next', d(4, 9)).due[0].from)), '2027-01-09 07.00');
  // Two the next time: this one begins together with Tuesday's.
  const two = off('double', d(4, 9));
  assert.equal(stamp(new Date(two.due[0].from)), '2027-01-05 07.00');
  assert.equal(ripe(look({ ...routine({ missed: 'double' }), ...two }, d(5, 7)).due, d(5, 7)).now.length, 2);
});

test('several missed times', () => {
  const after = (several: RoutineRules['several'], missed: RoutineRules['missed'] = 'day') => look(routine({ several, missed }), d(6, 9));
  assert.deepEqual([at(after('newest').due), after('newest').skipped.length], [['2027-01-06 07.00'], 2]);
  assert.equal(after('all').due.length, 3);
  assert.equal(after('none').skipped.length, 3);
  assert.deepEqual([at(after('ask').ask), after('ask').skipped.length], [['2027-01-06 07.00'], 2]);
  // Every day is taken: the next free ones are Saturday and Sunday, one each.
  const next = look(routine({ several: 'all', missed: 'next' }), d(5, 9)).due.map((x) => stamp(new Date(x.from)));
  assert.deepEqual(next, ['2027-01-09 07.00', '2027-01-10 07.00']);
  // After a long holiday it looks back a month, not a year.
  assert.ok(look(routine({ several: 'all' }), new Date(2028, 0, 4)).due.length < 25);
});
