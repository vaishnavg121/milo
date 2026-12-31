import { existsSync, mkdirSync, readdirSync, rmdirSync, statSync } from 'node:fs';
import { rm, rmdir } from 'node:fs/promises';
import path from 'node:path';
import type { Repository } from './database';
import { selectedDirectory } from './policy';
import { projectFolderName, type ConversationProject, type ProjectChoice, type ProjectTarget } from '../shared/conversationProject';
import { HandoffService } from './handoffService';
import { DEFAULT_SIDE_CONFIG, type SideChatConfig } from '../shared/sideChat';

type Deps = {
  /** Milo-owned data folder: isolated session folders for conversations without a project live here. */
  dataRoot: string;
  /** Recent folders the user opened explicitly (the shared tools' list). */
  recent: () => { id: string; path: string; name: string }[];
  /** The folder open in the shared tools (files, editor, terminals, OpenCode), if any. */
  toolsPath: () => string | null;
  /** Why this conversation's agent cannot change project now (a turn is running), or null. */
  busy: (chatId: string) => string | null;
  /** Forget native sessions bound to the previous folder (they cannot move). */
  detach: (chatId: string) => void;
  /** Where Milo makes a folder for a conversation that needs one while none was chosen. */
  ownPlace?: () => string;
  /** This conversation got its folder by itself, not in the project picker. */
  placed?: (chatId: string) => void;
  /** Delete the conversation records written for agents (they may hold the previous project's work). */
  dropRecords?: (chatId: string) => void;
};

/** The project itself, for a conversation whose agent works in a copy of it. */
export const PROJECT_HOME = (chatId: string) => `project.home/${chatId}`;
const CHAT_FOLDERS = 'project.chatFolders';
const KEY = (chatId: string) => `chat.project/${chatId}`;
type Stored = { kind: 'none' } | { kind: 'folder'; path: string };

/**
 * Each conversation's own project. Explicit choices are stored per conversation; conversations from
 * before v0.10.6 keep the folder their agent already ran in (inferred, shown as such); everything
 * else starts with No Project. Nothing here reads the most recently opened folder.
 */
export class ConversationProjects {
  constructor(private repo: Repository, private deps: Deps) {}

  private parentOf(chatId: string) {
    return this.repo.setting<string | null>(`sidechat.parent/${chatId}`, null);
  }

  private describe(folder: string, source: 'explicit' | 'inferred'): ConversationProject {
    const project = this.repo.snapshot().projects.find((p) => p.directory && same(p.directory, folder)) || null;
    let available = true;
    let error = '';
    let canonical = folder;
    try {
      canonical = selectedDirectory(folder);
    } catch (e) {
      available = false;
      error = existsSync(folder) ? (e as Error).message : 'This project’s folder is missing. Choose it again or select another project.';
    }
    return { kind: 'folder', path: canonical, name: project?.name || path.basename(canonical) || canonical, projectId: project?.id || null, available, error, source };
  }

  /** The conversation's project (side conversations use their main conversation's). */
  get(chatId: string): ConversationProject {
    const parent = this.parentOf(chatId);
    if (parent) return this.get(parent);
    const stored = this.repo.setting<Stored | null>(KEY(chatId), null);
    if (stored?.kind === 'none') return { kind: 'none', source: 'explicit' };
    if (stored?.kind === 'folder') {
      const project = this.describe(stored.path, 'explicit');
      // An agent of Milo mode or side by side works in a copy with a number for a name: the user knows the project.
      const home = this.repo.setting<string | null>(PROJECT_HOME(chatId), null);
      return home && project.kind === 'folder' && !same(home, stored.path) ? { ...project, name: this.repo.snapshot().projects.find((p) => p.directory && same(p.directory, home))?.name || path.basename(home) } : project;
    }
    // Before v0.10.6: the folder an agent of this conversation already ran in.
    const ran = this.repo.runtimeSessions(chatId).filter((r) => r.workspaceId && r.directory).at(-1)?.directory;
    const opencode = (this.repo.db.prepare('SELECT directory FROM agent_sessions WHERE chatId=?').get(chatId) as { directory?: string } | undefined)?.directory;
    const folder = ran || opencode;
    if (folder) return this.describe(folder, 'inferred');
    return { kind: 'none', source: 'default' };
  }

  choices(): ProjectChoice {
    const snapshot = this.repo.snapshot();
    const recent = this.deps.recent();
    const ok = (p: string) => {
      try {
        return statSync(p).isDirectory();
      } catch {
        return false;
      }
    };
    const projects = snapshot.projects
      .filter((p) => p.directory)
      .map((p) => ({ id: p.id, name: p.name, path: p.directory!, available: ok(p.directory!), recent: recent.some((r) => same(r.path, p.directory!)), pinned: Boolean(p.pinned) }));
    const folders = recent.filter((r) => !projects.some((p) => same(p.path, r.path))).map((r) => ({ path: r.path, name: r.name, available: ok(r.path) }));
    return { projects, folders, unlinked: snapshot.projects.filter((p) => !p.directory).map((p) => ({ id: p.id, name: p.name })) };
  }

