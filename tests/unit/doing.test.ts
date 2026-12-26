import assert from 'node:assert/strict';
import test from 'node:test';
import { plainly } from '../../src/shared/doing';

const said: [string, string][] = [
  [String.raw`"C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -Command 'Get-Content -Raw docs\timetable.txt'`, 'Reads timetable.txt'],
  [String.raw`"C:\Program Files\PowerShell\7\pwsh.exe" -NoProfile -Command "npm test"`, 'Runs the tests'],
  [String.raw`C:\WINDOWS\System32\WindowsPowerShell\v1.0\powershell.exe -Command "Get-ChildItem -Recurse"`, 'Looks through the folder'],
  [String.raw`"C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -Command '$x = [xml]::new(); Frobnicate $x`, 'Runs a command'],
  ['bash -lc "cd app && npm run build"', 'Builds the project'],
  ["/bin/bash -lc 'rg -n \"foo\" src'", 'Searches the files'],
  ['node --test tests/grid.test.js', 'Runs the tests'],
  ['npm run test:unit', 'Runs the tests'],
  ['node --check app.js', 'Checks the code for mistakes'],
  ['python -c "print(1)"', 'Runs a small script'],
  ['python tools/make_table.py --all', 'Runs make_table.py'],
  ['Bash: git diff --stat', 'Looks at what changed'],
  ['Read: src/pages/exam.tsx', 'Reads exam.tsx'],
  ['Edit: src/pages/exam.tsx', 'Edits exam.tsx'],
  ['WebSearch', 'Searches the web'],
  ['write index.html', 'Writes index.html'],
  ['grep timetable', 'Searches the files'],
  ['src/grid.ts', 'Edits grid.ts'],
  ['src/grid.ts, src/clash.ts', 'Edits 2 files'],
  ['', 'Thinking'],
];
for (const [raw, words] of said) test(`${raw.slice(0, 70) || 'nothing yet'} is said as "${words}"`, () => assert.equal(plainly(raw).words, words));

test('words that are already plain stay as they are', () => {
  for (const line of ['Thinking', 'It is waiting for the user to approve a step.', 'Gets ready', 'Searched the web: exam dates', 'Read the draft and find clashes', 'Done. Look at its changes, then add them to the project.', 'Writing index.html'])
    assert.deepEqual(plainly(line), { words: line });
});
test('the exact command stays available', () => {
  assert.equal(plainly('npm test').exact, 'npm test');
  assert.equal(plainly('Bash: npm test').exact, 'npm test');
});
