import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Stage } from './stage';

/** Where Blender usually is on Windows. The newest one is taken. It never comes with Milo, and Milo changes nothing in it. */
export function findBlender(env: NodeJS.ProcessEnv = process.env): string | null {
  const places = [
    ...(env.ProgramFiles ? [path.join(env.ProgramFiles, 'Blender Foundation')] : []),
    ...(env.USERPROFILE ? [path.join(env.USERPROFILE, 'Blender')] : []),
    ...(env.LOCALAPPDATA ? [path.join(env.LOCALAPPDATA, 'Programs', 'Blender Foundation')] : []),
  ];
  const found = places.flatMap((p) => {
    try {
      return readdirSync(p).map((d) => ({ file: path.join(p, d, 'blender.exe'), version: versionIn(d) }));
    } catch {
      return [];
    }
  });
  const steam = env['ProgramFiles(x86)'] && path.join(env['ProgramFiles(x86)'], 'Steam', 'steamapps', 'common', 'Blender', 'blender.exe');
  // Its colours and its fast light are what the scenes are made for, from this version on.
  const good = found.filter((f) => f.version >= 402 && existsSync(f.file)).sort((a, b) => b.version - a.version);
  return good[0]?.file ?? (steam && existsSync(steam) ? steam : null);
}
const versionIn = (name: string) => {
  const m = /(\d+)\.(\d+)/.exec(name);
  return m ? Number(m[1]) * 100 + Number(m[2]) : 0;
};

export type Blender = { program: string; script: string };
/** This long without a new picture, and it has hung. The first one takes longest: Blender gets its light ready. */
const SILENT_MS = 180_000;
/**
 * Lets Blender draw the 3D of a scene, picture by picture, and puts the result into the page in place of its own. Words, labels
 * and captions stay the page's. False: this page has no 3D that can be handed over.
 */
export async function drawnByBlender({ program, script }: Blender, stage: Stage, folder: string, frames: number, rate: number, pace: number, signal: AbortSignal, onFrame?: (done: number) => void): Promise<boolean> {
  const head = await stage.ask<object | null>('window.solidParts ? window.solidParts.head() : null');
  if (!head) return false;
  const name = '.blender';
  const home = path.join(folder, name);
  await rm(home, { recursive: true, force: true });
  await mkdir(home, { recursive: true });
  const all = Array.from({ length: frames }, (_, i) => `f${String(i).padStart(5, '0')}`);
  for (const [i, f] of all.entries()) {
    signal.throwIfAborted();
    await writeFile(path.join(home, `${f}.json`), await stage.ask<string>(`JSON.stringify(window.solidParts.at(${(i / rate) * pace}))`));
  }
  await writeFile(path.join(home, 'job.json'), JSON.stringify({ head, frames: all }));
  await run(program, ['-b', '--factory-startup', '--disable-autoexec', '-noaudio', '--python-exit-code', '3', '-P', script, '--', home], home, signal, onFrame);
  if (!existsSync(path.join(home, `${all.at(-1)}.jpg`))) throw Error('Blender did not draw all pictures.');
  await stage.ask(`window.solidParts.show(${JSON.stringify(name)}, ${rate / pace})`);
  return true;
}

function run(program: string, args: string[], cwd: string, signal: AbortSignal, onFrame?: (done: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const env = Object.fromEntries(['SystemRoot', 'TEMP', 'TMP', 'PATH', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'ProgramData'].flatMap((k) => (process.env[k] ? [[k, process.env[k]!]] : [])));
    const child = spawn(program, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], signal, env });
    let said = '', silent: NodeJS.Timeout | undefined;
    const alive = () => {
      clearTimeout(silent);
      silent = setTimeout(() => (said += '\nError: it stopped drawing.', child.kill()), SILENT_MS);
    };
    alive();
    let rest = '';
    child.stdout.on('data', (d: Buffer) => {
      const lines = (rest + d).split(/\r?\n/);
      rest = lines.pop() || '';
      for (const l of lines) {
        const done = /^DRAWN (\d+)/.exec(l);
        if (done) alive(), onFrame?.(Number(done[1]));
        else said = `${said}\n${l}`.slice(-6000);
      }
    });
    child.stderr.on('data', (d: Buffer) => (said = (said + d).slice(-6000)));
    child.once('error', (e) => (clearTimeout(silent), reject(signal.aborted ? Error('It was stopped.') : e)));
    child.once('close', (code) => {
      clearTimeout(silent);
      if (code === 0) resolve();
      else reject(Error(signal.aborted ? 'It was stopped.' : `Blender could not draw this: ${said.split(/\r?\n/).filter((l) => /error/i.test(l)).at(-1)?.trim().slice(0, 200) || 'no reason given'}`));
    });
  });
}
