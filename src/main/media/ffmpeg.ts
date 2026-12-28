import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { resolveProgram } from '../pluginService';

/** FFmpeg on this computer, also when winget added it after Milo was started. */
export function findFfmpeg(env: NodeJS.ProcessEnv = process.env): string | null {
  const known = resolveProgram('ffmpeg.exe', env);
  if (known || !env.LOCALAPPDATA) return known;
  const winget = path.join(env.LOCALAPPDATA, 'Microsoft', 'WinGet');
  const link = path.join(winget, 'Links', 'ffmpeg.exe');
  if (existsSync(link)) return link;
  const inside = (folder: string) => {
    try {
      return readdirSync(folder).map((name) => path.join(folder, name));
    } catch {
      return [];
    }
  };
  const builds = inside(path.join(winget, 'Packages')).filter((f) => path.basename(f).startsWith('Gyan.FFmpeg')).flatMap(inside);
  return builds.map((b) => path.join(b, 'bin', 'ffmpeg.exe')).find((f) => existsSync(f)) || null;
}