  /** Refuses a change of project where one is not possible now. */
  private changeable(chatId: string) {
    if (this.parentOf(chatId)) throw new Error('A side conversation uses its main conversation’s project.');
    const busy = this.deps.busy(chatId);
    if (busy) throw new Error(`${busy} Let it finish or stop it before changing this conversation’s project, or start a new conversation.`);
  }

  /**
   * A new project with a new folder of its own inside `location`, used by this conversation. A folder
   * that already holds something is never taken over: the user opens it instead.
   */
  create(chatId: string, name: string, location: string): ConversationProject {
    this.changeable(chatId);
    const folder = projectFolderName(name);
    if (!folder) throw new Error('Use letters or numbers in the project’s name.');
    mkdirSync(location, { recursive: true });
    const directory = path.join(selectedDirectory(location), folder);
    const existed = existsSync(directory);
    if (existed && (!statSync(directory).isDirectory() || readdirSync(directory).length))
      throw new Error(`“${folder}” already exists in this place and is not empty. Choose another name, or use Open folder… to work in it.`);
    if (!existed) mkdirSync(directory);
    try {
      const root = selectedDirectory(directory);
      const known = this.repo.snapshot().projects.find((p) => p.directory && same(p.directory, root));
      return this.set(chatId, { kind: 'project', projectId: (known || this.repo.createProject(name, '', root)).id });
    } catch (error) {
      // Only the empty folder made a moment ago; rmdir refuses anything else.
      if (!existed && !this.repo.snapshot().projects.some((p) => p.directory && same(p.directory, directory)))
        try {
          rmdirSync(directory);
        } catch {
          /* it stays, empty */
        }
      throw error;
    }
  }

  /**
   * The folder for work that cannot do without one. The conversation's project; otherwise, in Work mode, the folder
   * open in the tools (the project button names it) unless the user chose No Project; otherwise one that Milo makes.
   */
  place(chatId: string, mode: 'chat' | 'work', name = ''): ConversationProject {
    const now = this.get(chatId);
    if (now.kind === 'folder') return now;
    const owner = this.parentOf(chatId) || chatId;
    const open = mode === 'work' && now.source === 'default' ? this.deps.toolsPath() : null;
    const project = open && existsSync(open) ? this.set(owner, { kind: 'path', path: open }) : this.own(owner, name);
    if (mode === 'chat' && project.kind === 'folder') this.repo.saveSetting(CHAT_FOLDERS, [...this.chatFolders(), project.path.toLowerCase()].slice(-500));
    this.deps.placed?.(owner);
    return project;
  }

  private chatFolders = () => this.repo.setting<string[]>(CHAT_FOLDERS, []);
  /** A folder that Milo made for one Chat, because its agent needs one. It is no project for any other conversation. */
  forChatOnly(folder: string) {
    return this.chatFolders().includes(folder.toLowerCase());
  }
  /** The chat turned into work: its folder is a project like any other. */
  asProject(chatId: string) {
    const now = this.get(chatId);
    if (now.kind === 'folder' && this.forChatOnly(now.path)) this.repo.saveSetting(CHAT_FOLDERS, this.chatFolders().filter((f) => f !== now.path.toLowerCase()));
  }

  /** The same for Codex, Claude Code and Cursor, which can also work in their private folder. Null: they stay there. */
  placeForWork(chatId: string, name: string): ConversationProject | null {
    // What an agent made there before must stay in its reach.
    if (!this.deps.ownPlace || readdirSync(this.root(chatId).root).length) return null;
    return this.place(chatId, 'work', name);
  }

  /**
   * A folder of its own, named after the conversation, for an agent that cannot work without one while the user chose
   * none. Called only when the work really starts, so looking around leaves no empty folders behind.
   */
  private own(chatId: string, name: string): ConversationProject {
    if (!this.deps.ownPlace) throw new Error('Choose a project folder first.');
    this.changeable(chatId);
    const place = this.deps.ownPlace();
    mkdirSync(place, { recursive: true });
    // A folder's name would tell what an incognito conversation is about.
    const title = (this.repo.isIncognito(chatId) ? '' : name || this.repo.chat(chatId).chat.title || '').replace(/(^|\s)@[\w-]+/g, ' ').trim();
    const base = (/^(new|untitled) (chat|conversation)$/i.test(title) ? '' : projectFolderName(title.split('\n')[0].slice(0, 48))) || `Chat ${new Date().toLocaleDateString('en-CA')}`;
    const root = selectedDirectory(place);
    let folder = path.join(root, base);
    // Another conversation may have the same name: nobody's folder is taken over, not even an empty one.
    for (let n = 2; existsSync(folder); n++) folder = path.join(root, `${base} ${n}`);
    mkdirSync(folder);
    try {
      return this.set(chatId, { kind: 'path', path: folder });
    } catch (error) {
      rmdirSync(folder);
      throw error;
    }
  }

