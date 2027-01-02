import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { UnsavedText } from '../shared/workspace';
import { usuallySecret } from './attachments';

/** All files together. What is over it is not kept, the largest first. */
const MOST = 8_000_000;
/**
 * Text in the editor that is not saved yet, for the time after a crash or a power cut. Whoever throws changes away, closes Milo
 * or changes the folder in the knowledge that they are lost, does not get them back. Files that usually hold keys are left out.
 */
export class UnsavedStore {
  constructor(private file: string) {}
  keep(workspaceId: string, files: UnsavedText[]) {
    const kept = files.filter((f) => !usuallySecret(f.path)).sort((a, b) => a.content.length - b.content.length);
    for (let sum = 0, i = 0; i < kept.length; i++) if ((sum += kept[i].content.length) > MOST) kept.length = i;
    if (!kept.length) return this.drop();
    mkdirSync(path.dirname(this.file), { recursive: true });
    const next = `${this.file}.new`;
    writeFileSync(next, JSON.stringify({ workspaceId, files: kept }));
    renameSync(next, this.file);
  }
  of(workspaceId: string): UnsavedText[] {
    try {
      const kept = JSON.parse(readFileSync(this.file, 'utf8')) as { workspaceId: string; files: UnsavedText[] };
      return kept.workspaceId === workspaceId ? kept.files.filter((f) => typeof f.path === 'string' && typeof f.content === 'string' && typeof f.revision === 'string') : [];
    } catch {
      return [];
    }
  }
  drop() {
    rmSync(this.file, { force: true });
  }
}
