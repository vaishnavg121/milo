import { rm, readdir } from 'node:fs/promises';
import path from 'node:path';
import type { Repository, RuntimeSessionRow } from './database';

/** What the agents' own programs keep of a conversation, so that it can go too. */
export type NativeSession = Pick<RuntimeSessionRow, 'runtime' | 'route' | 'nativeId'>;
type Deps = {
  /** Deletes a conversation with everything that Milo has of it. */
  remove: (chatId: string) => Promise<unknown>;
  /** OpenCode deletes its session itself. False: it does not run now. */
  openCode: (remoteId: string) => Promise<boolean>;
  /** The folder of the account that an agent's program worked with. */
  home: (session: NativeSession) => string;
};
const LATER = 'incognito.later';
const ID = /^[0-9a-f-]{36}$/i;

/** The files of one session, found only by its exact id: another conversation's files are never touched. */
export async function deleteSessionFiles(home: string, { runtime, nativeId }: NativeSession) {
  if (!ID.test(nativeId || '')) return;
  const id = nativeId!;
  const gone = (...parts: string[]) => rm(path.join(home, ...parts), { recursive: true, force: true, maxRetries: 3 });
  if (runtime === 'cursor') return gone('acp-sessions', id);
  // Codex keeps nothing of such a conversation: Milo starts it without a file.
  if (runtime !== 'claude-code') return;
  for (const folder of await readdir(path.join(home, 'projects')).catch(() => [])) {
    await gone('projects', folder, `${id}.jsonl`);
    await gone('projects', folder, id);
  }
  for (const folder of ['file-history', 'session-env', 'tasks']) await gone(folder, id);
}

/**
 * One conversation that leaves nothing behind in Milo: it is in no list, no search, no memory and no diary, and closing
 * it deletes it. The laptop and the phone share it. After a crash the next start deletes what is left.
 */
export class Incognito {
  constructor(private repo: Repository, private deps: Deps) {}

  private tidying: Promise<void> = Promise.resolve();
  async open() {
    await this.tidying;
    const id = this.repo.incognitoId();
    return id ? this.repo.chat(id).chat : this.repo.beginIncognito();
  }

  async close(id: string) {
    if (this.repo.incognitoId() !== id) return true;
    const family = [id, ...this.repo.incognitoChildren(id)];
    const native = this.repo.setting<NativeSession[]>('incognito.sessions', []);
    const remote = family.flatMap((c) => this.repo.openCodeSessions(c));
    // Kept until it is done, so that a crash in between leaves nothing.
    this.repo.saveSetting(LATER, { native: [...this.later().native, ...native], remote: [...this.later().remote, ...remote] });
    await this.deps.remove(id);
    this.repo.forgetIncognito(family);
    await this.finish();
    return true;
  }

  private later = () => this.repo.setting<{ native: NativeSession[]; remote: string[] }>(LATER, { native: [], remote: [] });
  /** What could not be deleted yet, for example because OpenCode was not running. */
  async finish() {
    const { native, remote } = this.later();
    if (!native.length && !remote.length) return;
    const left: { native: NativeSession[]; remote: string[] } = { native: [], remote: [] };
    for (const s of native) await deleteSessionFiles(this.deps.home(s), s).catch(() => left.native.push(s));
    for (const id of remote) if (!(await this.deps.openCode(id).catch(() => false))) left.remote.push(id);
    this.repo.saveSetting(LATER, left);
  }

  /** At the start: one that Milo had no time to delete. */
  tidy() {
    const id = this.repo.incognitoId();
    return (this.tidying = (id ? this.close(id).then(() => {}) : this.finish()).catch((e: Error) => console.warn('Milo:', e.message)));
  }
}