  /** A conversation started from a project works in that project's folder. */
  adopt(chatId: string, projectId: string | null) {
    if (!projectId) return;
    const now = this.get(chatId);
    if (now.kind !== 'none' || now.source !== 'default' || !this.repo.project(projectId).directory) return;
    try {
      this.set(chatId, { kind: 'project', projectId });
    } catch {
      /* the folder is missing: the project picker says so */
    }
  }

  /** Change the conversation's project. Refused while its agent works; native sessions do not move. */
  set(chatId: string, target: ProjectTarget): ConversationProject {
    this.changeable(chatId);
    const before = this.get(chatId);
    let next: Stored;
    let projectId: string | null = null;
    if (target.kind === 'none') next = { kind: 'none' };
    else if (target.kind === 'project') {
      const project = this.repo.project(target.projectId);
      if (!project.directory) throw new Error(`${project.name} has no folder yet. Choose its folder first.`);
      next = { kind: 'folder', path: selectedDirectory(project.directory) };
      projectId = project.id;
    } else {
      next = { kind: 'folder', path: selectedDirectory(target.path) };
      projectId = this.repo.snapshot().projects.find((p) => p.directory && same(p.directory, (next as { path: string }).path))?.id || null;
    }
    const changed = before.kind !== next.kind || (before.kind === 'folder' && next.kind === 'folder' && !same(before.path, next.path));
    const sideChats = changed ? this.repo.setting<string[]>(`sidechat.children/${chatId}`, []) : [];
    if (sideChats.some((id) => this.deps.busy(id)))
      throw new Error('A Side Chat is still using this project. Let it finish or stop it before changing projects.');
    this.repo.saveSetting(KEY(chatId), next);
    // The Milo project link follows the folder (metadata; the folder stays the source of truth).
    try {
      if (projectId || next.kind === 'none') this.repo.updateChat({ id: chatId, projectId });
    } catch {
      /* a draft conversation is linked when it is saved */
    }
    if (changed) {
      // What was said without any project belongs to none: it goes along into the first one.
      const first = before.kind === 'none';
      HandoffService.invalidateProjectContext(this.repo, chatId, first);
      if (!first) {
        this.repo.saveSetting(`chat.readableFiles/${chatId}`, []);
        this.deps.dropRecords?.(chatId);
      }
      for (const id of sideChats) {
        HandoffService.invalidateProjectContext(this.repo, id);
        const key = `sidechat.config/${id}`;
        const config = this.repo.setting<SideChatConfig>(key, DEFAULT_SIDE_CONFIG);
        this.repo.saveSetting(key, { ...config, frozen: null, syncedMessageId: null, syncedAt: null, pendingSyncTo: null });
        this.repo.saveSetting(`chat.readableFiles/${id}`, []);
        this.deps.dropRecords?.(id);
        this.deps.detach(id);
      }
      // An agent session is bound to the folder it started in: the next turn starts a new one here.
      if (this.repo.runtimeSessions(chatId).length) this.deps.detach(chatId);
      const now = this.get(chatId);
      try {
        this.repo.addHandoffEvent(chatId, now.kind === 'none' ? 'Project: none. The agent works without a project folder from the next message.' : `Project: ${now.name}. The agent works in ${now.path} from the next message, in a new session there; earlier messages stay here.`, { id: `project-${Date.now()}`, status: 'project-changed', from: before.kind === 'folder' ? before.path : null, to: now.kind === 'folder' ? now.path : null });
      } catch {
        /* drafts have no history yet */
      }
    }
    return this.get(chatId);
  }

  /**
   * Where this conversation's agent runs. A project: its folder (it must exist). No project: an
   * empty, Milo-owned folder for this conversation only (never your home folder or another project).
   */
  root(chatId: string): { root: string; project: ConversationProject; isolated: boolean } {
    const project = this.get(chatId);
    if (project.kind === 'folder') {
      if (!project.available) throw new Error(project.error);
      return { root: project.path, project, isolated: false };
    }
    const owner = this.parentOf(chatId) || chatId;
    const root = path.join(this.deps.dataRoot, 'sessions', owner.replace(/[^a-f0-9-]/gi, ''));
    mkdirSync(root, { recursive: true });
    return { root, project, isolated: true };
  }

  /** What a closed incognito conversation leaves: its private working folder, and one of its own if nothing is in it. */
  async erase(chatId: string) {
    const project = this.get(chatId);
    await rm(path.join(this.deps.dataRoot, 'sessions', chatId.replace(/[^a-f0-9-]/gi, '')), { recursive: true, force: true, maxRetries: 3 });
    const place = this.deps.ownPlace?.();
    if (project.kind === 'folder' && place && same(path.dirname(project.path), place)) await rmdir(project.path).catch(() => {});
  }
  toolsPath() {
    return this.deps.toolsPath();
  }
}

export function same(a: string, b: string) {
  return path.resolve(a).toLowerCase().replace(/[\\/]+$/, '') === path.resolve(b).toLowerCase().replace(/[\\/]+$/, '');
}
