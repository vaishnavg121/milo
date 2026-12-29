import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { claudeAction, openCodeActions, parseCommand, readsOnly, reviewAction, type Shell } from '../../src/main/approvalPolicy';
import { cliServiceFixture } from '../support/cliServiceFixture';

async function project() {
  const top = await mkdtemp(path.join(os.tmpdir(), 'milo-approval-'));
  const root = path.join(top, 'project');
  await mkdir(path.join(root, 'src'), { recursive: true });
  await mkdir(path.join(root, 'node_modules', '.bin'), { recursive: true });
  await writeFile(path.join(root, 'node_modules', '.bin', 'tsc'), '');
  await writeFile(path.join(root, 'package.json'), JSON.stringify({ scripts: {
    test: 'vitest run', build: 'vite build', wipe: 'rimraf dist', prebundle: 'npm install', bundle: 'vite build', deploy: 'node ship.js',
  } }));
  await writeFile(path.join(top, 'outside.txt'), 'x');
  // A junction needs no special rights on Windows.
  await symlink(top, path.join(root, 'escape'), 'junction');
  const runs = async (level: 'commands' | 'serious', command: string, shell: Shell = 'bash') =>
    !(await reviewAction(level, root, { kind: 'command', command, shell })).ask;
  return { top, root, runs, close: () => rm(top, { recursive: true, force: true }) };
}

const READS = ['ls -la', 'cat src/a.ts', 'git status', 'git diff --stat HEAD~1 -- src/a.ts', 'git log --oneline -5', 'git show HEAD:src/a.ts', 'git diff main..dev',
  'grep -rn "todo" src | head -20', 'rg "a|b" src 2>/dev/null', 'pwd && ls src', 'cd src && cat a.ts', 'node --version', 'find . -name "*.ts"', 'echo "done: all"'];
const WORK = ['npm test', 'npm run build', 'npx tsc --noEmit', 'node src/a.js', 'node --test', 'node --test --test-reporter=spec tests/a.test.js', 'node --test .', 'node --test *.test.js', 'node --test a.test.js src/b.test.js', 'python -m pytest -q', 'python tool.py --fast', 'mkdir -p src/new',
  'git add -A && git commit -m "Fix: the parser"', 'echo hi > notes.txt', 'mv src/a.ts src/b.ts', 'git checkout -b feature'];
const SERIOUS = [
  // Deleting and discarding
  'rm -rf src', 'rm notes.txt', 'npm test && rm -rf src', 'npm test; rm x', 'ls | xargs rm', 'find . -delete', 'find . -exec rm {} +', 'git reset --hard', 'git clean -fd', 'git checkout .', 'git checkout -- a', 'git stash', 'git branch -D x', 'npm run wipe',
  // Installing
  'npm install left-pad', 'npm ci', 'npm run bundle', 'npx cowsay hi', 'npx vitest', 'pip install x', 'python -m pip install x', 'winget install x',
  // Internet and pushing
  'curl https://example.com', 'git push', 'git pull', 'git fetch', 'git clone https://example.com/a', 'npm run deploy', 'npm publish',
  // Outside the project or protected
  'node --test ../outside.test.js', 'node --test --import=./x.js .', 'node --test . --require x', 'cat ../outside.txt', 'cat /etc/passwd', 'cat ~/.ssh/id_rsa', 'cat escape/outside.txt', 'cat .env', 'cat .env.local', 'cat .e*', 'git show HEAD:.env', 'cat .git/config', 'echo x > ../y', 'echo x > .git/hooks/pre-commit', 'cp src/a.ts /tmp/a', 'cd .. && ls', 'cd src && cat ../../outside.txt', 'grep x --file=/etc/passwd', 'cat server.pem', 'echo x > .npmrc', 'cat src\\..\\..\\outside.txt',
  // Hidden or unclear
  'echo $(rm x)', 'echo `rm x`', 'echo "$(rm x)"', 'cat $HOME/x', 'ls & rm x', 'bash -c "rm x"', 'eval "rm x"', 'sudo ls', 'FOO=1 ls', 'ls # \'\nrm x #\'', 'cat <<EOF\nx\nEOF', '"r"m x', './build.sh', 'node -e "1"', 'python -c "1"', 'sed -i s/a/b/ x', 'awk 1 x', 'git -c core.pager=x log', 'git diff --output=x', 'rg --pre ./x a', 'some-unknown-tool', 'ls\u2028rm x', 'cat a\\"; rm x; echo "', '', 'git commit --amend', 'git commit --no-verify -m x',
];

