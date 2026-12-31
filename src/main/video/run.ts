import { spawn } from 'node:child_process';
import { rename, rm } from 'node:fs/promises';
import path from 'node:path';

const env = () => Object.fromEntries(['SystemRoot', 'TEMP', 'TMP', 'PATH'].flatMap((k) => (process.env[k] ? [[k, process.env[k]!]] : [])));
const why = (said: string) => said.split(/\r?\n/).map((l) => l.replace(/^\[[^\]]*\]\s*/, '').trim()).filter(Boolean).at(-1)?.slice(0, 200) || 'no reason given';

export function ffmpeg(program: string, args: string[], cwd: string, signal: AbortSignal, takes = false, level = 'error') {
  const child = spawn(program, ['-hide_banner', '-loglevel', level, '-nostdin', '-y', ...args], { cwd, windowsHide: true, stdio: [takes ? 'pipe' : 'ignore', 'ignore', 'pipe'], signal, env: env() });
  let said = '';
  child.stderr!.on('data', (d: Buffer) => (said = (said + d).slice(-8000)));
  const done = new Promise<string>((resolve, reject) => {
    child.once('error', (e) => reject(signal.aborted ? Error('It was stopped.') : e));
    child.once('close', (code) => (code === 0 ? resolve(said) : reject(Error(signal.aborted ? 'It was stopped.' : `FFmpeg could not do this: ${why(said)}`))));
  });
  // Whoever writes to it hears of the end through `done`.
  done.catch(() => {});
  child.stdin?.on('error', () => {});
  return { child, done };
}
/** The result takes its place only when it is whole. */
export async function whole(file: string, make: (part: string) => Promise<unknown>) {
  const { dir, name, ext } = path.parse(file);
  const part = path.join(dir, `.${name}.part${ext}`);
  try {
    await make(part);
    await rename(part, file);
  } finally {
    await rm(part, { force: true }).catch(() => {});
  }
}
