import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blocksOf, chosenBlocks, cutByRules, kept, LONG, SHORT, shortRequest, textOf, withoutFiles, wordsFor } from '../../src/main/skillForm';

const GUIDE = `# Forms

A form is a talk with the user.

## Fields
Ask for little.

- One column.
  Also on a wide screen.
- Labels above the fields.

Avoid:

- Placeholders as labels.
- Red text without words.

\`\`\`html
<label>Name</label>

- not a list
\`\`\`

## Sending
Say what happens next.

Otherwise people press twice.

## Installation
Run \`npm install forms\`.
`;
const cut = (keep: number[]) => { const b = blocksOf(GUIDE); return textOf(b, kept(b, keep)); };
const at = (text: string) => blocksOf(GUIDE).findIndex((b) => b.text.includes(text));

test('the parts of a guide are exactly the guide', () => {
  for (const text of [GUIDE, GUIDE.replaceAll('\n', '\r\n'), '', '\n\n- a\n- b', 'x\n```\nnever closed\n- a']) assert.equal(blocksOf(text).map((b) => b.text).join(''), text);
  const b = blocksOf(GUIDE);
  assert.equal(b[at('One column')].text, '- One column.\n  Also on a wide screen.\n');
  assert.match(b[at('<label>')].text, /^```html[\s\S]*- not a list\n```\n/);
});

test('a shorter version only leaves out, and never turns a rule around', () => {
  // The heading above and the line that says what the list is about stay.
  assert.equal(cut([at('Red text')]), '# Forms\n\n\n## Fields\nAvoid:\n\n- Red text without words.');
  // A line that introduces nothing any more goes.
  assert.doesNotMatch(cut([at('Avoid:'), at('Ask for little')]), /Avoid/);
  assert.match(cut([at('Otherwise')]), /Say what happens next\.\n\nOtherwise people/);
  const lines = new Set(GUIDE.split('\n'));
  for (let round = 0; round < 200; round++) {
    const b = blocksOf(GUIDE);
    const keep = b.map((_, i) => i).filter((i) => (i * 7 + round * 13) % 5 < 2);
    const text = textOf(b, kept(b, keep));
    for (const l of text.split('\n')) assert.ok(lines.has(l), l);
    if (/Placeholders as labels|Red text/.test(text)) assert.match(text, /Avoid:/);
  }
});

test('by rules: what every section begins with stays, installing goes first', () => {
  const long = `# Guide\n\n${Array.from({ length: 12 }, (_, i) => `## Part ${i}\nRule ${i} comes first.\n\n${'Reasons and history. '.repeat(40)}\n\nNever forget ${i}.\n`).join('\n')}\n## Installation\nRun the setup.\n`;
  assert.ok(long.length > LONG);
  const b = blocksOf(long);
  const text = textOf(b, cutByRules(b));
  assert.ok(text.length <= SHORT, String(text.length));
  for (let i = 0; i < 12; i++) assert.ok(text.includes(`Rule ${i} comes first.`) && text.includes(`Never forget ${i}.`), String(i));
  assert.doesNotMatch(text.slice(0, 700), /Run the setup/);
});

test('a model only names the parts that stay', () => {
  const b = blocksOf(GUIDE);
  const ask = shortRequest('forms', b, '=====x=====', 100);
  assert.match(ask, /\[2\] Ask for little\./);
  assert.match(ask, /## Fields\n/);
  assert.doesNotMatch(ask, /\[\d+\] ## /);
  const stays = chosenBlocks(b, [2, 4], 100)!;
  assert.equal(textOf(b, stays), '# Forms\n\n\n## Fields\nAsk for little.\n\n- Labels above the fields.');
  // A number that does not exist, or hardly anything left: of no use.
  assert.equal(chosenBlocks(b, [2, 99], 100), null);
  assert.equal(chosenBlocks(b, [1], 10_000), null);
  // Too much is cut further.
  assert.ok(textOf(b, chosenBlocks(b, b.map((_, i) => i + 1).slice(0, 8), 100)!).length <= 120);
});

test('words of another agent are explained, and only those', () => {
  const text = 'Use TodoWrite for the steps, ask with AskUserQuestion, start a subagent, and run `${CLAUDE_SKILL_DIR}/x.js`. Claude should use the Read tool. Claude Code is one such agent. Bash is a shell.';
  const codex = wordsFor(text, 'forms', { runtime: 'codex', alone: true });
  assert.match(codex, /“TodoWrite” means your own task list/);
  assert.match(codex, /“AskUserQuestion” means a question that nobody answers here/);
  assert.match(codex, /“\$\{CLAUDE_SKILL_DIR\}” means the folder \.milo\/skills\/forms/);
  assert.match(codex, /“Read tool” means your own way to read/);
  assert.match(codex, /speaks to Claude, it means you/);
  const claude = wordsFor(text, 'forms', { runtime: 'claude-code', alone: false });
  assert.doesNotMatch(claude, /TodoWrite|AskUserQuestion|Read tool|speaks to Claude/);
  assert.match(claude, /CLAUDE_SKILL_DIR/);
  // Nobody answers in Milo mode, whoever asks.
  assert.match(wordsFor(text, 'forms', { runtime: 'claude-code', alone: true }), /AskUserQuestion/);
  assert.match(wordsFor('Call update_plan and apply_patch.', 'x', { runtime: 'claude-code', alone: true }), /update_plan.*apply_patch/);
  assert.equal(wordsFor('Read the text, write the page and edit it. Bash scripts are fine. Claude Code works too.', 'x', { runtime: 'opencode', alone: true }), '');
});

test('what to do without the scripts', () => {
  assert.equal(withoutFiles('x', []), '');
  assert.match(withoutFiles('Run `node scripts/check.js`.', ['scripts/check.js', 'scripts/b.py']), /You do not have scripts\/check\.js: .*by hand.*Do not look for it/);
  assert.match(withoutFiles('Nothing.', ['a.js', 'b.js']), /left out 2 files/);
});