test('approval levels: reading runs from the middle level, project work only from the last', async () => {
  const p = await project();
  try {
    for (const c of READS) {
      assert.equal(await p.runs('commands', c), true, `reads: ${c}`);
      assert.equal(await p.runs('serious', c), true, `reads: ${c}`);
      assert.equal((await reviewAction('ask', p.root, { kind: 'command', command: c, shell: 'bash' })).ask, true, `asks: ${c}`);
    }
    for (const c of WORK) {
      assert.equal(await p.runs('commands', c), false, `asks for commands: ${c}`);
      assert.equal(await p.runs('serious', c), true, `works: ${c}`);
    }
  } finally {
    await p.close();
  }
});

test('approval levels: serious, hidden and unknown commands always ask, in every shell', async () => {
  const p = await project();
  try {
    for (const c of SERIOUS)
      for (const shell of ['bash', 'powershell', 'unknown'] as const)
        for (const level of ['commands', 'serious'] as const) assert.equal(await p.runs(level, c, shell), false, `${level}/${shell}: ${JSON.stringify(c)}`);
    for (const c of ['Remove-Item src -Recurse', 'Get-ChildItem | Remove-Item', 'Get-ChildItem | ForEach-Object { del $_ }', '& "C:\\x.exe"', 'Get-Content env:PATH', 'Get-Content $env:USERPROFILE\\x', 'Invoke-WebRequest https://example.com -OutFile a', 'Start-Process x', 'New-Item -ItemType Junction -Path a -Target b', '[IO.File]::Delete("a")', 'powershell -EncodedCommand AAAA', 'Get-Content C:\\Windows\\win.ini'])
      assert.equal(await p.runs('serious', c, 'powershell'), false, c);
    // An unknown shell may be cmd.exe, where a single quote does not quote.
    assert.equal(await p.runs('serious', "echo 'a' && ls", 'unknown'), false);
  } finally {
    await p.close();
  }
});

test('approval levels: the script inside Codex’s PowerShell wrapper is what counts', async () => {
  const p = await project();
  const shell = '"C:\\\\WINDOWS\\\\System32\\\\WindowsPowerShell\\\\v1.0\\\\powershell.exe" -Command ';
  try {
    assert.equal(await p.runs('commands', `${shell}'Get-Content src/a.ts'`, 'unknown'), true);
    assert.equal(await p.runs('commands', `${shell}"Get-ChildItem -Path 'src' -Recurse | Select-Object -First 5"`, 'unknown'), true);
    assert.equal(await p.runs('serious', `${shell}'npm test'`, 'unknown'), true);
    for (const c of [`${shell}'Remove-Item src'`, `${shell}'Get-Content a' ; Remove-Item b`, `${shell}'Get-Content a; Remove-Item b'`, `${shell}'Invoke-WebRequest https://example.com'`, `"C:\\\\Temp\\\\powershell.exe" -Command 'ls'`])
      assert.equal(await p.runs('serious', c, 'unknown'), false, c);
  } finally {
    await p.close();
  }
});

test('approval levels: edits run only inside the project, and never for deletes or protected files', async () => {
  const p = await project();
  const edit = async (file: string, deletes = false) => !(await reviewAction('commands', p.root, { kind: 'edit', paths: [path.resolve(p.root, file)], deletes })).ask;
  try {
    assert.equal(await edit('src/new.ts'), true);
    assert.equal(await edit('src/new.ts', true), false);
    for (const file of ['../outside.txt', 'escape/outside.txt', '.env', '.git/config', '.github/workflows/ci.yml', '.vscode/tasks.json', '.husky/pre-commit']) assert.equal(await edit(file), false, file);
    assert.equal((await reviewAction('serious', p.root, { kind: 'edit', paths: [] })).ask, true);
  } finally {
    await p.close();
  }
});

