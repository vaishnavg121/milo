// STUB answers for Auto Mode journeys, shared by the Codex and Claude Code stand-ins: a lead that plans a
// small calculator, workers whose first try is wrong, and a tester. Null for any other message.
import path from 'node:path';
const json = (value) => '```json\n' + JSON.stringify(value, null, 2) + '\n```';
const step = (title, name) => ({ title, goal: `${title} for the tip calculator, with its own test.`, difficulty: 'easy', checks: [{ type: 'command', command: `node --test ${name}.test.js` }, { type: 'file', path: `${name}.js` }] });
const files = (cwd, name, right) => [
  { path: path.join(cwd, `${name}.js`), content: `exports.${name} = (a, b) => ${right ? 'a + b' : 'a - b'};\n` },
  { path: path.join(cwd, `${name}.test.js`), content: `const { ${name} } = require('./${name}.js');\nrequire('node:test')('${name} adds', () => require('node:assert').equal(${name}(2, 3), 5));\n` },
];
export function autoAnswer(text, cwd) {
  if (/You are the tester in Milo Auto Mode/.test(text))
    return { files: [], text: json({ works: true, summary: 'I ran it with several amounts, also zero and a negative one. All results were right.', issues: [{ title: 'No thousands separator', detail: '', severity: 'minor' }] }) };
  if (/# Now: (start the talk|answer the user)/.test(text)) {
    const first = /# Now: start/.test(text);
    return { files: [], text: json({ message: first ? 'So you want to **split a bill** quickly at the table. I would make it feel like a small receipt: one big amount, clear buttons, and the share per person always in view.' : 'Good, a warm and light look it is. I know enough to plan it.', questions: first ? [{ question: 'Who will use it most?', options: ['Friends at dinner', 'A shared flat', 'Travel groups'] }, { question: 'Which look do you like?', options: ['Warm and light', 'Dark and calm'] }] : [], ready: false }) };
  }
  if (/# Now: look at the whole product/.test(text)) return { files: [], text: json({ verdict: 'good', reason: 'It follows the design and reads well on a phone.' }) };
  if (/# Now: (plan|change the plan)/.test(text))
    return { files: [], text: json({ summary: 'A tip calculator that splits a bill between friends.', message: /# Now: change/.test(text) ? 'I changed the plan: amounts are rounded to cents.' : '', features: ['Enter a bill and see each share at once', 'Choose a tip with one tap', 'Round to cents, fairly'], design: '**A small paper receipt.** Colours: `--paper` #fbf6ec, `--ink` #2a2320, `--accent` #c2512e, `--line` #e3d8c5.\\n\\n- Amounts in 40 px, labels in 14 px\\n- 8 px spacing scale', acceptance: ['The shares always add up to the bill', 'Everything works with the keyboard'], assumptions: ['Amounts are in one currency'], howToRun: 'Run node split.js in the project folder.', steps: [step('Tip calculation', 'tip'), step('Split the bill', 'split')], prompt: 'BUILD tip: write tip.js and its test.' }) };
  if (/# Now: judge/.test(text)) {
    const failed = /: failed/.test(text);
    const first = /“Tip calculation”/.test(text.split('# Now: judge')[1].split('\n')[0]);
    return { files: [], text: json(failed ? { verdict: 'fix', reason: 'The function subtracts instead of adding.', prompt: `REPAIR ${first ? 'tip' : 'split'}: it must add.` } : { verdict: 'accept', reason: 'The tests pass and the code does what was asked.', prompt: first ? 'BUILD split: write split.js and its test.' : '' }) };
  }
  // Milo sends the first failure straight back, without the lead's words.
  const repair = text.match(/This step is not finished: node --test (tip|split)/);
  const build = repair ? [0, 'REPAIR', repair[1]] : text.match(/(BUILD|REPAIR) (tip|split)/);
  if (build) return { files: files(cwd, build[2], build[1] === 'REPAIR' || build[2] === 'split'), push: build[2] === 'split', text: `I wrote ${build[2]}.js and its test.` };
  return null;
}
