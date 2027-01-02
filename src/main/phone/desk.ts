import type { AccountStatus } from '../../shared/accounts';
import type { AgentSnapshot } from '../../shared/agent';
import { modelHealth, permissionTitle } from '../../shared/agent';
import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS, type DroppedFile } from '../../shared/attachments';
import type { CodingRuntime } from '../../shared/antigravity';
import { plainly } from '../../shared/doing';
import type { AutoView } from '../../shared/auto';
import type { ChatDetail, Message, Operation, Operations, Preferences, Snapshot } from '../../shared/contracts';
import type { RoutinesForPhone, RoutinesView } from '../../shared/routines';
import { ATTACH_PART, type PhoneAgent, type PhoneAgentChoice, type PhoneChat, type PhoneOperations, type PhoneWork } from '../../shared/phone';
import { isPlanRoute, runtimeLabel, type CliModel, type CliRoute, type CliRuntimeId, type CliRuntimeState } from '../../shared/runtimes';
import { isLive } from '../../shared/turnLifecycle';
import { serviceLimits } from '../../shared/freeSources';
import { goodAt, PRIVACY, privacyOf } from '../../shared/workModels';
import { FreeRests } from '../freeRests';
import { planRoute, relativePath, schemas } from '../../shared/validation';
import type { ShareView } from '../../shared/share';
import { z } from 'zod';
import { PhoneFileDesk } from './files';
import type { Desk } from './phoneService';
import { away } from './away';
import { MANAGED } from '../../shared/phoneManaged';
import { changes, inWords, mayManage } from './managed';

type Desktop = <K extends Operation>(operation: K, input: Operations[K]['input']) => Promise<Operations[K]['output']>;
type Deps = {
  /** The desktop's own operations, checked again here before each use. */
  desktop: Desktop;
  /** Voice typing for the phone: the computer's own microphone stays off. */
  listen: () => string;
  chat(id: string): ChatDetail;
  accounts(): AccountStatus[];
  /** Every agent at work or with a question, and Milo's own projects. */
  working(): PhoneWork[];
  /** What routines have to say. */
  routines?(): RoutinesForPhone;
  openCode(chatId: string): { workspaceId: string; snapshot: AgentSnapshot } | null;
  /** Whether another folder can be opened in the tools without anything being lost there. */
  toolsFree?(): boolean;
  /** Takes files that a phone sent into the message of a conversation. */
  attach(chatId: string, files: DroppedFile[]): Promise<unknown>;
  setting: { get<T>(key: string, fallback: T): T; set(key: string, value: unknown): void };
  /** Deletes a conversation without the question that the computer's window asks. */
  forget(chatId: string): Promise<boolean>;
  /** The phone changed something the computer's window shows. */
  changed(): void;
  /** The phone changed something in the settings, so the window reads them again. */
  managed?(): void;
  /** News of the computer's window, counted by kind. */
  pushes?(): Record<string, number>;
  /** Finishes the sign-in that Claude Code waits with in its terminal. */
  typeCode?(route: CliRoute, code: string): void;
  /** Codex' sign-in with a code. */
  codexCode?(route: CliRoute, begin: boolean): Promise<{ url: string; code: string } | null>;
  /** The phone gave this conversation to another agent. */
  moved?(chatId: string): void;
};

const CLI = ['codex', 'claude-code', 'cursor'] as const;
const isCli = (r: CodingRuntime): r is CliRuntimeId => (CLI as readonly string[]).includes(r);
const MOST_MESSAGES = 60;
const MOST_COMING = 3;
const COMING_MS = 2 * 60_000;
/** How long the numbers of a plan count while nobody works. */
const PLAN_MS = 2 * 60_000;
const id = z.uuid();
const chatId = z.strictObject({ chatId: id });
const folder = z.string().min(1).max(1000);

