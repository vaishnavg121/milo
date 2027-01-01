import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { normalizeToolEvent, executionSummary, type SavedToolEvent } from '../../shared/agentEvents';
import type { Message } from '../../shared/contracts';
import type { Attachment } from '../../shared/attachments';
import { LONGEST_MESSAGE, type ShareContent, type SharedFile } from '../../shared/share';
import { LARGEST_ENTRY } from '../../../relay/src/shareProtocol';

export type PieceDeps = { clean: (text: string) => string; label: (runtime: string | null) => string; /** The folder of the conversation's project. */ folder: string | null; /** An attachment that is already in the box. */ sent?: (id: string) => SharedFile | null };
/** The document with which an answer starts. The others have all of it, so it never goes back to them. */
export const COPY = 'copy of a shared chat';
export const attachedTo = (m: Message) => (Array.isArray(m.contextRefs) ? (m.contextRefs as Attachment[]) : []).filter((a) => a && a.about !== COPY);
type Piece = Extract<ShareContent, { t: 'message' }>;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const slashes = (folder: string) => folder.split(/[\\/]+/).filter(Boolean).map(escape).join('[\\\\/]+');
/**
 * Folders of this computer say who somebody is and what else they have. The project becomes ".", everything else keeps
 * the name of the file only.
 */
export function withoutFolders(text: string, project: string | null, home = homedir()) {
  let out = text;
  if (project) out = out.replace(new RegExp(`${slashes(project)}(?=[\\\\/]|\\b|$)`, 'gi'), '.');
  if (home.length > 3) out = out.replace(new RegExp(`(?:file:\\/+)?${/^[\\/]/.test(home) ? '[\\\\/]' : ''}${slashes(home)}((?:[\\\\/]+[^\\s"'\`<>|:*?\\\\/)\\]]+)*)`, 'gi'), (_all, rest: string) => `…/${rest.split(/[\\/]+/).at(-1) || ''}`);
  return out
    .replace(/(?:file:\/+)?\b[a-z]:[\\/]+(?:[^\s"'`<>|:*?\\/)\]]+[\\/]+)*([^\s"'`<>|:*?\\/)\]]*)/gi, '…/$1')
    // The same folders as Git Bash, WSL, Linux and macOS write them.
    .replace(/(?<![\w./:-])(?:\/mnt)?\/(?:[a-z]\/Users|Users|home)\/[^\s"'`<>|:*?/)\]]+(?:\/[^\s"'`<>|:*?/)\]]+)*/gi, (all) => `…/${all.split('/').at(-1)}`);
}

/** One message as others may see it, or null when it stays here (notes of Milo to agents, switches, answers that still run). */
export function pieceOf(m: Message, deps: PieceDeps): Piece | null {
  if ((m.role !== 'user' && m.role !== 'assistant') || m.state === 'streaming' || m.agentId === 'milo:handoff') return null;
  const safe = (s: string) => withoutFolders(deps.clean(s), deps.folder);
  const whole = safe(m.content);
  let text = whole.length > LONGEST_MESSAGE ? `${whole.slice(0, LONGEST_MESSAGE)}\n\n_The rest was too long to share._` : whole;
  const events = (Array.isArray(m.toolEvents) ? (m.toolEvents as SavedToolEvent[]) : []).filter(Boolean).map((t) => normalizeToolEvent(t, m.agentId));
  const { commands, filesChanged } = executionSummary(events);
  const short = (s: string) => safe(s).replace(/\s+/g, ' ').trim().slice(0, 200);
  const did = { commands: commands.slice(0, 20).map((c) => short(c.command)).filter(Boolean), files: filesChanged.slice(0, 40).map(short).filter(Boolean) };
  const attached = attachedTo(m);
  const files = attached.slice(0, 50).flatMap((a) => deps.sent?.(a.id) || []);
  const kept = Math.min(attached.length - files.length, 1000);
  if (!text.trim() && !did.commands.length && !did.files.length && !attached.length) return null;
  const made = (): Piece => ({
    t: 'message', id: m.id, role: m.role as 'user' | 'assistant', by: m.role === 'user' ? '' : deps.label(m.agentId).slice(0, 60), text, at: m.createdAt,
    ...(did.commands.length || did.files.length ? { did } : {}), ...(kept ? { kept } : {}), ...(files.length ? { files } : {}),
  });
  // Signs that take several bytes, so that a piece always fits.
  while (Buffer.byteLength(JSON.stringify(made())) > LARGEST_ENTRY * 0.95) text = `${text.slice(0, Math.floor(text.length / 2))}\n\n_The rest was too long to share._`;
  return made();
}
export const mark = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('base64url').slice(0, 16);
