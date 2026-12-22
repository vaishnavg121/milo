import { createHash, randomUUID } from 'node:crypto';
import { readFile, lstat } from 'node:fs/promises';
import path from 'node:path';
import type { Repository } from './database';
import type { WorkspaceService } from './workspace';
import type { AntigravityService } from './antigravityService';
import type { ConnectionProfiles } from './connectionProfiles';
import { acpResourceAllowed } from './antigravityAdapter';
import type { RecoveryCheckpoint } from '../shared/recovery';
import type { CodingRuntime } from '../shared/antigravity';
const digest = (text: string | Buffer) => createHash('sha256').update(text).digest('hex');
export class RecoveryService {
  private pending = new Map<string, RecoveryCheckpoint>();
  constructor(
    private repo: Repository,
    private workspace: WorkspaceService,
    private native: AntigravityService,
    private profiles: ConnectionProfiles,
    private redact: (s: string) => string,
    private dirty: () => number,
  ) {}
  private async capture(workspaceId: string, chatId: string) {
    const root = this.workspace.root(workspaceId),
      detail = this.repo.chat(chatId),
      git = await this.workspace.git(workspaceId);
    const files: RecoveryCheckpoint['files'] = [];
    const warnings = [
      'Native session continuation is not implied. Review the new draft before sending.',
      'Tests are not rerun automatically. Only results already present in the conversation can be included.',
      'Previous approvals are not transferred. No file edit or command will be replayed automatically.',
    ];
    if (this.dirty())
      warnings.push(
        'Unsaved editor buffers exist. They remain in the current workspace and are not included or saved by this handoff.',
      );
    if (
      !git.repository ||
      path.resolve(git.root).toLowerCase() !== path.resolve(root).toLowerCase()
    )
      warnings.push(
        'Git state could not be scoped exactly to the opened folder; changed-file verification is incomplete.',
      );
    else
      for (const file of git.files.slice(0, 100)) {
        if (!(await acpResourceAllowed(root, file.path))) continue;
        let sha256: string | null = null;
        try {
          const full = path.resolve(root, file.path);
          const stat = await lstat(full);
          if (stat.isFile() && !stat.isSymbolicLink() && stat.size <= 2 * 1024 * 1024)
            sha256 = digest(await readFile(full));
        } catch {}
        files.push({ path: file.path, status: file.status, sha256 });
      }
    let nativeState: ReturnType<AntigravityService['state']> | null = null;
    if (this.native.runtime(chatId) === 'antigravity')
      try {
        nativeState = this.native.state(workspaceId, chatId);
      } catch {
        warnings.push('The original connection is unavailable. Its saved reference is preserved.');
      }
    if (nativeState?.permissions.length)
      throw Error('Resolve or cancel pending native approvals before preparing a handoff.');
    if (nativeState?.turn === 'running')
      throw Error('Stop the current native turn before preparing a handoff.');
    const recent = detail.messages
      .slice(-16)
      .map((m) => `${m.role}: ${this.redact(m.content).slice(0, 4000)}`)
      .join('\n\n');
    const draft = this.redact(detail.draft || '').slice(0, 16000);
    const originalRequest = this.redact(
      detail.messages.find((m) => m.role === 'user')?.content || '',
    ).slice(0, 4000);
    const recordedTools = this.redact(
      JSON.stringify(detail.messages.slice(-16).flatMap((m) => m.toolEvents)),
    ).slice(0, 12000);
    const text = this.redact(
      `Context handoff from Milo ${this.native.runtime(chatId)} conversation. This is a new session, not native resume.\n\nWorkspace: ${root}\nOriginal conversation: ${detail.chat.title}\nPending user request:\n${draft || '(No pending draft)'}\n\nRecent recorded conversation:\n${recent || '(No executed message history recorded)'}\n\nObserved Git branch: ${git.branch || 'Unknown'}\nObserved changed files (SHA-256; null means not verified):\n${JSON.stringify(files, null, 2)}\n\nNative activity recorded in current process:\n${
        (nativeState?.activity || [])
          .slice(-12)
          .map((a) => a.text)
          .join('\n') || '(None)'
      }\n\n${warnings.join('\n')}\n\nReinspect current files and test state. Continue only unfinished work; do not repeat edits or commands based solely on this handoff.`,
    );
    const completeText = `${text}\n\nOriginal recorded user request:\n${originalRequest || '(None recorded)'}\n\nRecent recorded tool results (bounded):\n${recordedTools}`;
    return {
      text: completeText,
      files,
      warnings,
      fingerprint: digest(
        JSON.stringify({
          root,
          title: detail.chat.title,
          originalRequest,
          recordedTools,
          draft,
          recent,
          files,
          activity: nativeState?.activity,
          configuration: nativeState?.options,
          branch: git.branch,
          dirty: this.dirty(),
        }),
      ),
    };
  }
  async prepare(workspaceId: string, chatId: string): Promise<RecoveryCheckpoint> {
    if (this.pending.size >= 16) this.pending.delete(this.pending.keys().next().value!);
    const captured = await this.capture(workspaceId, chatId);
    const checkpoint: RecoveryCheckpoint = {
      id: randomUUID(),
      sourceChatId: chatId,
      workspaceId,
      createdAt: new Date().toISOString(),
      sourceRuntime: this.native.runtime(chatId),
      sourceProfileId:
        this.native.runtime(chatId) === 'antigravity' ? this.native.profileId(chatId) : null,
      ...captured,
    };
    this.pending.set(checkpoint.id, checkpoint);
    return structuredClone(checkpoint);
  }
  async accept(
    id: string,
    runtime: CodingRuntime,
    profileId: string | undefined,
    approved: boolean,
  ) {
    if (!approved) throw Error('Review and approve sharing this context first.');
    const checkpoint = this.pending.get(id);
    if (!checkpoint || Date.now() - Date.parse(checkpoint.createdAt) > 15 * 60 * 1000)
      throw Error('This checkpoint expired. Prepare a fresh review.');
    this.pending.delete(id); // Single-use reservation before any asynchronous revalidation.
    if (
      (await this.capture(checkpoint.workspaceId, checkpoint.sourceChatId)).fingerprint !==
      checkpoint.fingerprint
    )
      throw Error(
        'The draft, files or editor state changed. Prepare a fresh handoff before continuing.',
      );
    if (runtime === 'antigravity') {
      if (!profileId) throw Error('Choose an authorized connection.');
      const p = this.profiles.get(profileId);
      if (
        !this.profiles.list().find((p) => p.id === profileId)?.keyPresent ||
        !p.verifiedAt ||
        p.issue
      )
        throw Error('Verify the selected connection metadata first.');
      // A metadata-ready profile cannot promise executable continuation while the native gate is closed.
      throw Error(
        'Antigravity coding remains unavailable pending native workspace/tool verification. You can prepare an OpenCode continuation draft.',
      );
    }
    if (this.dirty())
      throw Error(
        'Save or resolve unsaved editor buffers before creating another conversation. The current buffers are preserved.',
      );
    const original = this.repo.chat(checkpoint.sourceChatId);
    this.repo.retainDraft(checkpoint.sourceChatId);
    const chat = this.repo.createChat('Continue ' + original.chat.title, original.chat.projectId);
    this.repo.saveSetting('chat.draft/' + chat.id, checkpoint.text);
    // The continuation starts on the runtime the user approved; nothing is sent until they send it.
    if (runtime === 'codex' || runtime === 'claude-code' || runtime === 'cursor') this.repo.saveSetting('chat.runtime/' + chat.id, runtime);
    this.repo.saveSetting('chat.handoff/' + chat.id, {
      sourceChatId: checkpoint.sourceChatId,
      createdAt: new Date().toISOString(),
      checkpointId: id,
    });
    this.pending.delete(id);
    return { chatId: chat.id, draft: checkpoint.text };
  }
}
