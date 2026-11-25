import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  insideRoot,
  planAntigravityTerminal,
  WorkspaceRequiredError,
} from '../../src/main/antigravityTerminal';
import { schemas } from '../../src/shared/validation';

const exe = 'C:\\Users\\Someone\\AppData\\Local\\agy\\bin\\agy.exe';
const workspace = 'D:\\Projects\\calculator project';
const signinRoot = 'C:\\Users\\Someone\\AppData\\Roaming\\Milo\\antigravity-signin';

test('the interactive CLI runs with no arguments in the open workspace root only', () => {
  assert.deepEqual(planAntigravityTerminal('interactive', { executable: exe, workspaceRoot: workspace, signinRoot }), {
    file: exe,
    args: [],
    cwd: path.resolve(workspace),
  });
});

test('without an explicitly opened workspace the CLI never falls back to another folder', () => {
  for (const workspaceRoot of [null, undefined, '', 'relative\\folder'])
    assert.throws(
      () => planAntigravityTerminal('interactive', { executable: exe, workspaceRoot, signinRoot }),
      WorkspaceRequiredError,
    );
});

test('sign-in runs only `acp --login` in Milo’s stable sign-in folder', () => {
  const plan = planAntigravityTerminal('signin', { executable: exe, workspaceRoot: workspace, signinRoot });
  assert.deepEqual(plan.args, ['acp', '--login']);
  assert.equal(plan.cwd, path.resolve(signinRoot));
  assert.throws(() => planAntigravityTerminal('signin', { executable: exe, signinRoot: 'relative' }), /sign-in folder/);
});

test('a missing, relative or non-exe CLI is refused with a pointer to Installation settings', () => {
  for (const executable of [null, 'agy.exe', 'C:\\tools\\agy.cmd', 'C:\\tools\\agy'])
    assert.throws(
      () => planAntigravityTerminal('interactive', { executable, workspaceRoot: workspace, signinRoot }),
      /Installation/,
    );
});

test('cwd containment accepts the root and its children only', () => {
  assert.equal(insideRoot(workspace, workspace), true);
  assert.equal(insideRoot(workspace, path.join(workspace, 'src')), true);
  assert.equal(insideRoot(workspace, path.join(workspace, '..')), false);
  assert.equal(insideRoot(workspace, 'D:\\Projects\\calculator project-other'), false);
  assert.equal(insideRoot(workspace, 'C:\\Windows'), false);
});

test('IPC accepts only a kind and workspace: no command, path, arguments or cwd', () => {
  const schema = schemas['antigravity.terminal'];
  const id = '0d8f8a52-3c1d-4c29-9a4a-1e0f3b1c2d3e';
  assert.equal(schema.safeParse({ kind: 'signin' }).success, true);
  assert.equal(schema.safeParse({ kind: 'interactive', workspaceId: id }).success, true);
  assert.equal(
    schema.safeParse({ kind: 'interactive', workspaceId: id, tabId: `terminal:agy:${id}` }).success,
    true,
  );
  for (const bad of [
    { kind: 'interactive', workspaceId: id, command: 'powershell.exe' },
    { kind: 'interactive', workspaceId: id, args: ['--dangerously-skip-permissions'] },
    { kind: 'interactive', workspaceId: id, cwd: 'C:\\Windows' },
    { kind: 'interactive', workspaceId: id, path: 'C:\\evil\\agy.exe' },
    { kind: 'signin', args: ['acp'] },
    { kind: 'interactive' },
    { kind: 'shell', workspaceId: id },
    { kind: 'interactive', workspaceId: id, tabId: 'terminal:../../x' },
  ])
    assert.equal(schema.safeParse(bad).success, false, JSON.stringify(bad));
  // The setup controller no longer accepts an "open-cli" action.
  assert.equal(schemas['antigravity.cliAccount'].safeParse({ action: 'open-cli' }).success, false);
});
