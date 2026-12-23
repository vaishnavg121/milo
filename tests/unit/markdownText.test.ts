import { test } from 'node:test';
import assert from 'node:assert/strict';
import { protectDollars } from '../../src/shared/markdownText';

test('amounts of money are text, not formulas', () => {
  assert.equal(
    protectDollars('plans to spend **$30,000** opening a club. If it works, it opens **20 locations**, worth about **$718**.'),
    'plans to spend **\\$30,000** opening a club. If it works, it opens **20 locations**, worth about **\\$718**.',
  );
  assert.equal(protectDollars('It costs $5 or $10.'), 'It costs \\$5 or \\$10.');
  assert.equal(protectDollars('Spend $30 million on it, where $S$ is the price.'), 'Spend \\$30 million on it, where $S$ is the price.');
  assert.equal(protectDollars('only $5'), 'only \\$5');
});

test('formulas, code and escaped dollars are unchanged', () => {
  for (const text of [
    'Here $x^2 + y$ and $2x$ and $\\sigma$.',
    'Block:\n\n$$\nC = S N(d_1)\n$$\n\ndone',
    'Run `echo $HOME and $PATH` now',
    '```sh\necho $5 $HOME\n```',
    '```sh\nstill streaming $5 and $6',
    'Already \\$5 and \\$6',
    'no dollars at all',
  ])
    assert.equal(protectDollars(text), text);
});
