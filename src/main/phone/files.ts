import { open, opendir, realpath, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileKind, type PhoneFile, type PhoneFilePart, type PhoneFiles, type PhoneFolder } from '../../shared/phone';
import { PRIVATE } from '../autoGit';

type Project = { path: string; name: string; available: boolean };

/** What a phone gets with one question. The rest follows with the next one. */
export const PART = 512 * 1024;
const MOST = 200 * 1024 * 1024;
/** Nobody made these by hand, and nobody looks for them. */
const NOISE = new Set(['node_modules', 'bower_components', '__pycache__', 'venv', 'site-packages', 'target', 'coverage', 'vendor', '$RECYCLE.BIN', 'AppData']);
const DULL = /^(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|uv\.lock|poetry\.lock|Cargo\.lock|thumbs\.db|desktop\.ini)$|\.(log|tmp|map|pyc|tsbuildinfo)$/i;
/** A look at the newest files stays short, also in a very large folder. */
const DEEP = 7;
const ENTRIES = 6000;
const TIME_MS = 2500;
const NEWEST = 60;
const KEEP_MS = 5000;

const slashed = (p: string) => p.split(path.sep).join('/');
/** Hidden folders hold settings, Git and Milo's own notes. Files that look like keys or passwords stay on the computer. */
const kept = (relative: string) => {
  const parts = relative.split('/');
  return PRIVATE.test(relative) || parts.some((p) => p.startsWith('.') || NOISE.has(p));
};

/** The files of the projects Milo knows, for a phone to look at and to save. It only reads. */
export class PhoneFileDesk {
  private seen = new Map<string, { at: number; files: Promise<PhoneFile[]> }>();
  constructor(private projects: () => Promise<Project[]>) {}

  /** The newest files, of one project or of all. */
  async newest(only?: string): Promise<PhoneFiles> {
    const projects = await this.projects();
    const wanted = only === undefined ? projects : [await this.project(only)];
    const found = await Promise.all(wanted.filter((p) => p.available).map((p) => this.look(p).catch(() => [])));
    return {
      projects: projects.map(({ path: p, name, available }) => ({ path: p, name, available })),
      files: found.flat().sort((a, b) => b.changedAt - a.changedAt).slice(0, only === undefined ? 120 : NEWEST),
    };
  }

