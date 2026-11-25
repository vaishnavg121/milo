import path from 'node:path';

/** Thrown when the interactive CLI is requested without an explicitly opened workspace. */
export class WorkspaceRequiredError extends Error {
  constructor() {
    super('Open a folder to use Antigravity CLI.');
  }
}

export type AntigravityTerminalPlan = { file: string; args: string[]; cwd: string };

/** True when `candidate` is `root` itself or a folder inside it (case-insensitive on Windows). */
export function insideRoot(root: string, candidate: string) {
  const r = path.relative(path.resolve(root), path.resolve(candidate));
  return r === '' || (!r.startsWith('..') && !path.isAbsolute(r));
}

/**
 * Decide exactly what an Antigravity terminal tab runs. Only two programs are possible:
 * the interactive CLI (no arguments) in the open workspace, or the official sign-in
 * (`acp --login`) in Milo's own sign-in folder. Nothing comes from the renderer.
 */
export function planAntigravityTerminal(
  kind: 'interactive' | 'signin',
  context: { executable: string | null; workspaceRoot?: string | null; signinRoot: string },
): AntigravityTerminalPlan {
  const file = context.executable;
  if (!file || !path.isAbsolute(file) || path.extname(file).toLowerCase() !== '.exe')
    throw Error(
      'Antigravity CLI is not installed. Install it in Settings → AI & Agents → Antigravity → Installation.',
    );
  if (kind === 'signin') {
    if (!path.isAbsolute(context.signinRoot)) throw Error('Milo’s sign-in folder is unavailable.');
    return { file, args: ['acp', '--login'], cwd: path.resolve(context.signinRoot) };
  }
  // AGENTS.md: user-controlled execution only inside an explicitly opened workspace.
  if (!context.workspaceRoot || !path.isAbsolute(context.workspaceRoot))
    throw new WorkspaceRequiredError();
  const cwd = path.resolve(context.workspaceRoot);
  if (!insideRoot(context.workspaceRoot, cwd)) throw Error('The CLI must start inside the open folder.');
  return { file, args: [], cwd };
}