/** Desktop operations a phone may use as they are, and how often a watched one is looked at. */
const SAME = {
  'app.info': null, 'chat.create': null, 'guide.begin': null, 'guide.ask': null, 'incognito.open': null, 'incognito.close': null, 'chat.update': null, 'folder.save': null, 'folder.pin': null, 'folder.move': null, 'folder.remove': null, 'chat.mode': null, 'chat.draft': null,
  'project.choices': null, 'project.forChat': null, 'project.setForChat': null, 'project.image': null,
  'attachment.list': 1500, 'attachment.paste': null, 'attachment.remove': null, 'attachment.allow': null, 'attachment.extract': null, 'attachment.preview': null,
  snapshot: 2000, 'home.usage': null, 'usage.view': null, 'home.agents': 2500,
  'next.view': null, 'next.add': null, 'next.take': null, 'next.send': null,
  'limits.view': 1500, 'limits.set': null, 'limits.share': null, 'limits.go': null, 'limits.cancel': null, 'limits.back': null,
  'project.remember': null, 'recipe.make': null,
  'auto.state': 900, 'auto.open': null, 'auto.start': null, 'auto.say': null, 'auto.next': null, 'auto.skill': null, 'auto.plugin': null, 'auto.click': null, 'auto.looks': null, 'auto.pause': null, 'auto.resume': null,
  'auto.stop': null, 'auto.budget': null, 'auto.choices': null, 'auto.picker': null, 'auto.guide': null, 'auto.step': null, 'auto.models': null, 'auto.model': null, 'auto.account': null, 'skills.text': null, 'skills.view': null, 'skills.set': null, 'free.notices': null, 'free.later': null,
  // Titles of the user's notes, for the picture on the phone. They are opened on the computer.
  'brain.view': null,
  'brain.find': null,
  'voice.view': null, 'voice.warm': null, 'voice.stop': null,
  // Folders of the user are chosen and opened on the computer, and only there Milo starts with Windows.
  'routines.view': 1500, 'routines.create': null, 'routines.say': null, 'routines.answer': null, 'routines.set': null, 'routines.approve': null, 'routines.switch': null, 'routines.run': null, 'routines.again': null,
  'routines.stop': null, 'routines.decide': null, 'routines.read': null, 'routines.skill': null, 'routines.remove': null,
  // Signing in to LinkedIn and X, and the money for it, stay on the computer.
  'posts.save': null, 'posts.send': null, 'posts.set': null, 'posts.picture': null,
  // Reading what others share and answering it. Whom the user lets in, and what goes out, is decided on the computer.
  'page.view': 3000, 'page.start': null, 'page.update': null, 'page.stop': null, 'share.preview': null,
  'share.view': 3000, 'share.read': null, 'share.picture': null, 'share.branch': null, 'share.unbranch': null, 'share.room': null,
} as const satisfies Partial<Record<Operation, number | null>>;
/** These only read, so the computer's window has nothing new to show after them. */
const READS = new Set<string>(['phone.manage', 'phone.codex', 'phone.pushes', 'guide.begin', 'guide.ask', 'routines.view', 'routines.read', 'routines.skill', 'posts.picture', 'page.view', 'share.preview', 'share.view', 'share.read', 'share.picture', 'phone.news', 'app.info', 'project.choices', 'project.forChat', 'project.image', 'attachment.list', 'attachment.preview', 'snapshot', 'next.view', 'limits.view', 'auto.state', 'auto.looks', 'auto.models', 'skills.text', 'skills.view', 'free.notices', 'phone.chat', 'phone.check', 'phone.working', 'phone.contributions', 'home.agents', 'phone.catalog', 'phone.agents', 'phone.files', 'phone.folder', 'phone.file', 'phone.find', 'home.usage', 'usage.view', 'brain.view', 'brain.find', 'voice.view', 'voice.warm', 'voice.stop', 'phone.listen', 'phone.hear']);
/** Settings that a phone shows. Where windows and panels of the computer stand is not among them. */
const SHOWN = ['theme', 'themeStudio', 'motion', 'typography', 'fontFamily', 'sendWithEnter', 'approvalLevel', 'sidebarCollapsed', 'startup', 'defaultProjectId', 'defaultChatMode', 'automaticChatNames', 'keepRunning', 'notifications', 'tells', 'browserLinks', 'browserRestore', 'browserZoom', 'zoomFactor', 'sidebarMode', 'miloScene', 'workspaceTools', 'openCodeDefaults'] as const satisfies (keyof Preferences)[];

