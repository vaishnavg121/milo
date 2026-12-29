import { plainName } from '../../src/shared/modelNames';
import assert from 'node:assert/strict';
import test from 'node:test';
import { plainly, shellInner } from '../../src/shared/doing';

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
  ['Bash: echo hi > note.txt', 'Writes note.txt'],
  ['Bash: echo start && cat .git 2>/dev/null', 'Runs a command'],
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

test('a command is shown whole, only without the shell that every command runs in', () => {
  const ps = '"C:\\\\WINDOWS\\\\System32\\\\WindowsPowerShell\\\\v1.0\\\\powershell.exe" -Command ';
  assert.equal(shellInner(`${ps}'Get-Content lamps.html'`), 'Get-Content lamps.html');
  // The program quotes as a POSIX shell would: 'a'"'"'b' is a'b.
  assert.equal(shellInner(`${ps}'$p = '"'"'lamps.html'"'"'; rm $p'`), "$p = 'lamps.html'; rm $p");
  assert.equal(shellInner('bash -lc "echo \\"hi\\" && ls"'), 'echo "hi" && ls');
  // Anything that is not surely only a shell and its command stays as it is.
  for (const line of ['rm notes.txt', 'python -m unittest', `${ps}'open`, 'powershell -ExecutionPolicy Bypass -Command ls', 'bash script.sh now']) assert.equal(shellInner(line), line);
});

test('a file that is built first and written at the end is said by its name', () => {
  assert.equal(plainly("$ @'\n<h1>Lamps</h1>\n'@ | Set-Content lamps.html").words, 'Writes lamps.html');
});

test('a file by its whole Windows path is a file, not a command', () => {
  assert.equal(plainly('C:\\Users\\me\\Test shop\\catalogue.html').words, 'Edits catalogue.html');
});

test('the folder of a copy that Milo made is not named by its number', () => {
  assert.equal(plainly('read: C:\\data\\auto-work\\932e93e7\\3a5bbbd5').words, 'Looks through the folder');
  assert.equal(plainly('read: C:\\data\\auto-work\\932e93e7\\3a5bbbd5\\index.html').words, 'Reads index.html');
});

test('a free model goes by its own name, without its maker and without “free”', () => {
  assert.equal(plainName('NVIDIA: Nemotron 3.5 Super VL (free)'), 'Nemotron 3.5 Super VL');
  assert.equal(plainName('GLM-4.5-Flash'), 'GLM-4.5-Flash');
});