test('approval levels: only known tools of Claude Code and whole OpenCode commands are judged', () => {
  assert.equal(claudeAction('Write', {}, ['/p/a']).kind, 'edit');
  assert.equal(claudeAction('Bash', { command: 'ls' }, []).kind, 'command');
  for (const [tool, input] of [['Bash', { command: 'ls', run_in_background: true }], ['WebFetch', { url: 'x' }], ['KillShell', {}], ['Glob', { pattern: '../**' }]] as const)
    assert.equal(claudeAction(tool, input, []).kind, 'other', tool);
  assert.deepEqual(openCodeActions({ action: 'glob', resources: ['**/*.js'] }), [{ kind: 'read', paths: ['**/*.js'] }]);
  assert.deepEqual(openCodeActions({ action: 'glob', resources: ['../*.js'] }), [{ kind: 'other' }]);
  assert.deepEqual(openCodeActions({ action: 'grep', resources: ['TODO'], metadata: { path: '../x' } }), [{ kind: 'other' }]);
  assert.deepEqual(openCodeActions({ action: 'shell', resources: ['git status *'] }), [{ kind: 'other' }]);
  assert.equal(openCodeActions({ action: 'shell', resources: ['ls', 'rm x'] }).length, 2);
  assert.equal(openCodeActions({ action: 'shell', resources: [] })[0].kind, 'other');
  // A page may speak of removing something. Only what the edit itself does counts.
  const edit = (metadata: Record<string, unknown>) => (openCodeActions({ action: 'edit', resources: ['index.html'], metadata })[0] as { deletes?: boolean }).deletes;
  assert.equal(edit({ files: [{ type: 'add', path: 'index.html', after: '<button aria-label="Remove a glass">-</button>' }], diff: '--- /dev/null\n+++ b/index.html\n+<button aria-label="Remove a glass">\n+const words = {"delete": 1}' }), false);
  for (const metadata of [{ files: [{ file: 'index.html', status: 'deleted', patch: '' }] }, { files: [] }, { files: [{ type: 'update', movePath: 'x.html' }] }, { diff: '--- a/index.html\n+++ /dev/null' }, { action: 'remove' }, { patch: '*** Begin Patch\n*** Delete File: index.html' }]) assert.equal(edit(metadata), true, JSON.stringify(metadata));
  assert.equal(parseCommand('ls "a', 'bash'), null);
});

test('service: the level in Settings lets Codex run an edit, still asks for a delete, and changes at once', async () => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    f.repo.saveSetting(`chat.mode/${id}`, 'work');
    (f.service as any).root = () => ({ root: f.root, workspaceId: 'ws' });
    await f.service.send('codex', id, 'ws', 'Fix the parser.');
    const events = f.codex.events as any;
    const request = (kind: string, extra: object) => events.approval({ kind, params: {}, paths: [], ...extra });
    const waiting = async () => (await f.service.state('codex', id)).approvals;
    const answer = async (pending: Promise<string>, decision: 'accept' | 'decline') => {
      for (let i = 0; i < 50 && !(await waiting()).length; i++) await new Promise((r) => setTimeout(r, 5));
      const [card] = await waiting();
      assert.ok(card, 'a card waits');
      f.service.approve('codex', id, card.id, decision);
      return { card, decision: await pending };
    };
    const file = path.join(f.root, 'a.ts');
    // The default asks for everything.
    assert.equal((await answer(request('file', { paths: [file], deletes: false }), 'decline')).decision, 'decline');
    f.repo.updatePreferences({ approvalLevel: 'serious' });
    assert.equal(await request('file', { paths: [file], deletes: false }), 'accept');
    assert.equal(await request('command', { params: { command: 'node --test' } }), 'accept');
    assert.match((await answer(request('file', { paths: [file], deletes: true }), 'decline')).card.why!, /deletes/);
    assert.match((await answer(request('command', { params: { command: 'rm a.ts' } }), 'decline')).card.why!, /deletes/);
    // Outside its sandbox, Codex may only read by itself.
    assert.ok((await answer(request('command', { params: { command: 'node --test', reason: 'Retry without the sandbox' } }), 'decline')).card);
    assert.ok((await answer(request('command', { params: { command: 'ls', networkApprovalContext: { host: 'x' } } }), 'decline')).card);
    assert.equal((await waiting()).length, 0);
  } finally {
    await f.close();
  }
});

test('reading the files Milo made for the conversation never asks; anything more still does', () => {
  const file = process.platform === 'win32' ? 'C:\\milo\\records\\chat\\for-codex.md' : '/milo/records/chat/for-codex.md';
  const other = process.platform === 'win32' ? 'C:\\milo\\records\\other\\for-codex.md' : '/milo/records/other/for-codex.md';
  const files = new Set([file.toLowerCase()]);
  const q = `"${file}"`;
  for (const c of [`Get-Content ${q}`, `Get-Content ${q} | Select-Object -Skip 40 -First 80`, `Select-String -Path ${q} -Pattern "first test"`.replace(`-Path ${q} -Pattern "first test"`, `"first test" ${q}`), `Get-Content -Path ${q} -TotalCount 50`])
    assert.ok(readsOnly(files, c, 'powershell'), c);
  if (process.platform !== 'win32')
    for (const c of [`cat ${file}`, `sed -n 10,40p ${file}`, `grep -n -F MARK-3. ${file}`, `/bin/bash -lc 'rg -n needle ${file} | head -20'`]) assert.ok(readsOnly(files, c, 'bash'), c);
  for (const c of [`cat ${other}`, `cat ${file} ${other}`, `cat ${file} notes.txt`, `cat ${file} > copy.txt`, `cat ${file}; rm -rf x`, `cat ${file} | tee x`, `sed -i s/a/b/ ${file}`, `grep -f ${other} ${file}`, `rg --pre=sh x ${file}`, `cat $HOME/x ${file}`, `rm ${file}`, 'cat notes.txt', `grep needle ${file} notes.txt`])
    assert.ok(!readsOnly(files, c, 'bash'), c);
  assert.ok(!readsOnly(new Set(), `cat ${file}`, 'bash'));
});