  async folder(project: string, relative: string): Promise<PhoneFolder> {
    const { name } = await this.project(project);
    const folder = await this.inside(project, relative);
    const folders: PhoneFolder['folders'] = [];
    const names: string[] = [];
    let more = false;
    for await (const item of await opendir(folder.real).catch(() => { throw new Error('This folder is no longer there.'); })) {
      const at = folder.relative ? `${folder.relative}/${item.name}` : item.name;
      if (kept(at) || item.isSymbolicLink()) continue;
      if (folders.length + names.length >= 1000) {
        more = true;
        break;
      }
      if (item.isDirectory()) folders.push({ name: item.name, path: at });
      else if (item.isFile()) names.push(at);
    }
    const files = (await Promise.all(names.map((at) => this.describe({ path: project, name }, folder.base, at)))).filter((f): f is PhoneFile => Boolean(f));
    const order = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true });
    return { folders: folders.sort(order), files: files.sort(order), more };
  }

  /** One part of a file. `stamp` is what the first part said, so that parts of two versions never end up in one file. */
  async part(project: string, relative: string, at: number, stamp?: string): Promise<PhoneFilePart> {
    await this.project(project);
    const { real } = await this.inside(project, relative);
    const handle = await open(real, 'r').catch(() => { throw new Error('This file is no longer there.'); });
    try {
      const info = await handle.stat();
      if (!info.isFile()) throw new Error('This is not a file.');
      if (info.size > MOST) throw new Error('This file is larger than 200 MB. Copy it from your computer.');
      const now = `${info.size}-${info.mtimeMs}`;
      if (stamp !== undefined && stamp !== now) throw new Error('This file changed while it was sent. Try again.');
      const bytes = Buffer.alloc(Math.max(0, Math.min(PART, info.size - at)));
      let read = 0;
      while (read < bytes.length) {
        const { bytesRead } = await handle.read(bytes, read, bytes.length - read, at + read);
        if (!bytesRead) throw new Error('This file changed while it was sent. Try again.');
        read += bytesRead;
      }
      return { data: bytes.toString('base64'), next: at + read < info.size ? at + read : null, bytes: info.size, changedAt: info.mtimeMs, stamp: now };
    } finally {
      await handle.close();
    }
  }

  /** The file that an agent's message names: a full path in a known project, or one inside `root`. */
  async find(named: string, root: string | null): Promise<PhoneFile> {
    let wanted = named;
    try {
      wanted = decodeURIComponent(named);
    } catch {
      /* A plain % in the name. */
    }
    wanted = wanted.replace(/^file:\/\/+(?=[a-z]:)/i, '').replace(/^file:\/\//i, '').replace(/^\/(?=[a-z]:[\\/])/i, '').replace(/#L\d+.*$/i, '').replace(/(?<=[^\\/:]):\d+(:\d+)?$/, '');
    const projects = await this.projects();
    // The innermost project counts when one lies in another.
    const places = path.isAbsolute(wanted) ? projects.filter((p) => p.available).sort((a, b) => b.path.length - a.path.length) : projects.filter((p) => root !== null && same(p.path, root));
    for (const p of places) {
      const relative = slashed(path.relative(p.path, path.resolve(p.path, wanted)));
      if (!relative || relative.startsWith('../') || relative === '..' || path.isAbsolute(relative)) continue;
      const { base, relative: real } = await this.inside(p.path, relative);
      const file = await this.describe(p, base, real);
      if (file) return file;
    }
    throw new Error('This file is not in a project that Milo knows. Open it on your computer.');
  }

  private async project(wanted: string) {
    const known = (await this.projects()).find((p) => p.path === wanted);
    if (!known) throw new Error('Milo does not know this folder.');
    if (!known.available) throw new Error('This project’s folder is not there right now.');
    return known;
  }
  /** The real place of something in a project. What leads out of it, or is kept back, is refused. */
  private async inside(project: string, relative: string) {
    // On Windows "notes.txt:other" is a second, hidden content of a file.
    if (process.platform === 'win32' && relative.includes(':')) throw new Error('This stays on your computer.');
    const base = await realpath(project);
    const real = await realpath(path.join(base, relative)).catch(() => {
      throw new Error('This is no longer there.');
    });
    const within = slashed(path.relative(base, real));
    if (within === '..' || within.startsWith('../') || path.isAbsolute(within)) throw new Error('This lies outside the project.');
    if (within && kept(within)) throw new Error('This stays on your computer.');
    return { base, real, relative: within };
  }
  private async describe(project: Pick<Project, 'path' | 'name'>, base: string, relative: string): Promise<PhoneFile | null> {
    const info = await stat(path.join(base, relative)).catch(() => null);
    if (!info?.isFile()) return null;
    const name = path.posix.basename(relative);
    return { project: project.path, projectName: project.name, path: relative, name, kind: fileKind(name), bytes: info.size, changedAt: info.mtimeMs };
  }

  private look(project: Project) {
    const now = this.seen.get(project.path);
    if (now && Date.now() - now.at < KEEP_MS) return now.files;
    const files = this.walk(project);
    this.seen.set(project.path, { at: Date.now(), files });
    return files;
  }
  private async walk(project: Project): Promise<PhoneFile[]> {
    const base = await realpath(project.path);
    // A whole user folder or disk is not a project whose newest files mean anything.
    if (same(base, homedir()) || path.dirname(base) === base) return [];
    const until = Date.now() + TIME_MS;
    const names: string[] = [];
    let level = [''];
    let entries = 0;
    for (let deep = 0; deep <= DEEP && level.length; deep++) {
      const next: string[] = [];
      for (const folder of level) {
        if (entries > ENTRIES || Date.now() > until) break;
        const listing = await opendir(path.join(base, folder)).catch(() => null);
        if (!listing) continue;
        for await (const item of listing) {
          if (++entries > ENTRIES) break;
          const at = folder ? `${folder}/${item.name}` : item.name;
          if (kept(at) || item.isSymbolicLink()) continue;
          if (item.isDirectory()) next.push(at);
          else if (item.isFile() && !DULL.test(item.name)) names.push(at);
        }
      }
      level = next;
    }
    const files: PhoneFile[] = [];
    for (let i = 0; i < names.length && Date.now() < until; i += 64)
      for (const f of await Promise.all(names.slice(i, i + 64).map((at) => this.describe(project, base, at)))) if (f) files.push(f);
    return files.sort((a, b) => b.changedAt - a.changedAt).slice(0, NEWEST);
  }
}
const same = (a: string, b: string) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
