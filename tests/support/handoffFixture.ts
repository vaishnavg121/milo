import path from 'node:path';
import { ContextArchive } from '../../src/main/contextArchive';
import { HandoffService } from '../../src/main/handoffService';
import { ProjectIntelService } from '../../src/main/projectIntelService';
import { SideChatService } from '../../src/main/sideChatService';
import type { CodingRuntime } from '../../src/shared/antigravity';
import { Notebook } from '../../src/main/notebook';
import { ProjectMemory } from '../../src/main/projectMemory';
import { cliServiceFixture } from './cliServiceFixture';

/** Real CLI, handoff, side chat and record services on one database, STUB runtimes. */
export async function handoffFixture(tokens: number | null = 200_000, documents = true, notes: string[] = [], withNotebook = false) {
  let handoffs!: HandoffService;
  let memory: ProjectMemory | null = null;
  const f = await cliServiceFixture({
    recover: (chatId, workspaceId, runtime, exclude) => handoffs.recover(chatId, workspaceId, runtime, exclude),
    remind: (chatId, workspaceId, runtime, queued, asked) => (memory ? memory.remind(chatId, workspaceId, runtime, handoffs.remind(chatId, workspaceId, runtime, queued), asked) : handoffs.remind(chatId, workspaceId, runtime, queued)),
  });
  const archive = new ContextArchive(path.join(f.root, 'records'));
  // Every conversation of this fixture is in one project, except those the test keeps out of it.
  const homeless = new Set<string>();
  const notebook = new Notebook(f.repo, { redact: (s) => s, place: (id) => (homeless.has(id) ? '' : ProjectIntelService.key(f.root)), own: () => true });
  if (withNotebook)
    memory = new ProjectMemory(f.repo, {
      root: (id) => (homeless.has(id) ? null : f.root), name: () => 'shop', redact: (s) => s, note: () => {}, notes: () => [], notebook,
      file: async (chatId, text, name = 'memory') => {
        const file = archive.file(chatId, name);
        await archive.write(file, text);
        return file;
      },
    });
  handoffs = new HandoffService(f.repo, { root: () => f.root, git: async () => ({ available: true, repository: false, root: f.root, branch: '', files: [] }) } as never, {
    runtimeOf: (chatId) => f.repo.chat(chatId).runtime as CodingRuntime,
    busy: (chatId) => f.service.busy(chatId),
    unsaved: () => 0,
    destination: async () => ({ blocked: null, contextWindow: tokens, windowSource: 'reported', mode: null }),
    openCodeSession: () => null,
    archive,
    notebook,
    projectNotes: () => notes,
    ...(documents
      ? {
          documents: async (messages, budget) => {
            const refs = messages.flatMap((m) => (m.contextRefs as { name: string }[]) || []);
            return { refs, files: refs.length ? ['C:\\copies\\slides.pdf'] : [], block: refs.map((r) => `### ${r.name}\n${'notes '.repeat(200)}`).join('\n').slice(0, budget) };
          },
        }
      : {}),
  });
  const sides = new SideChatService(f.repo, {
    handoffs,
    runtimeOf: (chatId) => f.repo.chat(chatId).runtime as CodingRuntime,
    busy: (chatId) => f.service.busy(chatId),
    window: () => ({ tokens: 200_000, source: 'reported' }),
    live: (chatId) => f.service.live(chatId),
    writeRecord: (file, text) => archive.write(file, text),
  });
  const chat = (messages: [string, string, unknown[]?][], runtime: 'codex' | 'claude-code' = 'codex') => {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, runtime);
    for (const [role, text, toolEvents] of messages) f.repo.addRuntimeMessage(id, role as 'user', text, { runtime, ...(toolEvents ? { toolEvents } : {}) } as never);
    return id;
  };
  return { f, handoffs, sides, archive, chat, notebook, homeless, memory: () => memory! };
}
