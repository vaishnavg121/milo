import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { TextDecoder } from 'node:util';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { FileDocument, FileEntry, GitInfo, WorkspaceState } from '../shared/workspace';
import { relativePath } from '../shared/validation';
import { selectedDirectory } from './policy';
import type { Repository } from './database';

const MAX_BYTES = 2 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp' };
const ignored = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.venv', '__pycache__']);
const execute = promisify(execFile);
const FILE_IN_USE = new Set(['EPERM', 'EACCES', 'EBUSY']);
const REPLACE_RETRY_MS = [20, 50, 100, 200, 400, 800];
const revision = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const same = (a: string, b: string) =>
  process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
export function fileError(error: unknown): Error {
  const code = (error as NodeJS.ErrnoException).code;
  return new Error(
    (
      {
        ENOENT: 'The file or folder is missing. Refresh the explorer.',
        EACCES: 'Access denied. Check file permissions.',
        EPERM: 'Access denied or file in use. Check permissions and retry.',
        EEXIST: 'That name already exists.',
        ENOTEMPTY: 'The directory is not empty.',
        EISDIR: 'Select a file, not a directory.',
        ENOTDIR: 'The directory is unavailable.',
        EBUSY: 'The file is busy. Close other programs and retry.',
      } as Record<string, string>
    )[code || ''] || (error instanceof Error ? error.message : 'Workspace operation failed.'),
  );
}
export class WorkspaceService {
  private state: WorkspaceState;
  private writing = new Set<string>();
  private documents = new Map<string, FileDocument>();
  /** Milo's own copies of a project, made for one step: they come and go, so nothing remembers them. */
  passing: (folder: string) => boolean = () => false;
  constructor(
    private repository: Pick<Repository, 'setting' | 'saveSetting'>,
    private replace: (from: string, to: string) => Promise<void> = fs.rename,
  ) {
    this.state = repository.setting<WorkspaceState>('workspace.v1', {
      recent: [],
      activeId: null,
      tabs: [],
      activeFile: null,
    });
  }
  snapshot(): WorkspaceState {
    return structuredClone(this.state);
  }
  private persist() {
    this.repository.saveSetting('workspace.v1', this.state);
  }
  select(directory: string) {
    const root = selectedDirectory(directory);
    const existing = this.state.recent.find((w) => same(w.path, root));
    const workspace = {
      id: existing?.id || randomUUID(),
      path: root,
      name: path.basename(root) || root,
      openedAt: new Date().toISOString(),
    };
    const switching = this.state.activeId !== workspace.id;
    if (switching) this.documents.clear();
    this.state = {
      recent: [workspace, ...this.state.recent.filter((w) => w.id !== workspace.id && !this.passing(w.path))].slice(0, 10),
      activeId: workspace.id,
      tabs: switching ? [] : this.state.tabs,
      activeFile: switching ? null : this.state.activeFile,
    };
    this.persist();
    return this.snapshot();
  }
  /** A folder goes away. Was it open in the tools, the one from before is open again. */
  forget(folder: string) {
    const gone = this.state.recent.find((w) => same(w.path, path.resolve(folder)));
    if (!gone) return false;
    const recent = this.state.recent.filter((w) => w !== gone);
    const open = this.state.activeId === gone.id;
    if (open) this.documents.clear();
    this.state = { ...this.state, recent, ...(open ? { activeId: recent.find((w) => existsSync(w.path))?.id ?? null, tabs: [], activeFile: null } : {}) };
    this.persist();
    return open;
  }
  /** Add a folder chosen for one conversation to the recent list, without opening it in the tools. */
  remember(directory: string) {
    const root = selectedDirectory(directory);
    const existing = this.state.recent.find((w) => same(w.path, root));
    if (existing) return existing;
    const workspace = { id: randomUUID(), path: root, name: path.basename(root) || root, openedAt: new Date().toISOString() };
    const active = this.state.recent.find((w) => w.id === this.state.activeId);
    const rest = this.state.recent.filter((w) => w.id !== this.state.activeId);
    // The open folder always stays in the list.
    this.state.recent = (active ? [active, workspace, ...rest] : [workspace, ...rest]).slice(0, 10);
    this.persist();
    return workspace;
  }
  reopen(id: string) {
    const recent = this.state.recent.find((w) => w.id === id);
    if (!recent) throw new Error('Choose a recent workspace or open a folder.');
    return this.select(recent.path);
  }
  tabs(id: string, tabs: string[], activeFile: string | null) {
    this.root(id);
    tabs.forEach((p) => relativePath.parse(p));
    this.state.tabs = [...new Set(tabs)].slice(0, 20);
    this.state.activeFile = activeFile && tabs.includes(activeFile) ? activeFile : tabs[0] || null;
    this.persist();
    return true;
  }
  root(id: string) {
    const workspace = this.state.recent.find((w) => w.id === id && id === this.state.activeId);
    if (!workspace) throw new Error('Open an explicitly selected workspace first.');
    const root = selectedDirectory(workspace.path);
    if (!same(root, workspace.path))
      throw new Error('Workspace location changed. Select the folder again.');
    return root;
  }
  /** `allowMissing`: the last part may be new; with 'folders' the folders on the way to it may be too. */
  async resolve(id: string, relative: string, allowMissing: boolean | 'folders' = false): Promise<string> {
    relativePath.parse(relative);
    const root = this.root(id);
    let candidate = root;
    const parts = relative ? relative.split('/') : [];
    for (let i = 0; i < parts.length; i++) {
      candidate = path.join(candidate, parts[i]);
      try {
        const stat = await fs.lstat(candidate);
        if (stat.isSymbolicLink())
          throw new Error(
            'Links and junctions are not followed. Open their target explicitly as a workspace.',
          );
        const real = await fs.realpath(candidate);
        const within = path.relative(root, real);
        if (within === '..' || within.startsWith('..' + path.sep) || path.isAbsolute(within))
          throw new Error('Path escapes the selected workspace.');
      } catch (error) {
        if (
          allowMissing &&
          (allowMissing === 'folders' || i === parts.length - 1) &&
          (error as NodeJS.ErrnoException).code === 'ENOENT'
        )
          return path.join(candidate, ...parts.slice(i + 1));
        throw fileError(error);
      }
    }
    return candidate;
  }
  private mutable(relative: string) {
    if (!relative || relative.split('/').some((part) => part.toLowerCase() === '.git'))
      throw new Error('The workspace root and Git metadata cannot be modified here.');
  }
  async list(id: string, relative: string, showIgnored: boolean) {
    const candidate = await this.resolve(id, relative);
    const directory = await fs.opendir(candidate);
    const entries: FileEntry[] = [];
    let truncated = false;
    for await (const item of directory) {
      if (!showIgnored && ignored.has(item.name)) continue;
      if (entries.length >= 1000) {
        truncated = true;
        break;
      }
      entries.push({
        name: item.name,
        path: relative ? `${relative}/${item.name}` : item.name,
        kind: item.isSymbolicLink() ? 'link' : item.isDirectory() ? 'directory' : 'file',
      });
    }
    entries.sort(
      (a, b) =>
        Number(b.kind === 'directory') - Number(a.kind === 'directory') ||
        a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
    return { entries, truncated };
  }
  /**
   * An image an agent produced or referenced, only from inside the open folder (junction-aware via
   * resolve), only raster formats, at most 12 MiB. Paths outside the workspace are refused, never read.
   */
  async image(id: string, requested: string): Promise<{ path: string; mime: string; dataUrl: string; bytes: number }> {
    const root = this.root(id);
    const absolute = path.isAbsolute(requested) ? path.normalize(requested) : path.resolve(root, requested);
    const relative = path.relative(root, absolute);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('This image is outside the open folder, so Milo does not open it.');
    const mime = IMAGE_TYPES[path.extname(absolute).toLowerCase()];
    if (!mime) throw new Error('Milo shows PNG, JPEG, GIF, WebP and BMP images only.');
    const candidate = await this.resolve(id, relative.split(path.sep).join('/'));
    const stat = await fs.stat(candidate);
    if (!stat.isFile()) throw new Error('Not a file.');
    if (stat.size > 12 * 1024 * 1024) throw new Error(`This image is ${(stat.size / 1048576).toFixed(1)} MiB; Milo shows images up to 12 MiB.`);
    const data = await fs.readFile(candidate);
    return { path: relative.split(path.sep).join('/'), mime, dataUrl: `data:${mime};base64,${data.toString('base64')}`, bytes: data.length };
  }
  async read(id: string, relative: string): Promise<FileDocument> {
    const candidate = await this.resolve(id, relative);
    const handle = await fs.open(candidate, 'r');
    try {
      const stat = await handle.stat();
      if (!stat.isFile()) throw new Error('Only regular text files can be opened.');
      if (stat.size > MAX_BYTES) throw new Error('This file exceeds the 2 MiB editor limit.');
      const bytes = Buffer.alloc(Math.min(MAX_BYTES + 1, stat.size + 1));
      let bytesRead = 0;
      while (bytesRead < bytes.length) {
        const next = await handle.read(bytes, bytesRead, bytes.length - bytesRead, bytesRead);
        if (!next.bytesRead) break;
        bytesRead += next.bytesRead;
      }
      if (
        bytesRead > MAX_BYTES ||
        bytesRead !== stat.size ||
        (await handle.stat()).size !== stat.size
      )
        throw new Error('File changed while opening. Retry.');
      const data = bytes.subarray(0, bytesRead);
      let encoding: FileDocument['encoding'] = 'utf8',
        content: string;
      try {
        if (data[0] === 0xff && data[1] === 0xfe) {
          encoding = 'utf16le';
          content = new TextDecoder('utf-16le', { fatal: true }).decode(data);
        } else if (data[0] === 0xfe && data[1] === 0xff) {
          encoding = 'utf16be';
          content = new TextDecoder('utf-16be', { fatal: true }).decode(data);
        } else {
          if (data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) encoding = 'utf8bom';
          content = new TextDecoder('utf-8', { fatal: true }).decode(data);
        }
        if (/[\x00-\x08\x0e-\x1f]/.test(content)) throw new Error('binary');
      } catch {
        throw new Error('Binary or unsupported encoding. Supported: UTF-8 and BOM-marked UTF-16.');
      }
      const document: FileDocument = {
        path: relative,
        content,
        revision: revision(data),
        encoding,
        eol: content.includes('\r\n') ? 'CRLF' : 'LF',
        readOnly: (stat.mode & 0o222) === 0,
      };
      this.documents.set(`${id}/${relative}`, document);
      if (this.documents.size > 40) this.documents.delete(this.documents.keys().next().value!);
      return document;
    } finally {
      await handle.close();
    }
  }
  async inspect(id: string, paths: string[]) {
    return Promise.all(
      paths.map(async (p) => {
        try {
          return { path: p, revision: (await this.read(id, p)).revision };
        } catch (e) {
          return { path: p, revision: null, error: fileError(e).message };
        }
      }),
    );
  }
  private encode(content: string, document: FileDocument) {
    // Monaco preserves the model's configured line endings; do not normalize mixed endings on read.
    const bytes = Buffer.from(content, document.encoding.startsWith('utf16') ? 'utf16le' : 'utf8');
    if (document.encoding === 'utf16be') bytes.swap16();
    const bom =
      document.encoding === 'utf8bom'
        ? Buffer.from([0xef, 0xbb, 0xbf])
        : document.encoding === 'utf16le'
          ? Buffer.from([0xff, 0xfe])
          : document.encoding === 'utf16be'
            ? Buffer.from([0xfe, 0xff])
            : Buffer.alloc(0);
    const result = Buffer.concat([bom, bytes]);
    if (result.length > MAX_BYTES) throw new Error('The saved file would exceed 2 MiB.');
    return result;
  }
  async write(id: string, relative: string, content: string, expected: string) {
    this.mutable(relative);
    const key = `${id}/${relative.toLowerCase()}`;
    if (this.writing.has(key)) throw new Error('A save is in progress. Retry after it completes.');
    this.writing.add(key);
    let temporary: string | undefined;
    try {
      let original: FileDocument;
      try {
        original = await this.read(id, relative);
      } catch (error) {
        if (fileError(error).message.includes('missing'))
          return { status: 'conflict' as const, document: null };
        throw error;
      }
      if (original.revision !== expected)
        return { status: 'conflict' as const, document: original };
      if (original.readOnly)
        throw new Error('This file is read-only. Change its permissions before saving.');
      const candidate = await this.resolve(id, relative);
      const mode = (await fs.stat(candidate)).mode;
      temporary = path.join(path.dirname(candidate), `.milo-save-${randomUUID()}.tmp`);
      const handle = await fs.open(temporary, 'wx', mode);
      try {
        await handle.writeFile(this.encode(content, original));
        await handle.sync();
      } finally {
        await handle.close();
      }
      await this.resolve(id, relative);
      // Windows refuses to replace a file while another program (antivirus, an indexer, a build) has
      // it open, usually for a moment. Try again briefly, checking for outside changes each time.
      for (let attempt = 0; ; attempt++) {
        const latest = await this.read(id, relative);
        if (latest.revision !== expected) return { status: 'conflict' as const, document: latest };
        try {
          await this.replace(temporary, candidate);
          break;
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code || '';
          if (!FILE_IN_USE.has(code) || attempt >= REPLACE_RETRY_MS.length) throw error;
          await new Promise((resolve) => setTimeout(resolve, REPLACE_RETRY_MS[attempt]));
        }
      }
      temporary = undefined;
      return { status: 'saved' as const, document: await this.read(id, relative) };
    } finally {
      if (temporary) await fs.unlink(temporary).catch(() => {});
      this.writing.delete(key);
    }
  }
  async saveAs(id: string, source: string, relative: string, content: string) {
    this.mutable(relative);
    const original = this.documents.get(`${id}/${source}`) || (await this.read(id, source));
    const candidate = await this.resolve(id, relative, true);
    const handle = await fs.open(candidate, 'wx');
    try {
      await handle.writeFile(this.encode(content, original));
      await handle.sync();
    } finally {
      await handle.close();
    }
    return this.read(id, relative);
  }
  async create(id: string, parent: string, name: string, kind: 'file' | 'directory') {
    const relative = parent ? `${parent}/${name}` : name;
    this.mutable(relative);
    const candidate = await this.resolve(id, relative, true);
    if (kind === 'directory') await fs.mkdir(candidate);
    else {
      const handle = await fs.open(candidate, 'wx');
      await handle.close();
    }
    return relative;
  }
  async rename(id: string, relative: string, name: string) {
    this.mutable(relative);
    const target = relative.includes('/')
      ? relative.slice(0, relative.lastIndexOf('/') + 1) + name
      : name;
    this.mutable(target);
    const source = await this.resolve(id, relative),
      destination = await this.resolve(id, target, true);
    if (same(source, destination))
      throw new Error('Choose a different name; case-only renames are not supported.');
    try {
      await fs.lstat(destination);
      throw new Error('That name already exists.');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    await fs.rename(source, destination);
    return target;
  }
  async delete(id: string, relative: string, trash: (candidate: string) => Promise<void>) {
    this.mutable(relative);
    const candidate = await this.resolve(id, relative);
    await trash(candidate);
    return true;
  }
  async gitDiff(id: string, relative: string) {
    const root = this.root(id);
    await this.resolve(id, relative, true);
    if (relative.split('/').some((p) => p === '.git' || /^\.env(?:\.|$)/i.test(p)))
      throw Error('Protected file diff is unavailable.');
    const info = await this.git(id);
    if (!info.repository) throw Error('Open a Git repository first.');
    const changed = info.files.find((f) => f.path === relative);
    if (!changed) return 'No changes reported for this file.';
    if (changed.status === '??') {
      const file = await this.read(id, relative);
      return `Untracked file: ${relative}\n\n${file.content}`;
    }
    const args = [
      '--no-optional-locks',
      '-c',
      'core.fsmonitor=false',
      '-C',
      root,
      'diff',
      '--no-ext-diff',
      '--no-textconv',
      '--no-color',
      'HEAD',
      '--',
      relative,
    ];
    try {
      return (
        (
          await execute('git', args, {
            windowsHide: true,
            timeout: 5000,
            maxBuffer: 2 * 1024 * 1024,
            env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
          })
        ).stdout || 'No textual diff (binary, staged-only or empty file).'
      );
    } catch {
      throw Error('Diff unavailable or exceeds 2 MiB. Use the terminal for this repository.');
    }
  }
  async git(id: string): Promise<GitInfo> {
    const root = this.root(id);
    const run = (args: string[]) =>
      execute('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', root, ...args], {
        windowsHide: true,
        timeout: 5000,
        maxBuffer: 4 * 1024 * 1024,
        env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
      });
    try {
      const location = (await run(['rev-parse', '--show-toplevel'])).stdout.trim();
      let branch: string;
      try {
        branch = (await run(['symbolic-ref', '--quiet', '--short', 'HEAD'])).stdout.trim();
      } catch {
        branch = `Detached ${(await run(['rev-parse', '--short', 'HEAD'])).stdout.trim()}`;
      }
      const output = (
        await run(['status', '--porcelain=v1', '-z', '--untracked-files=normal'])
      ).stdout.split('\0');
      const files: GitInfo['files'] = [];
      for (let i = 0; i < output.length && files.length < 1000; i++) {
        const row = output[i];
        if (!row) continue;
        files.push({ status: row.slice(0, 2), path: row.slice(3) });
        if (/[RC]/.test(row.slice(0, 2))) i++;
      }
      return { available: true, repository: true, root: location, branch, files };
    } catch (error) {
      const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
      return {
        available: !missing,
        repository: false,
        root,
        branch: '',
        files: [],
        error: missing
          ? 'Git is unavailable. Install Git for Windows and restart Milo.'
          : 'Not a Git repository, or Git inspection failed. Try git status in the terminal.',
      };
    }
  }
}