const OWN = {
  'phone.manage': z.strictObject({ op: z.string().max(60), input: z.unknown().optional(), answers: z.array(z.number().int().min(0).max(9)).max(6).optional() }),
  'phone.codex': z.strictObject({ route: planRoute.optional(), begin: z.literal(true).optional() }),
  'phone.code': z.strictObject({ route: planRoute.optional(), code: z.string().trim().regex(/^[\w#.~-]{8,600}$/, 'That is not a sign-in code.') }),
  'phone.pushes': z.undefined().or(z.null()),
  'phone.chat': z.strictObject({ chatId: id, most: z.number().int().min(1).max(1000).optional() }),
  'phone.contributions': z.undefined().or(z.null()),
  'phone.check': z.strictObject({ mobile: z.boolean() }),
  'phone.working': z.undefined().or(z.null()),
  'phone.catalog': z.strictObject({ chatId: id, runtime: z.enum(['codex', 'claude-code', 'cursor', 'opencode']), route: planRoute.optional() }),
  'phone.free': chatId,
  'phone.agents': z.undefined().or(z.null()),
  'phone.send': z.strictObject({ chatId: id, text: z.string().trim().min(1).max(60_000), attachments: z.array(id).max(MAX_ATTACHMENTS).optional() }),
  'phone.attach': z.strictObject({ chatId: id, file: id, name: z.string().min(1).max(300), size: z.number().int().min(0).max(MAX_ATTACHMENT_BYTES), at: z.number().int().min(0), base64: z.string().max(Math.ceil(ATTACH_PART / 3) * 4).regex(/^[A-Za-z0-9+/]*={0,2}$/) }),
  'phone.stop': chatId,
  'phone.approve': z.strictObject({ chatId: id, approvalId: z.string().min(1).max(300), decision: z.enum(['accept', 'acceptForSession', 'decline']) }),
  'phone.answer': z.strictObject({ chatId: id, questionId: z.string().min(1).max(300), answers: z.record(z.string().max(300), z.array(z.string().max(4000)).max(50)).nullable() }),
  'phone.choose': z.strictObject({ chatId: id, model: z.string().min(1).max(300).nullable(), effort: z.string().min(1).max(100).nullable(), route: planRoute.optional() }),
  'phone.switch': z.strictObject({ chatId: id, runtime: z.enum(['codex', 'claude-code', 'cursor', 'opencode']) }),
  'phone.forget': chatId,
  'phone.files': z.strictObject({ project: folder.optional() }),
  'phone.folder': z.strictObject({ project: folder, path: relativePath }),
  'phone.file': z.strictObject({ project: folder, path: relativePath.min(1), at: z.number().int().min(0), stamp: z.string().max(60).optional() }),
  'phone.listen': z.undefined().or(z.null()),
  'phone.hear': z.strictObject({ id, base64: z.string().max(2_700_000).regex(/^[A-Za-z0-9+/]*={0,2}$/), cut: z.number().int().min(0) }),
  'phone.news': z.undefined().or(z.null()),
  'phone.find': z.strictObject({ chatId: id.nullable(), name: z.string().min(1).max(2000) }),
} satisfies Record<keyof PhoneOperations, z.ZodType>;
const EVERY: Partial<Record<keyof PhoneOperations, number>> = { 'phone.contributions': 600000, 'phone.catalog': 1200, 'phone.chat': 450, 'phone.working': 1000, 'phone.agents': 4000, 'phone.news': 4000, 'phone.pushes': 1000 };

/** The user's switch in Settings > Phone. */
export const MANAGES = 'phone.manages';
const nameOf = (folder: string) => folder.split(/[\\/]/).filter(Boolean).at(-1) || folder;
/** Names instead of folders, and no more of old runs than a phone shows. */
export const routinesAway = (v: RoutinesView): RoutinesView => ({
  ...v, startsWithWindows: null, away: true, posts: v.posts.filter((p, i) => i < 20 || p.state === 'draft' || p.state === 'unsure'),
  routines: v.routines.map((r) => ({
    ...r, folder: null, sources: r.sources.map(nameOf), deliver: r.deliver && nameOf(r.deliver),
    runs: r.runs.slice(0, 20).map((x) => (x.text ? { ...x, text: x.text.slice(0, 300) } : x)),
  })),
});
/** The phone's list of agents comes after this long, whoever has not answered yet. */
const LOOK_MS = 3000;

/** What a phone can see and do. Settings, sign-ins and keys go through `phone.manage`, which the user can switch off. There is no way from here to the terminal or the editor. */
export class PhoneDesk implements Desk {
  private files = new PhoneFileDesk(async () => {
    const { projects, folders } = await this.deps.desktop('project.choices', undefined);
    return [...projects, ...folders];
  });
  /** Files on their way here, by their number. One that stops coming is forgotten. */
  private coming = new Map<string, { chatId: string; parts: Buffer[]; got: number; at: number; done?: true }>();
  constructor(private deps: Deps) {}

  every(op: string) {
    return (Object.hasOwn(SAME, op) ? SAME[op as keyof typeof SAME] : Object.hasOwn(OWN, op) ? EVERY[op as keyof PhoneOperations] : null) ?? null;
  }
  async answer(op: string, input: unknown): Promise<unknown> {
    const own = Object.hasOwn(OWN, op);
    if (!own && !Object.hasOwn(SAME, op)) throw new Error('This can only be done on your computer.');
    const checked = (own ? OWN[op as keyof PhoneOperations] : schemas[op as Operation]).safeParse(input ?? undefined);
    if (!checked.success) throw new Error(`Invalid input: ${checked.error.issues[0]?.message || 'Request rejected.'}`);
    try {
      const value = own ? await this.own(op as keyof PhoneOperations, checked.data as never) : await this.same(op as keyof typeof SAME, checked.data as never);
      if (!READS.has(op)) this.deps.changed();
      return value;
    } catch (e) {
      // The same words the desktop's window gets: nothing of the database or the file system.
      const message = e instanceof Error ? e.message : '';
      throw new Error(message && !/SQLITE|ENOENT|EACCES|constraint/i.test(message) ? message : 'Your computer could not do this. Your saved data is preserved.');
    }
  }

  private async same(op: keyof typeof SAME, input: any): Promise<unknown> {
    if (op === 'project.setForChat' && input.target.kind === 'path') {
      const known = await this.deps.desktop('project.choices', undefined);
      // A phone picks from the folders Milo already knows. New ones are chosen on the computer.
      if (![...known.projects, ...known.folders].some((f) => f.path === input.target.path)) throw new Error('Choose this folder on your computer first.');
    }
    if (op === 'skills.text') {
      const { run } = input.chatId ? await this.deps.desktop('auto.state', { chatId: input.chatId }) : { run: null };
      if (!input.chatId) {
        if (!(await this.deps.desktop('skills.view', {})).skills.some((s) => s.id === input.id)) throw new Error('This skill is not there any more.');
      } else if (!run?.skills?.some((s) => s.id === input.id && run.steps.some((step) => step.skills?.includes(s.id))))
        throw new Error('Read only skills listed in this project plan.');
    }
    if (op === 'skills.set' && input.on) {
      const skill = (await this.deps.desktop('skills.view', {})).skills.find((s) => s.id === input.id);
      if (!skill || skill.doubts?.length) throw new Error('This one can be switched on at your computer, where you see what Milo found in it.');
    }
    if ((op === 'auto.skill' && input.scripts) || (op === 'routines.set' && input.skill?.scripts)) throw new Error('Allow scripts on your computer.');
    if (op === 'auto.plugin' && (input.add || input.connect)) throw new Error('Add and connect plugins on your computer.');
    if (op === 'auto.account' && input.route) {
      const { agents } = await this.deps.desktop('auto.state', { chatId: input.chatId });
      if (!agents.some((a) => a.runtime === input.runtime && a.accounts.some((x) => x.signedIn && x.route === input.route)))
        throw new Error('Sign in on your computer first.');
    }
    // Installing packages and publishing projects stay on the computer.
    if (op === 'auto.start') {
      const { github: _, ...options } = input.options || {};
      input = { ...input, options: { ...options, installs: false } };
    }
    if (op === 'share.room' && input.on) throw new Error('Share this chat on your computer.');
    const value = await this.deps.desktop(op, input);
    if (op === 'snapshot') {
      const { chats, folders, incognito, projects, preferences } = value as Snapshot;
      return { chats, folders, incognito, projects: projects.map((p) => ({ ...p, directory: p.directory && p.name })), activity: [], preferences: Object.fromEntries(SHOWN.map((k) => [k, preferences[k]])) };
    }
    // Where the folders are on the computer is not the phone's business.
    if (op === 'skills.view' || op === 'skills.set') return { ...(value as Operations['skills.view']['output']), folders: [] };
    if ((op.startsWith('routines.') && op !== 'routines.read' && op !== 'routines.skill') || (op.startsWith('posts.') && op !== 'posts.picture')) return routinesAway(value as RoutinesView);
    // An invitation opens the chat to whoever has it, so it is not sent around.
    if (op === 'share.view' || op === 'share.unbranch' || op === 'share.room') return { ...(value as ShareView), address: '', left: [], mine: (value as ShareView).mine.map((m) => ({ ...m, address: '', invites: [] })) };
    if (op === 'app.info') return { version: (value as Operations['app.info']['output']).version, calm: (value as Operations['app.info']['output']).calm };
    return value;
  }

  private async own(op: keyof PhoneOperations, input: any): Promise<unknown> {
    switch (op) {
      case 'phone.manage': return this.manage(input.op, input.input, input.answers || []);
      case 'phone.codex':
        this.mayManage();
        return this.deps.codexCode?.(input.route || 'subscription', Boolean(input.begin)) ?? null;
      case 'phone.code':
        this.mayManage();
        this.deps.typeCode?.(input.route || 'subscription', input.code);
        return true;
      case 'phone.pushes': return this.deps.pushes?.() || {};
      case 'phone.contributions': {
        // Only the calendar. The computer resolves its own sign-in and handles any provider errors.
        const graph = await this.deps.desktop('github.graph', {}).catch(() => null);
        if (!graph) throw new Error('Check the GitHub connection on your computer.');
        return { total: graph.total, weeks: graph.weeks };
      }
      case 'phone.check': return true;
      case 'phone.working': return this.deps.working();
      case 'phone.agents': return this.agents();
      case 'phone.catalog': {
        // Preview the other agent without moving the conversation or changing its model.
        const { chatId, runtime, route } = input;
        this.deps.chat(chatId);
        if (route && isCli(runtime)) {
          this.account(runtime, route);
          const own = await this.deps.desktop('cliRuntime.state', { runtime, chatId });
          if (own.route !== route) {
            const { models, error } = await this.deps.desktop('cliRuntime.offer', { runtime, route });
            return { models: models.map(cliModel), reason: error };
          }
        }
        const preview = isCli(runtime)
          ? cliAgent(await this.deps.desktop('cliRuntime.state', { runtime, chatId }))
          : this.openCodeAgent(chatId, this.deps.openCode(chatId)?.snapshot || null, null, false);
        return { models: preview.models, reason: preview.reason, ...(runtime === 'opencode' && this.startable(chatId) ? { startable: true as const } : {}) };
      }
      case 'phone.news': return this.deps.routines?.() || { news: [], asks: [], due: [] };
      case 'phone.listen': return this.deps.listen();
      case 'phone.hear': return this.deps.desktop('voice.audio', { id: input.id, pcm: new Uint8Array(Buffer.from(input.base64, 'base64')), cut: input.cut });
      case 'phone.chat': return this.chat(input.chatId, input.most);
      case 'phone.send': return this.send(input.chatId, input.text, input.attachments || []);
      case 'phone.attach': return this.attach(input);
      case 'phone.stop': {
        const runtime = this.runtime(input.chatId);
        if (isCli(runtime)) await this.deps.desktop('cliRuntime.stop', { runtime, chatId: input.chatId });
        else {
          const { workspaceId, session } = this.session(input.chatId);
          await this.deps.desktop('agent.stop', { workspaceId, id: session.id });
        }
        return true;
      }
      case 'phone.approve': {
        const runtime = this.runtime(input.chatId);
        if (isCli(runtime)) await this.deps.desktop('cliRuntime.approve', { runtime, chatId: input.chatId, approvalId: input.approvalId, decision: input.decision });
        else {
          const { workspaceId, session } = this.session(input.chatId);
          await this.deps.desktop('agent.permission', { workspaceId, id: session.id, requestId: input.approvalId, decision: ({ accept: 'once', acceptForSession: 'always', decline: 'reject' } as const)[input.decision as 'accept'] });
        }
        return true;
      }
      case 'phone.answer': {
        const runtime = this.runtime(input.chatId);
        if (!isCli(runtime)) throw new Error('Answer this question on your computer.');
        await this.deps.desktop('cliRuntime.answer', { runtime, chatId: input.chatId, questionId: input.questionId, answers: input.answers });
        return true;
      }
      case 'phone.choose': return this.choose(input.chatId, input.model, input.effort, input.route);
      case 'phone.free': return this.free(input.chatId);
      case 'phone.switch': return this.change(input.chatId, input.runtime);
      case 'phone.forget':
        if (this.deps.working().some((w) => w.chatId === input.chatId && w.state !== 'paused')) throw new Error('An agent is working here. Stop it first.');
        return this.deps.forget(input.chatId);
      case 'phone.files': return this.files.newest(input.project);
      case 'phone.folder': return this.files.folder(input.project, input.path);
      case 'phone.file': return this.files.part(input.project, input.path, input.at, input.stamp);
      case 'phone.find': {
        const project = input.chatId ? await this.deps.desktop('project.forChat', { chatId: input.chatId }) : null;
        return this.files.find(input.name, project?.kind === 'folder' ? project.path : null);
      }
    }
  }

  private mayManage() {
    if (!this.deps.setting.get(MANAGES, true)) throw new Error('This computer does not let phones change its settings. You can allow it there in Settings > Phone.');
  }
  /** The computer's own operation, checked as if its window had asked. A question it has comes back to the phone. */
  private async manage(op: string, given: unknown, answers: number[]) {
    this.mayManage();
    if (!MANAGED.has(op)) throw new Error('This can only be done on your computer.');
    const checked = schemas[op as Operation].safeParse(given ?? undefined);
    if (!checked.success) throw new Error(`Invalid input: ${checked.error.issues[0]?.message || 'Request rejected.'}`);
    mayManage(op as Operation, checked.data);
    const answer = await away(answers, () => this.deps.desktop(op as Operation, checked.data as never));
    if ('asks' in answer) return answer;
    if (changes(op)) {
      this.deps.changed();
      this.deps.managed?.();
    }
    return { ...answer, value: inWords(answer.value) };
  }

  private runtime(chat: string): CodingRuntime {
    return this.deps.chat(chat).runtime || 'opencode';
  }
  /** Agents that are being looked up. */
  private looking = new Map<string, Promise<Operations['cliRuntime.status']['output'] | null>>();
  private async agents(): Promise<PhoneAgentChoice[]> {
    const accounts = this.deps.accounts();
    const cli = CLI.map(async (runtime): Promise<PhoneAgentChoice> => {
      const name = runtimeLabel[runtime];
      // Looked up once, as the computer's own picker does; a later sign-in there changes the kept answer.
      const look = this.looking.get(runtime) || this.deps.desktop('cliRuntime.status', { runtime }).catch(() => null).finally(() => this.looking.delete(runtime));
      this.looking.set(runtime, look);
      // One slow program does not keep the others waiting: the phone asks again every few seconds.
      const now = await Promise.race([look, new Promise<'later'>((r) => setTimeout(r, LOOK_MS, 'later').unref())]);
      if (now === 'later') return { runtime, name, ready: false, reason: 'Milo is still looking for it…', accounts: [] };
      const signedIn = now?.account.signedIn || accounts.some((a) => a.runtime === runtime && a.state === 'signed-in');
      const reason = !now ? `${name} does not answer on your computer.` : !now.detection.installed ? `${name} is not installed on your computer.` : !signedIn ? `${name} is signed out. Sign in on your computer.` : now.gate.executionEnabled ? '' : now.gate.reason;
      const own = accounts.filter((a) => a.runtime === runtime && isPlanRoute(a.route) && a.state === 'signed-in');
      return { runtime, name, ready: !reason, reason, accounts: own.map((a) => ({ route: a.route, name: a.name || a.accountType || 'Your plan', about: a.name ? a.accountType || '' : '' })) };
    });
    return [...(await Promise.all(cli)), { runtime: 'opencode', name: 'OpenCode', ready: true, reason: '' }];
  }

  private plans = new Map<string, { at: number; limits: CliRuntimeState['rateLimits'] }>();
  /** What is left of the account's plan, before an answer of this conversation told it. Asked beside, so nobody waits for it. */
  private plan(s: CliRuntimeState) {
    if (!isPlanRoute(s.route) || !s.account.signedIn) return [];
    const key = `${s.runtime}/${s.route}`;
    const last = this.plans.get(key);
    // At work the agent is not disturbed with it: what was known before stays in sight.
    if (isLive(s.turn)) return last?.limits || [];
    if (!last || Date.now() - last.at > PLAN_MS) {
      const now = { at: Date.now(), limits: last?.limits || [] };
      this.plans.set(key, now);
      void this.deps.desktop('cliRuntime.status', { runtime: s.runtime, route: s.route }).then((v) => void (now.limits = v.rateLimits)).catch(() => {});
    }
    return this.plans.get(key)!.limits;
  }
  private async chat(chat: string, most = MOST_MESSAGES): Promise<PhoneChat> {
    const detail = this.deps.chat(chat);
    const runtime = detail.runtime || 'opencode';
    const project = await this.deps.desktop('project.forChat', { chatId: chat });
    let messages: Message[] = detail.messages;
    let agent: PhoneAgent;
    if (isCli(runtime)) {
      const s = await this.deps.desktop('cliRuntime.state', { runtime, chatId: chat });
      agent = cliAgent(s.rateLimits.length ? s : { ...s, rateLimits: this.plan(s) });
    } else if (runtime === 'opencode') {
      const open = this.deps.openCode(chat);
      agent = this.openCodeAgent(chat, open?.snapshot || null, project.kind === 'folder' ? project.name : null, detail.messages.length > 0 && !detail.chat.agentSessionId && !detail.pendingAgent && !detail.messages.some((m) => m.agentId), Boolean(detail.chat.agentSessionId) && this.startable(chat));
      if (open?.snapshot.selected && open.snapshot.messages.length >= messages.length) messages = open.snapshot.messages;
    } else agent = { ...nobody('antigravity', 'Antigravity'), reason: 'Antigravity works on your computer only.' };
    const listed = messages.filter((m) => m.role !== 'tool');
    return {
      chat: { id: chat, title: detail.chat.title, pinned: detail.chat.pinned, projectId: detail.chat.projectId },
      kind: this.deps.setting.get<string[]>('auto.runs', []).includes(chat) || this.deps.setting.get(`auto.open/${chat}`, false) ? 'milo' : detail.interfaceMode || 'chat',
      mode: detail.interfaceMode || 'chat',
      messages: listed.slice(-most),
      earlier: Math.max(0, listed.length - most),
      project: project.kind === 'folder' ? { name: project.name, available: project.available } : project.linked ? { name: project.linked, available: false } : null,
      agent,
      next: JSON.stringify(await this.deps.desktop('next.view', { chatId: chat })),
      parent: this.deps.setting.get<string | null>(`auto.parent/${chat}`, null),
    };
  }

  private async attach({ chatId, file, name, size, at, base64 }: PhoneOperations['phone.attach']['input']) {
    this.deps.chat(chatId);
    for (const [key, f] of this.coming) if (Date.now() - f.at > COMING_MS) this.coming.delete(key);
    const before = this.coming.get(file);
    // The connection was lost before the phone heard that this part had arrived.
    if (before && before.chatId === chatId && at + Math.max(1, Math.floor((base64.length * 3) / 4) - 2) <= before.got) return Boolean(before.done);
    if (!at) {
      if ([...this.coming.values()].filter((f) => !f.done).length >= MOST_COMING) throw new Error('Milo is still taking your other files. Try again in a moment.');
      this.coming.set(file, { chatId, parts: [], got: 0, at: Date.now() });
    }
    const one = this.coming.get(file);
    const part = Buffer.from(base64, 'base64');
    if (!one || one.chatId !== chatId || one.got !== at || at + part.length > size || (!part.length && size)) {
      this.coming.delete(file);
      throw new Error(`${name} did not arrive completely. Add it again.`);
    }
    one.parts.push(part);
    one.got += part.length;
    one.at = Date.now();
    if (one.got < size) return false;
    this.coming.delete(file);
    await this.deps.attach(chatId, [{ name, data: Buffer.concat(one.parts) }]);
    this.coming.set(file, { chatId, parts: [], got: size, at: Date.now(), done: true });
    return true;
  }
  private async send(chat: string, text: string, attachments: string[]) {
    const runtime = this.runtime(chat);
    if (runtime === 'antigravity') throw new Error('Antigravity works on your computer only.');
    if (isCli(runtime)) {
      await this.deps.desktop('cliRuntime.send', { runtime, chatId: chat, text, ...(attachments.length ? { attachments } : {}) });
      return true;
    }
    let open = this.deps.openCode(chat);
    // Milo opens its folder there. One with unsaved files, a terminal or a working agent stays while nobody is there.
    if (!open || !this.deps.chat(chat).chat.agentSessionId) {
      await this.deps.desktop('agent.place', { chatId: chat, quiet: true, first: text });
      open = this.deps.openCode(chat);
    }
    if (!open) throw new Error('OpenCode works in the folder that is open in Milo’s tools, and another one with work in it is open there. Open this conversation’s project on your computer first.');
    const { workspaceId } = open;
    if (open.snapshot.phase !== 'ready') await this.deps.desktop('agent.connect', { workspaceId });
    open = this.deps.openCode(chat)!;
    let session = open.snapshot.selected;
    const known = this.deps.chat(chat).chat.agentSessionId;
    if (!session && known) session = (await this.deps.desktop('agent.resume', { workspaceId, id: known })).selected;
    if (session && !open.snapshot.reconciled) session = (await this.deps.desktop('agent.resume', { workspaceId, id: session.id })).selected;
    if (!session) {
      const choice = this.wanted(chat, open.snapshot);
      if (!choice) throw new Error('Choose a model first.');
      session = await this.deps.desktop('agent.create', { workspaceId, projectId: null, ...choice, interfaceMode: this.deps.chat(chat).interfaceMode || 'chat', chatId: chat, title: 'OpenCode', firstPrompt: text });
    }
    const sent = await this.deps.desktop('agent.prompt', { workspaceId, id: session!.id, text, attachments, configuration: { providerId: session!.providerId, modelId: session!.modelId, agentId: session!.agentId, variantId: session!.variantId || null } });
    if (!sent) throw new Error(this.deps.openCode(chat)?.snapshot.selected?.error || 'OpenCode did not take the message.');
    return true;
  }

  private session(chat: string) {
    const open = this.deps.openCode(chat);
    if (!open?.snapshot.selected) throw new Error('This conversation is not open in OpenCode on your computer.');
    return { workspaceId: open.workspaceId, session: open.snapshot.selected };
  }
  /** The model a new OpenCode conversation starts with: chosen on the phone, on the computer, or used last. */
  private wanted(chat: string, s: AgentSnapshot) {
    const agentId = s.catalogue.agents.find((a) => a.id === 'build')?.id || s.catalogue.agents.find((a) => a.mode !== 'subagent')?.id;
    const there = (c: { providerId: string; modelId: string } | null | undefined) => (c && s.catalogue.models.some((m) => m.providerId === c.providerId && m.id === c.modelId && m.enabled && m.inProject) ? c : null);
    const chosen = there(this.deps.setting.get<{ providerId: string; modelId: string; variantId: string | null } | null>(`phone.model/${chat}`, null)) || there(this.deps.chat(chat).pendingConfiguration) || there(s.sessions[0]);
    if (!chosen || !agentId) return null;
    const { providerId, modelId, variantId } = chosen as { providerId: string; modelId: string; variantId?: string | null };
    return { providerId, modelId, variantId: variantId || null, agentId };
  }
  /** Only a signed-in account of the user; the API key costs money for each request and stays a choice on the computer. */
  private account(runtime: CodingRuntime, route: CliRoute) {
    if (!this.deps.accounts().some((a) => a.runtime === runtime && a.route === route && a.state === 'signed-in')) throw new Error('This account is signed out. Sign in on your computer.');
  }
  /** Whether OpenCode can start here without closing anything on the computer. */
  private startable(chat: string) {
    const open = this.deps.openCode(chat);
    return open ? !['ready', 'setup-required', 'connecting'].includes(open.snapshot.phase) && open.snapshot.installed !== false : this.deps.toolsFree?.() !== false;
  }
  private async free(chat: string) {
    this.deps.chat(chat);
    if (!this.startable(chat)) return true;
    const workspaceId = this.deps.openCode(chat)?.workspaceId || (await this.deps.desktop('agent.place', { chatId: chat, quiet: true }));
    if (!workspaceId) throw new Error('Your computer has work open in another folder. Close it there first.');
    const { phase, error } = await this.deps.desktop('agent.connect', { workspaceId });
    if (!['ready', 'setup-required'].includes(phase)) throw new Error(error || 'OpenCode did not start on your computer.');
    return true;
  }
  private async choose(chat: string, model: string | null, effort: string | null, route?: CliRoute) {
    const runtime = this.runtime(chat);
    if (isCli(runtime)) {
      if (route) this.account(runtime, route);
      await this.deps.desktop('cliRuntime.configure', { runtime, chatId: chat, ...(model ? { model } : {}), ...(effort ? { effort } : {}), ...(route ? { route } : {}) });
      return true;
    }
    const open = this.deps.openCode(chat);
    const found = open?.snapshot.catalogue.models.find((m) => `${m.providerId}/${m.id}` === model);
    if (!open || !found) throw new Error('OpenCode does not offer this model right now.');
    const variantId = effort && found.variants.includes(effort) ? effort : null;
    const session = open.snapshot.selected;
    if (session) {
      if (!open.snapshot.reconciled) await this.deps.desktop('agent.resume', { workspaceId: open.workspaceId, id: session.id });
      await this.deps.desktop('agent.configure', { workspaceId: open.workspaceId, id: session.id, providerId: found.providerId, modelId: found.id, agentId: session.agentId, variantId });
    } else this.deps.setting.set(`phone.model/${chat}`, { providerId: found.providerId, modelId: found.id, variantId });
    return true;
  }
  private async change(chat: string, runtime: CodingRuntime) {
    const detail = this.deps.chat(chat);
    if (!detail.messages.length && !detail.chat.agentSessionId) {
      await this.deps.desktop('runtime.select', { chatId: chat, runtime });
      this.deps.moved?.(chat);
      return { tokens: null };
    }
    const preview = await this.deps.desktop('handoff.prepare', { chatId: chat, runtime });
    if (preview.busy || preview.blocked) {
      await this.deps.desktop('handoff.cancel', { id: preview.id }).catch(() => {});
      throw new Error((preview.busy || preview.blocked)!);
    }
    await this.deps.desktop('handoff.approve', { id: preview.id });
    this.deps.moved?.(chat);
    return { tokens: preview.estimate.tokens };
  }

  private openCodeAgent(chat: string, s: AgentSnapshot | null, project: string | null, notes: boolean, opens = false): PhoneAgent {
    const none = nobody('opencode', 'OpenCode');
    if (notes) return { ...none, reason: 'These are notes on your computer. Start a new conversation to ask an agent.' };
    // Its project is opened there with the next message.
    if (!s && opens) return { ...none, ready: true };
    if (!s) return { ...none, reason: project ? `OpenCode works in the folder that is open in Milo’s tools. Open ${project} there on your computer.` : 'OpenCode works in a project folder. Open one in Milo’s tools on your computer.' };
    if (s.installed === false) return { ...none, reason: 'OpenCode is not installed on your computer.' };
    const session = s.selected;
    const wanted = session || this.wanted(chat, s);
    const state = session?.state;
    const rests = new FreeRests({ setting: (key, or) => this.deps.setting.get(key, or), saveSetting: (key, value) => this.deps.setting.set(key, value) });
    const live = state === 'running' || state === 'permission' || state === 'stopping';
    const models = s.catalogue.models
      .filter((m) => m.enabled && m.inProject && ['VERIFIED', 'CONFIGURED'].includes(modelHealth(m)))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || (b.recentAt || '').localeCompare(a.recentAt || '') || a.name.localeCompare(b.name))
      .slice(0, 300);
    const chosen = wanted && s.catalogue.models.find((m) => m.providerId === wanted.providerId && m.id === wanted.modelId);
    const used = session?.contextUsage as { percent?: number | null } | null | undefined;
    return {
      ...none,
      ready: s.phase !== 'connecting' && Boolean(wanted || s.phase !== 'ready'),
      reason: s.phase === 'connecting' ? 'OpenCode is starting.' : s.phase === 'ready' && !wanted ? 'Choose a model first.' : '',
      live, stopping: state === 'stopping',
      model: wanted ? `${wanted.providerId}/${wanted.modelId}` : null,
      modelName: chosen?.name || wanted?.modelId || 'Choose a model',
      effort: wanted?.variantId || null,
      models: models.map((m) => ({
        id: `${m.providerId}/${m.id}`, name: m.name, efforts: m.variants, group: s.catalogue.providers.find((p) => p.id === m.providerId)?.name || m.providerId,
        ...(m.free ? { free: { good: goodAt(`${m.providerId}/${m.id}`), privacy: PRIVACY[privacyOf(`${m.providerId}/${m.id}`, Boolean(m.local))].name, limits: m.local ? 'Without limits.' : serviceLimits(m.providerId), rests: rests.until(`${m.providerId}/${m.id}`) } } : {}),
      })),
      approvals: s.permissions.map((p) => ({ id: p.id, kind: 'tool', title: permissionTitle(p.action), detail: p.message, paths: p.resources, choices: p.blocked ? ['decline'] : p.remember ? ['accept', 'acceptForSession', 'decline'] : ['accept', 'decline'] })),
      contextPercent: used?.percent ?? null,
      error: session?.error || s.error,
    };
  }
}

const nobody = (runtime: CodingRuntime, name: string): PhoneAgent => ({ runtime, name, ready: false, reason: '', live: false, stopping: false, startedAt: null, model: null, modelName: '', effort: null, models: [], text: '', activity: [], approvals: [], questions: [], contextPercent: null, error: '' });

const cliModel = (m: CliModel): PhoneAgent['models'][number] => ({ id: m.id, name: m.name, efforts: m.efforts, isDefault: m.isDefault });
function cliAgent(s: CliRuntimeState): PhoneAgent {
  const name = runtimeLabel[s.runtime];
  const model = s.models.find((m) => m.id === s.model) || null;
  const usual = s.models.find((m) => m.isDefault);
  const signedOut = s.account.checked && !s.account.signedIn;
  const reason = !s.detection.installed ? `${name} is not installed on your computer.` : signedOut ? `${name} is signed out. Sign in on your computer.` : !s.gate.executionEnabled ? s.gate.reason : s.mode === 'work' && !s.gate.workEnabled ? s.gate.workReason : s.modelUnavailable ? 'This model is no longer offered. Choose another one.' : '';
  const live = isLive(s.turn);
  const context = s.usage?.contextWindow ? s.usage.contextTokens ?? s.usage.inputTokens : null;
  return {
    runtime: s.runtime, name, ready: !reason, reason, live, stopping: s.turn === 'stopping', startedAt: s.clock.startedAt, route: s.route,
    model: s.model, modelName: model?.name || s.model || (usual ? usual.name : 'Default model'), effort: s.effort,
    models: s.models.map(cliModel),
    text: live ? s.text : '',
    activity: live ? s.activity.map((a) => ({ ...a, text: a.text.slice(-4000), ...(a.diff ? { diff: a.diff.slice(0, 20_000) } : {}) })) : [],
    approvals: s.approvals, questions: s.questions,
    contextPercent: context != null && s.usage?.contextWindow ? Math.min(100, Math.max(0, Math.round((context / s.usage.contextWindow) * 100))) : null,
    limits: s.route === 'api-key' ? [] : s.rateLimits.flatMap((l) => {
      if (!l.reached && (l.usedPercent == null || !Number.isFinite(l.usedPercent))) return [];
      return [{ label: l.label, left: l.reached ? 0 : Math.max(0, Math.min(100, 100 - Math.round(l.usedPercent!))), resetsAt: l.resetsAt }];
    }),
    error: live ? '' : s.issue?.message || s.error,
  };
}

/** Milo's projects as one line each, for the phone's first screen. */
export function autoWork(chat: string, title: string, view: Pick<AutoView, 'run' | 'live'>): PhoneWork | null {
  const { run } = view;
  if (!run || run.status === 'finished' || run.status === 'stopped') return null;
  const n = view.live.length;
  return {
    chatId: chat, title, kind: 'milo', runtime: 'milo', who: 'Milo', startedAt: null,
    state: run.status === 'needs-you' ? 'asks' : run.status === 'working' ? 'working' : run.status,
    doing: run.status !== 'working' ? run.note : n > 1 ? `${n} agents at work` : view.live[0] ? `${view.live[0].who}: ${plainly(view.live[0].doing).words}` : run.note,
  };
}
