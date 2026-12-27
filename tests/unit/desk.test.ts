import assert from 'node:assert/strict';
import test from 'node:test';
import { EMPTY_DESK, arrange, bringBack, moveDivider, onDesk, putAside, readDesk, shapeOf, sharesOf, swap } from '../../src/renderer/src/desk';

const ids = ['a', 'b', 'c'];

test('agents swap places, and a new one comes at the end', () => {
  const desk = swap(EMPTY_DESK, ids, 'a', 'c');
  assert.deepEqual(onDesk(desk, ids).all, ['c', 'b', 'a']);
  assert.deepEqual(onDesk(desk, ['a', 'b', 'c', 'd']).all, ['c', 'b', 'a', 'd']);
  assert.deepEqual(onDesk(desk, ['a', 'b']).all, ['b', 'a']);
});

test('an agent is put aside and brought back to its place, and the desk is never empty', () => {
  const one = putAside({ ...EMPTY_DESK, zoom: 'b' }, ids, 'b');
  assert.deepEqual(onDesk(one, ids), { all: ids, shown: ['a', 'c'], zoom: null, aside: ['b'] });
  const two = putAside(one, ids, 'a');
  assert.deepEqual(onDesk(two, ids).shown, ['c']);
  assert.equal(putAside(two, ids, 'c'), two);
  assert.deepEqual(onDesk(bringBack(two, ids, 'b'), ids).shown, ['b', 'c']);
  // The one left on it is gone: the others come back by themselves.
  assert.deepEqual(onDesk(two, ['a', 'b']), { all: ['a', 'b'], shown: ['a', 'b'], zoom: null, aside: [] });
});

test('a shape that does not fit gives way to one that does, and is back with more room', () => {
  const columns = { ...EMPTY_DESK, shape: 'columns' as const };
  assert.equal(shapeOf(columns, 4, 1200), 'columns');
  assert.equal(shapeOf(columns, 4, 800), 'grid');
  assert.equal(shapeOf(columns, 4, 500), 'rows');
  assert.equal(shapeOf({ ...EMPTY_DESK, shape: 'main' }, 3, 700), 'main');
  assert.equal(shapeOf({ ...EMPTY_DESK, shape: 'main' }, 2, 700), 'columns');
  assert.equal(shapeOf(EMPTY_DESK, 3, 1200), 'columns');
  assert.equal(shapeOf(EMPTY_DESK, 4, 1200), 'grid');
});

test('every shape gives each agent a place of its own', () => {
  for (const shape of ['columns', 'grid', 'main', 'rows'] as const)
    for (const count of [2, 3, 4, 5]) {
      const { columns, rows, cells } = arrange(shape, count);
      const taken = new Set<string>();
      for (const c of cells) {
        const [x, w] = [parseInt(c.column), Number(c.column.split('span ')[1] || 1)];
        const [y, h] = [parseInt(c.row), Number(c.row.split('span ')[1] || 1)];
        for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) {
          assert.ok(i <= columns && j <= rows && !taken.has(`${i},${j}`), `${shape} ${count}`);
          taken.add(`${i},${j}`);
        }
      }
      assert.equal(taken.size, columns * rows, `${shape} ${count} leaves nothing empty`);
    }
});

test('a divider moves only the two beside it, and never makes one too small', () => {
  assert.deepEqual(moveDivider([400, 400, 400], 0, 60, 270), [1.2, 0.8, 1]);
  assert.deepEqual(moveDivider([400, 400, 400], 1, 99, 200), [1, 1.5, 0.5]);
  assert.deepEqual(moveDivider([200, 200], 0, 80, 230), [1, 1]);
  assert.deepEqual(sharesOf({ ...EMPTY_DESK, shares: { 'columns/2/columns': [1.5, 0.5] } }, 'columns', 2, 'columns'), [1.5, 0.5]);
  assert.deepEqual(sharesOf(EMPTY_DESK, 'main', 4, 'rows'), [1, 1, 1]);
});

test('a kept desk that makes no sense is an empty one', () => {
  assert.deepEqual(readDesk(null), EMPTY_DESK);
  assert.deepEqual(readDesk('{"order":[1,"a"],"shape":"round","shares":{"x":[0],"y":[1,2]}}'), { ...EMPTY_DESK, order: ['a'], shares: { y: [1, 2] } });
});
