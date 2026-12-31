import { z } from 'zod';
import type { CodingRuntime } from './antigravity';
import type { AutoRun } from './auto';
import type { ChatDetail, ChatKind, Message } from './contracts';
import type { Patch } from './phonePatch';
import type { AgentQuestion, QuestionAnswers } from './questions';
import type { RoutinesForPhone } from './routines';
import type { CliActivity, CliApproval, CliRoute } from './runtimes';
import type { VoiceText } from './voice';

/** Milo on the phone: what the two say to each other inside the encrypted connection (phoneChannel.ts). */
export const PHONE_VERSION = 1;
/** A QR code is good for one phone and this long. */
export const PAIR_MS = 5 * 60_000;
/** A phone that was not used for this long has to be added again. */
export const FORGET_MS = 30 * 24 * 60 * 60_000;

/** What the QR code says. The code is the only secret in it. */
export type PairingInvite = {
  host: string;
  /** The computer's public key. */
  key: string;
  code: string;
  room: string;
  relay: string;
  /** Where the computer listens on its own network, as `address:port`. */
  near: string[];
};
const invite = z.object({
  v: z.literal(1),
  h: z.string().max(80),
  k: z.string().regex(/^[\w-]{43}$/),
  c: z.string().regex(/^[\w-]{22}$/),
  o: z.string().regex(/^[0-9a-f]{40}$/),
  r: z.string().max(200),
  a: z.array(z.string().max(60)).max(8),
});
const LINK = 'milo://pair#';
export const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
export const fromBase64url = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
export function inviteLink(i: PairingInvite) {
  return LINK + base64url(new TextEncoder().encode(JSON.stringify({ v: 1, h: i.host, k: i.key, c: i.code, o: i.room, r: i.relay, a: i.near })));
}
/** null for anything that is not Milo's own code. */
export function readInvite(text: string): PairingInvite | null {
  try {
    const at = text.trim().indexOf('#');
    const parsed = invite.parse(JSON.parse(new TextDecoder().decode(fromBase64url(text.trim().slice(at + 1)))));
    if (parsed.r && !relayAddress(parsed.r)) return null;
    return { host: parsed.h, key: parsed.k, code: parsed.c, room: parsed.o, relay: parsed.r, near: parsed.a };
  } catch {
    return null;
  }
}
/** A relay is reached over TLS; only a relay on this same computer (for tests) is not. Returns the address without a path. */
export function relayAddress(text: string): string | null {
  try {
    const url = new URL(text.trim().replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:'));
    const own = ['localhost', '127.0.0.1'].includes(url.hostname);
    if (url.username || url.password || (url.protocol !== 'wss:' && !(url.protocol === 'ws:' && own))) return null;
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}

export type FromPhone =
  | { t: 'hello'; v: number; name: string; code?: string }
  | { t: 'ask'; id: number; op: string; input?: unknown }
  /** Like `ask`, and every later change follows until `drop`. */
  | { t: 'watch'; id: number; op: string; input?: unknown }
  | { t: 'drop'; id: number };
export type FromHost =
  /** The computer asks its user first; both show the same number. */
  | { t: 'wait' }
  | { t: 'welcome'; host: string; version: string; relay: string; near: string[] }
  | { t: 'refused'; why: 'code' | 'unknown' | 'declined' | 'version' | 'off' }
  | { t: 'answer'; id: number; ok: true; value: unknown }
  | { t: 'answer'; id: number; ok: false; error: string }
  | { t: 'change'; id: number; patch: Patch };
export const fromPhone = z.discriminatedUnion('t', [
  z.object({ t: z.literal('hello'), v: z.number().int(), name: z.string().max(200), code: z.string().max(64).optional() }),
  z.object({ t: z.literal('ask'), id: z.number().int().nonnegative(), op: z.string().max(60), input: z.unknown().optional() }),
  z.object({ t: z.literal('watch'), id: z.number().int().nonnegative(), op: z.string().max(60), input: z.unknown().optional() }),
  z.object({ t: z.literal('drop'), id: z.number().int().nonnegative() }),
]);

/** An agent in one conversation, the same for every kind of agent. */
export type PhoneAgent = {
  runtime: CodingRuntime;
  name: string;
  /** A message can be sent now, or `reason` says why not. */
  ready: boolean;
  reason: string;
  live: boolean;
  stopping: boolean;
  startedAt: number | null;
  /** The account that this conversation uses. Absent on older computers. */
  route?: CliRoute;
  model: string | null;
  modelName: string;
  effort: string | null;
  models: { id: string; name: string; efforts: string[]; group?: string; isDefault?: boolean; /** Costs nothing: what it is good at, who may see it, and until when its service is at its limit. */ free?: { good: string; privacy: string; limits: string; rests: string | null } }[];
  /** The answer while it is being written. Empty where it already stands in the messages. */
  text: string;
  activity: CliActivity[];
  approvals: CliApproval[];
  questions: AgentQuestion[];
  contextPercent: number | null;
  /** Only the active plan's reported windows. Absent on older computers. */
  limits?: { label: string; left: number; /** When it starts anew. Absent on older computers. */ resetsAt?: string | null }[];
  error: string;
};
export type PhoneChat = {
  chat: Pick<ChatDetail['chat'], 'id' | 'title' | 'pinned' | 'projectId'>;
  kind: ChatKind;
  mode: 'chat' | 'work';
  /** The newest ones; `earlier` more are only on the computer. */
  messages: Message[];
  earlier: number;
  project: { name: string; available: boolean } | null;
  agent: PhoneAgent;
  /** Changes whenever the messages that wait for the agent do. */
  next: string;
  /** The Milo project this agent works for. */
  parent: string | null;
};
export type PhoneWork = { chatId: string; title: string; kind: ChatKind; runtime: CodingRuntime | 'milo'; who: string; doing: string; state: 'working' | 'asks' | 'waiting' | 'paused'; startedAt: number | null };
/** A signed-in account on the computer: what the user calls it, and its plan. Never its address or a key. */
export type PhoneAccount = { route: CliRoute; name: string; about: string };
export type PhoneAgentChoice = { runtime: CodingRuntime; name: string; ready: boolean; reason: string; /** Absent on older computers. */ accounts?: PhoneAccount[] };

/** A file of a project on the computer. */
export type PhoneFileKind = 'page' | 'picture' | 'document' | 'code' | 'other';
export type PhoneFile = { /** The project's folder, as `project.choices` names it. */ project: string; projectName: string; path: string; name: string; kind: PhoneFileKind; bytes: number; changedAt: number };
export type PhoneFiles = { projects: { path: string; name: string; available: boolean }[]; /** Newest first. */ files: PhoneFile[] };
export type PhoneFolder = { folders: { name: string; path: string }[]; files: PhoneFile[]; /** There are more than are listed. */ more: boolean };
export type PhoneFilePart = { /** base64 */ data: string; /** Where the next part starts; null after the last one. */ next: number | null; bytes: number; changedAt: number; stamp: string };
const KINDS: [PhoneFileKind, RegExp][] = [
  ['page', /\.html?$/i],
  ['picture', /\.(png|jpe?g|gif|webp|bmp|svg|avif|ico)$/i],
  ['document', /\.(pdf|docx?|xlsx?|pptx?|od[tsp]|rtf|md|markdown|txt|csv|tsv|epub)$/i],
  ['code', /\.([cm]?[jt]sx?|json[c5l]?|css|s[ac]ss|less|vue|svelte|astro|py|ipynb|rb|php|java|kts?|swift|go|rs|c|h|cc|cpp|hpp|cs|fs|dart|lua|r|sql|sh|bash|ps1|bat|cmd|ya?ml|toml|ini|xml|gradle|graphql|proto|tex)$|^(dockerfile|makefile)$/i],
];
export const fileKind = (name: string): PhoneFileKind => KINDS.find(([, like]) => like.test(name))?.[0] || 'other';

/** So much of a file goes over at once: little enough that a slow connection still answers in between. */
export const ATTACH_PART = 512 * 1024;

/** A question that the computer would ask in a window of its own. The phone asks it, and sends the request again with the number of the button. */
export type PhoneQuestion = { title: string; message: string; detail: string; buttons: string[]; cancel: number; serious: boolean };
/** What the phone changes at the computer: `value`, pages to open here, or a question first. */
export type PhoneManaged = { value: unknown; there?: true; pages: string[] } | { asks: PhoneQuestion };

/** Only for phones, beside the few desktop operations they may use (src/main/phone/desk.ts). */
export interface PhoneOperations {
  /** The computer's settings, sign-ins, connections and keys, by the names of its own operations. */
  'phone.manage': { input: { op: string; input?: unknown; answers?: number[] }; output: PhoneManaged };
  /** Codex' own sign-in with a code, which works on any device. Null while there is none. */
  'phone.codex': { input: { route?: CliRoute; begin?: true }; output: { url: string; code: string } | null };
  /** The code that Claude's sign-in page shows, for the sign-in that waits in its own terminal. */
  'phone.code': { input: { route?: CliRoute; code: string }; output: true };
  /** How often each kind of news came since the computer's Milo started, so that a phone hears of it too. `settings`: something in the settings changed there. */
  'phone.pushes': { input: undefined; output: Record<string, number> };
  'phone.chat': { input: { chatId: string; most?: number }; output: PhoneChat };
  'phone.contributions': { input: undefined; output: Pick<import('./home').GitHubGraph, 'total' | 'weeks'> };
  /** A round trip on an authenticated connection. Mobile is reported by the phone. */
  'phone.check': { input: { mobile: boolean }; output: boolean };
  'phone.working': { input: undefined; output: PhoneWork[] };
  /** `startable`: `phone.free` can start OpenCode for this conversation. */
  'phone.catalog': { input: { chatId: string; runtime: CodingRuntime; route?: CliRoute }; output: Pick<PhoneAgent, 'models' | 'reason'> & { startable?: true } };
  /** Starts OpenCode for the free models, in the conversation's folder or in one that Milo makes. */
  'phone.free': { input: { chatId: string }; output: boolean };
  'phone.agents': { input: undefined; output: PhoneAgentChoice[] };
  'phone.send': { input: { chatId: string; text: string; attachments?: string[] }; output: boolean };
  /** One part of a file for the message, in order. True when it was the last one and Milo has the file. */
  'phone.attach': { input: { chatId: string; file: string; name: string; size: number; at: number; base64: string }; output: boolean };
  'phone.stop': { input: { chatId: string }; output: boolean };
  'phone.approve': { input: { chatId: string; approvalId: string; decision: 'accept' | 'acceptForSession' | 'decline' }; output: boolean };
  'phone.answer': { input: { chatId: string; questionId: string; answers: QuestionAnswers | null }; output: boolean };
  'phone.choose': { input: { chatId: string; model: string | null; effort: string | null; route?: CliRoute }; output: boolean };
  /** Another agent goes on with this conversation. With history, `sent` says how much of it goes along. */
  'phone.switch': { input: { chatId: string; runtime: CodingRuntime }; output: { tokens: number | null } };
  /** Deletes a conversation. The phone has asked the user. */
  'phone.forget': { input: { chatId: string }; output: boolean };
  /** The newest files of one project, or of all that Milo knows. */
  'phone.files': { input: { project?: string }; output: PhoneFiles };
  'phone.folder': { input: { project: string; path: string }; output: PhoneFolder };
  'phone.file': { input: { project: string; path: string; at: number; stamp?: string }; output: PhoneFilePart };
  /** The user speaks into the phone, and the computer writes it down: with its own model, or at the service chosen there. */
  'phone.listen': { input: undefined; output: string };
  /** 16-bit samples as base64, a few times a second. */
  'phone.hear': { input: { id: string; base64: string; cut: number }; output: VoiceText };
  /** What the routines have to say, for the phone's own notifications. */
  'phone.news': { input: undefined; output: RoutinesForPhone };
  /** The file that a message names. */
  'phone.find': { input: { chatId: string | null; name: string }; output: PhoneFile };
}

/** Settings > Phone. */
export type PhoneView = {
  on: boolean;
  /** Set while phone access is being prepared or could not start. */
  error: string;
  relay: { url: string; state: 'none' | 'connecting' | 'ready' | 'away'; error: string };
  near: {
    addresses: string[];
    error: string;
    /** `open`: nothing stands against it, or a phone came in this way. `unknown`: Windows did not say, and no phone came yet. */
    reach: 'open' | 'public' | 'blocked' | 'unasked' | 'checking' | 'unknown';
    /** The network that this is about. */
    network: string;
    /** The box in Windows' firewall page that counts for it. */
    kind: 'private' | 'public';
  };
  invite: { link: string; until: number } | null;
  /** Phones may change settings, sign-ins, keys and connections. */
  manages: boolean;
  asking: { id: string; name: string; check: string }[];
  phones: { id: string; name: string; addedAt: string; seenAt: string; mobileChecked?: boolean; connected: 'near' | 'relay' | null }[];
};
export interface PhoneSettingsOperations {
  'phone.view': { input: undefined; output: PhoneView };
  'phone.configure': { input: { on?: boolean; manages?: boolean; relay?: string; reconnect?: true }; output: PhoneView };
  'phone.deploy': { input: undefined; output: boolean };
  'phone.invite': { input: { cancel?: boolean } | undefined; output: PhoneView };
  'phone.confirm': { input: { id: string; yes: boolean }; output: PhoneView };
  'phone.remove': { input: { id: string }; output: PhoneView };
  /** Opens the page of Windows where the user can let phones in. Milo changes nothing there. */
  'phone.windows': { input: { page: 'network' | 'firewall' }; output: boolean };
}
export type PhoneRun = AutoRun;