test('the last exit code may be printed; every other variable still asks', async () => {
  const p = await project();
  const ps = '"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command ';
  try {
    for (const [c, shell] of [['npm test; echo "EXIT=$LASTEXITCODE"', 'powershell'], ['npm test; exit $LASTEXITCODE', 'powershell'], ['npm test; echo "exit $?"', 'bash'], ['npm test *> $null; "exit: $LASTEXITCODE"; node src/a.js 100 3; "exit: $LASTEXITCODE"', 'powershell'], [`Set-Location -LiteralPath '${p.root}'; npm test; "EXIT=$LASTEXITCODE"`, 'powershell'], [`cd "${p.root}" && npm test 2>&1 | tail -n 25; echo "EXIT=$?"`, 'bash'], ['node src/a.js 100. 3', 'bash'], ['cmd /c npm test', 'powershell'], ["C:\\Windows\\System32\\cmd.exe /c 'npm test'", 'powershell'], ['python tool.py add " Desk Lamp " 2 19.95', 'bash'], ['Get-Command npm', 'powershell'],
      ...(process.platform === 'win32' ? [[`cd "/${p.root[0].toLowerCase()}${p.root.slice(2).replace(/\\/g, '/')}" && pwd && ls -la`, 'bash'] as const] : []), [`${ps}'npm test; echo "EXIT=$LASTEXITCODE"'`, 'unknown'], ['node --test; echo "exit=$?"', 'unknown']] as const)
      assert.equal(await p.runs('serious', c, shell), true, c);
    for (const [c, shell] of [['echo $LASTEXITCODE', 'bash'], ['echo $LASTEXITCODE:x', 'powershell'], ['cat $LASTEXITCODEX', 'powershell'], ['npm test; echo $env:PATH', 'powershell'], ['npm test; rm $?', 'bash'], ['echo $LASTEXITCODE', 'unknown'], ['npm test; echo $?x', 'unknown'], ['npm test; rm $?', 'unknown'], ['$? = 1; ls', 'powershell'], ['$?', 'bash'], ['npm test; "exit: 0"', 'bash'], ['npm test; "x" | iex', 'powershell'], ['npm test; & "rm"', 'powershell'], ['npm test; "a"b', 'powershell'], ['"x" > ../y', 'powershell'], ["Set-Location -LiteralPath '..'; npm test", 'powershell'], ['cat .env.', 'bash'], ['cat ".env "', 'bash'], ['cat "src/.git. /config"', 'bash'], ['cat ".. /x"', 'bash'], ['cat "id_rsa ."', 'bash'], ['cat ...', 'bash'], ['cmd /c del x', 'powershell'], ['cmd /c "npm test & del x"', 'powershell'], ['cmd /c npm test & del x', 'powershell'], ['cmd /c echo %PATH%', 'powershell'], ['cmd /k npm test', 'powershell'], ["cmd /c 'npm test' ; rm x", 'powershell'], ["cmd /c 'npm test && del x'", 'powershell'], ["C:\\Temp\\cmd.exe /c 'npm test'", 'powershell']] as const)
      assert.equal(await p.runs('serious', c, shell), false, c);
  } finally {
    await p.close();
  }
});

test('looking into a PDF of the project runs, and a colon inside a word is no place', async () => {
  const p = await project();
  try {
    for (const c of ['pdfinfo src/a.pdf', 'pdftotext -layout -f 1 -l 3 src/a.pdf -', 'pdftotext.exe -v', "rg -n 'slots:' src/a.js", 'node src/a.js range:71-75', 'pdftotext src/a.pdf - | head -20'])
      assert.equal(await p.runs('serious', c, 'bash'), true, c);
    for (const c of ['pdfinfo ../a.pdf', 'pdfinfo /etc/a.pdf', 'pdftotext src/a.pdf', 'pdftotext src/a.pdf src/a.txt', 'pdftotext -upw x src/a.pdf -', 'pdftotext src/a.pdf - > ../x', 'pdfinfo https://example.com/a.pdf', 'rg x .env:data', 'cat src/a.js:hidden', 'rg x C:secret', 'rg x ab:/etc/passwd', 'node src/a.js C:x'])
      assert.equal(await p.runs('serious', c, 'bash'), false, c);
    for (const c of ['Get-Content env:PATH', 'Get-Content C:notes.txt', 'Select-String x env:PATH', 'Get-ChildItem hklm:'])
      assert.equal(await p.runs('serious', c, 'powershell'), false, c);
  } finally {
    await p.close();
  }
});
