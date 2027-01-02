import { AntigravityInstaller } from './antigravityInstaller';
import { Asks } from './asks';
import { AntigravitySetup } from './antigravitySetup';
import { RecoveryService } from './recoveryService';
import { studioForLegacy, type PlainStudio, type ThemeStudio } from '../shared/appearance';
import { zoomSteps } from '../shared/zoom';
import {
  app,
  BrowserWindow,
  clipboard as computerClipboard,
  dialog as computerDialog,
  ipcMain,
  Menu,
  nativeTheme,
  net,
  Notification,
  powerMonitor,
  powerSaveBlocker,
  protocol,
  screen,
  session,
  nativeImage,
  shell as computerShell,
  utilityProcess,
} from 'electron';
import { join, dirname, isAbsolute, normalize, resolve, relative, extname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { homedir, hostname } from 'node:os';
import { withRich } from './richAnswers';
import { RICH_NOTE } from '../shared/rich';
import { Repository } from './database';
import {
  externalURL,
  isTrustedFrame,
  resourcePath,
  restoreBounds,
  selectedDirectory,
  type WindowState,
} from './policy';
import { droppedFiles, schemas } from '../shared/validation';
import type { Operation, Preferences } from '../shared/contracts';
import { WorkspaceService, fileError } from './workspace';
import { TerminalService } from './terminal';
import { loadModelSeed, officialModels } from './modelCatalogue';
import { BrowserPreview } from './browserPreview';
import { AttachmentService } from './attachments';
import { SeparateReader } from './files/reader';
import { VoiceModel, type ModelSource } from './voice/model';
import { OnlineVoice } from './voice/online';
import { VoiceService } from './voice/service';
import { ConnectionProfiles } from './connectionProfiles';
import { LEGACY_CONNECTION } from '../shared/connections';
import { AntigravityService } from './antigravityService';
import { AntigravityCredentials, powershellLiteral } from './antigravityCredentials';
import { prepareGeminiProfile } from './antigravityProfile';
import { terminalModel } from './antigravityCli';
import { signOutOfCli, validAuthorizationUrl } from './antigravityAccount';
import { scrubbedCliEnvironment } from './antigravityAdapter';
import { planAntigravityTerminal } from './antigravityTerminal';
import { CliRuntimeService } from './cliRuntimeService';
import { CliRuntimeSecrets } from './cliRuntimeSecrets';
import { ApprovalMcpServer } from './approvalMcp';
import { runtimeEnvironment, type RouteCredential } from './cliRuntimeEnv';
import { validCodexLoginUrl } from './codexAppServer';
import { storageView } from './storage';
import { aboutBackup, approveRestore, beforeRestore, dropRestore, finishRestore, makeBackup, prepareRestore, undoRestore } from './backup';
import { BACKUP_ENDING, type BackupState } from '../shared/backup';
import { claudeSignInLink, cursorSignInLink, waitForLink } from './signInLink';
import { isPlanRoute, runtimeLabel, type CliRoute, type CliRuntimeId } from '../shared/runtimes';
import type { TerminalInfo } from '../shared/workspace';
import { execFile, spawn } from 'node:child_process';
import { ToolLaunches } from './toolLaunches';
import { AccountHub } from './accountHub';
import { HandoffService } from './handoffService';
import { ContextArchive } from './contextArchive';
import { ASSUMED_WINDOW } from '../shared/handoff';
import { neverLearns, privacyOf, type Reach } from '../shared/workModels';
import { modelTitle } from '../shared/modelNames';
import { JevService } from './jevService';
import { installCommand } from './cliDiscovery';
import { assertSafeCursorArguments, cursorEnvironment } from './cursorAcp';
import { antigravityAccountStatus, type AccountRuntime } from '../shared/accounts';
import { applicationURL, BROWSER_HOME } from './urlRouting';
import { AgentService, holdsNotes } from './agentService';
import { TelemetryService } from './telemetryService';
import { ProjectIntelService } from './projectIntelService';
import { ProjectMemory, smallShare } from './projectMemory';
import { Diary } from './vault/diary';
import { Brain } from './brain/service';
import { ObsidianLink, pipeOf } from './brain/obsidian';
import { frontMatter } from './vault/noteFormat';
import { textOf } from './vault/vaultIndex';
import { foundVaults } from './brain/vaults';
import { Facts, FIRST_ONES, type Fact } from './brain/facts';
import { factsUsed, withFacts } from './brain/factGiver';
import { WHY_HELD } from './brain/factFilter';
import type { FactsView, FactView } from '../shared/brain';
import { VaultService, type VaultReader } from './vault/service';
import type { ChatPage } from './vault/vaultWriter';
import { Notebook } from './notebook';
import { Recipes } from './recipes';
import { ShareService } from './share/shareService';
import { OwnBoxes } from './share/ownBox';
import { PageService } from './share/pageService';
import { pictureType } from './files/kinds';
import { redactSecrets } from './secretRedaction';
import { SkillService } from './skillService';
import { ChatSkills } from './chatSkills';
import { ExecutionLeases } from './executionLeases';
import { installedFonts } from './fonts';
import { FontLibrary } from './fontLibrary';
import { PluginService, dependencyInstall } from './pluginService';
import { findFfmpeg } from './media/ffmpeg';
import { Material } from './media/material';
import { MediaService } from './media/service';
import { KOKORO, SUPERTONIC, Speech, Tongues } from './media/speech';
import { findCard } from './media/card';
import { Depth } from './video/depth';
import { ANIME, DEPTH_MODEL, DRAWING, EFFECTS_MODEL, MOODS_MODEL, MUSIC_MODEL, REEL_READER, VIDEO_MODEL } from './media/models';
import { EFFECTS, Music } from './media/music';
import { Painter } from './media/painter';
import { doors } from './media/postDoors';
import { withPosts } from './media/postGiver';
import { lookRequest, PostPictures, seenSchema, wrongLook } from './media/postPictures';
import { Posts, wayOf } from './media/posts';
import { Manners, Reels } from './media/reels';
import { MEDIA, PICTURE_SERVICES, type MediaPart } from '../shared/media';
import { PluginCheck } from './pluginCheck';
import { PluginPackages } from './pluginPackage';
import { PluginRegistry, REGISTRY } from './pluginRegistry';
import { ChatFolders } from './chatFolders';
import { Guide, guideRoom } from './guide';
import { UnsavedStore } from './unsavedText';
import { Incognito } from './incognito';
import { findBlender } from './video/blender';
import { Tells, type Telling } from './telling';
import { tellsOn } from '../shared/tells';
import { ConversationProjects, PROJECT_HOME, same as sameDirectory } from './conversationProjects';
import type { CodingRuntime } from '../shared/antigravity';
import { projectKey } from '../shared/conversationProject';
import { PluginSecrets } from './pluginSecrets';
import type { PhoneWork } from '../shared/phone';
import { plainly } from '../shared/doing';
import { decryptWindowsSecret, encryptWindowsSecret } from './windowsSecrets';
import { PhoneDesk, autoWork } from './phone/desk';
import { lookAtWindows } from './phone/network';
import { MILO_RELAY, PhoneService } from './phone/phoneService';
import { autoAgents, AutoOpenCode } from './autoOpenCode';
import { AgentVersions, agentName } from './agentVersions';
import { OpenCodeConnection } from './opencodeConnection';
import { planPlugin } from './planPlugin';
import { handOver, OpenRouterSignIn } from './freeConnect';
import type { VersionedAgent } from '../shared/agentVersions';
import { LocalCard } from './localCard';
import { localModels } from './localModels';
import { LocalSetup } from './localSetup';
import { usableModel } from '../shared/modelOrder';
import type { ConversationProject } from '../shared/conversationProject';
import { DESCRIBED, FREE_ON, FREE_PLANS, LOCAL_SOURCES, ONLINE_SOURCES, extraProviders, serviceOn, type FreeOn, type FreeConnected, type FreeServiceRow, type FreeView, type LocalSource } from '../shared/freeSources';
import { conversationTitle } from '../shared/conversationTitle';
import { AutoService } from './autoService';
import { TeamService } from './teamService';
import type { TeamTask } from '../shared/team';
import type { AutoNews } from '../shared/auto';
import { AutoPreview } from './autoPreview';
import { lookAtPage } from './pageLook';
import { SideChatService } from './sideChatService';
import { RoutineService } from './routines/service';
import { Moods } from './media/moods';
import { getPublic } from './video/getPublic';
import { publicSite } from './video/publicSite';
import { bordered } from './video/painted';
import { VideoService } from './video/service';
import { sitePicture } from './video/site';
import { PostService } from './posts/service';
import { loopback } from './pluginOAuth';
import { POST_CONSOLE, POST_PLACES, xPage, type PostPlace } from '../shared/posts';
import { AgentNews, brief, workLine, type AgentNewsItem, type AtWork } from './agentNews';
import { NextMessages } from './nextMessages';
import { WorkLimits } from './workLimits';
import { FreeWatch } from './freeWatch';
import { KeyDates } from './keyDates';
import { TERMS, TermsWatch } from './termsWatch';
import { termsWords } from '../shared/freeNotices';
import { FreeRests } from './freeRests';
import { AutoScores } from './autoScores';
import { AppIcon } from './appIcon';
import { Background } from './background';
import type { Push } from '../shared/push';
import { HubService } from './hubService';
import { HomeService } from './homeService';
import { GitHubService } from './githubService';
import type { GitHubTarget } from '../shared/github';
import { SIDE_RUNTIMES, SIDE_RUNTIME_REASON } from '../shared/sideChat';
import { ApplicationLogs } from './applicationLogs';
import path from 'node:path';
import { CutService } from './cuts/service';
import { servedPart } from './servedPart';
import { INSTALLER_ARGS, RELEASES_PAGE, Updater } from './updater';
import { forPhone, isAway } from './phone/away';
import { changes } from './phone/managed';

const asks = new Asks(() => mainWindow, (ask) => push({ type: 'ask', ask }), (id) => push({ type: 'ask-over', id }));
const { dialog, shell, clipboard } = forPhone(computerDialog, computerShell, computerClipboard, (options, native) => asks.ask(options, native));

const here = dirname(fileURLToPath(import.meta.url));
app.setName('Milo');
// Windows shows one app per id. A copy run from the source folder or by a test must not take the installed Milo's place in search.
app.setAppUserModelId(app.isPackaged && !process.env.MILO_TEST_DATA ? 'dev.milo.desktop' : 'dev.milo.desktop.test');
// Test-only process launch configuration: never exposed to renderer/IPC.
if (process.env.MILO_TEST_DATA) app.setPath('userData', process.env.MILO_TEST_DATA);
protocol.registerSchemesAsPrivileged([
  { scheme: 'milo', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);
/** A test's own downloads page. The installer is then only noted down, never started. */
const testUpdates = process.env.MILO_TEST_DATA ? process.env.MILO_TEST_UPDATES : undefined;
const ownInstance = app.requestSingleInstanceLock();
if (!ownInstance) app.quit();
let mainWindow: BrowserWindow | null = null;
/** Account status: one source of truth, pushed to the window on every change. */
const accountHub = new AccountHub();
accountHub.on((snapshot) => {
  count('accounts');
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('milo:accounts', snapshot);
});
let repository: Repository;
let workspace: WorkspaceService;
let agents: AgentService;
let antigravity: AntigravityService;
let cliRuntimes: CliRuntimeService;
/** Which versions of the agents may work; new ones are tried once. */
let versions: AgentVersions;
const openCodeConnection = () =>
  new OpenCodeConnection(undefined, {
    blocked: async ({ executable, version }) => {
      await versions.ensure('opencode', executable, version);
      return versions.limits('opencode', version).chat;
    },
    providers: () => extraProviders(repository.setting<FreeOn>(FREE_ON, {})),
    plan: () => planPlugin(join(app.getPath('userData'), 'opencode-plan')),
  });
const approvalServer = new ApprovalMcpServer();
/** Running interactive CLI tabs per runtime and workspace, so repeated requests focus them. */
/** Claude Code's own sign-out, for the account whose folder the credential names. */
const claudeLogout = (exe: string, credential: RouteCredential) =>
  new Promise<void>((resolve, reject) =>
    execFile(exe, ['auth', 'logout'], { env: runtimeEnvironment('claude-code', credential), shell: false, windowsHide: true, timeout: 30000 },
      (error) => (error ? reject(Error('Claude Code could not sign out.')) : resolve())),
  );
const cliTabs = new Map<string, { tabId: string; terminal: { id: string; pid: number; cwd: string } }>();
let connectionProfiles: ConnectionProfiles;
let nativeInstaller:AntigravityInstaller;
let antigravitySetup: AntigravitySetup;
let recovery:RecoveryService;
let handoffs: HandoffService;
let records: ContextArchive;
let notebook: Notebook;
let vault: VaultService;
let brain: Brain;
let obsidian: ObsidianLink;
/** The vault was changed or taken away. */
/** Facts about how the user works. Of the second brain, only these are for agents. */
let facts: Facts;
const factsOn = () => repository.setting<boolean>('brain.facts', false);
const factsView = (): FactsView => {
  const { waits, open, first } = facts.view();
  const shown = (f: Fact): FactView => ({ id: f.id, text: f.text, subject: f.subject, why: f.held ? WHY_HELD[f.held] : '' });
  return { on: factsOn(), diary: Boolean(vault.diary?.view().on), first, most: FIRST_ONES, waits: waits.map(shown), open: open.map(shown) };
};
const vaultMoved = () => (obsidian.sync(), brain.sync());
/** Where Obsidian keeps the list of its vaults. Tests have a list of their own. */
const OBSIDIAN_LIST = () => join(process.env.MILO_TEST_DATA || app.getPath('appData'), 'obsidian', 'obsidian.json');
let recipes: Recipes;
let jev: JevService;
let telemetry: TelemetryService;
let projectIntel: ProjectIntelService;
let memory: ProjectMemory;
let leases: ExecutionLeases;
let sideChats: SideChatService;
let auto: AutoService;
let routines: RoutineService | undefined;
let videos: VideoService | undefined;
let cuts: CutService | undefined;
let posts: PostService | undefined;
let skills: SkillService;
let chatSkills: ChatSkills;
let voice: VoiceService;
let onlineVoice: OnlineVoice;
const voiceSetup = () => ({ ...voice.model.view(), online: onlineVoice.view() });
let team: TeamService;
/** What agents of ordinary conversations finished lately, for the popups. */
let teamNews: { chatId: string; title: string; team: true; items: AutoNews[] }[] = [];
const autoPreview = new AutoPreview();
/** The browser tab that shows the project of an Auto run. */
let autoTab: { id: string; chatId: string } | null = null;
let autoOpenCode: AutoOpenCode;
let workLimits: WorkLimits;
let freeWatch: FreeWatch;
let keyDates: KeyDates;
let termsWatch: TermsWatch;
const localSetup = new LocalSetup({
  changed: (model) => {
    autoOpenCode.forget();
    void agents.expectModel('ollama', model);
  },
});
/** Tests have stand-ins for Ollama and LM Studio, or none: the real ones on this computer are never told to do anything. */
let localCard: LocalCard | undefined;
const cardInUse = () => (!process.env.MILO_TEST_DATA || process.env.MILO_TEST_CARD ? localCard ?? null : null);
// The download is read first: once it is done, the list that comes after it has the model.
/** The services with free models for the picker, kept so that they are there at once after a restart. */
function freeServices(): { now: boolean; services: FreeServiceRow[] } {
  const { activeId } = workspace.snapshot();
  const now = activeId ? agents.snapshot(activeId) : null;
  const rests = new FreeRests(repository);
  if (!now || !['ready', 'setup-required'].includes(now.phase)) {
    const on = repository.setting<FreeOn>(FREE_ON, {});
    return { now: false, services: repository.setting<FreeServiceRow[]>('free.services', []).filter((s) => serviceOn(s.id, on)).map((s) => ({ ...s, rests: rests.until(`${s.id}/`) })) };
  }
  const services = new Map<string, FreeServiceRow>();
  for (const m of now.catalogue.models) {
    if (!m.free || !usableModel(m)) continue;
    const one = services.get(m.providerId) || { id: m.providerId, name: ONLINE_SOURCES.find((o) => o.id === m.providerId)?.name || now.catalogue.providers.find((p) => p.id === m.providerId)?.name || m.providerId, models: 0, local: Boolean(m.local), rests: null };
    services.set(m.providerId, { ...one, models: one.models + 1 });
  }
  const found = [...services.values()];
  // Right after its start OpenCode has not read every service yet: an empty list says nothing.
  if (found.length && JSON.stringify(found) !== JSON.stringify(repository.setting('free.services', []))) repository.saveSetting('free.services', found);
  return { now: true, services: found.map((s) => ({ ...s, rests: rests.until(`${s.id}/`) })) };
}
const freeView = async (): Promise<FreeView> => ({ on: ONLINE_SOURCES.filter((s) => serviceOn(s.id, repository.setting<FreeOn>(FREE_ON, {}))).map((s) => s.id), news: freeWatch.news, looked: freeWatch.looked, download: localSetup.download, local: await localModels({}, process.env.MILO_TEST_DATA ? () => Boolean(process.env.MILO_TEST_CARD) : undefined), card: localCard!.view(), plans: repository.setting<string[]>(FREE_PLANS, []), memory: await localSetup.memory(), keys: keyDates.all(), terms: termsWatch.news });
const connectedHere = () => {
  const open = workspace.snapshot().activeId;
  return open ? agents.snapshot(open).catalogue.providers.filter((p) => p.auth === 'configured').map((p) => p.id) : [];
};
/** Services in OpenCode that the user reaches with a Claude or ChatGPT account of their own. */
const PLAN_PROVIDERS: Record<string, string> = { anthropic: 'Claude', openai: 'ChatGPT' };
/** The model that OpenCode is about to ask for a conversation. Until that is known, nothing of the vault goes there. */
const openCodeAsks = new Map<string, { providerId: string; modelId: string; local: boolean }>();
const vaultName = (runtime: 'codex' | 'claude-code', route: CliRoute) => {
  const all = cliRuntimes.namedAccounts(runtime);
  const own = all.find((a) => a.route === route)?.name;
  return `${runtime === 'codex' ? 'ChatGPT' : 'Claude'}${route === 'api-key' ? ' with your API key' : all.length > 1 && own ? `, ${own}` : ''}`;
};
/** Who gets to see what Milo sends for this conversation. Whatever Milo does not know counts as a service that may learn. */
function vaultReader(chatId: string, runtime: CodingRuntime, account?: CliRoute): VaultReader {
  if (runtime === 'codex' || runtime === 'claude-code') {
    const route = account ?? cliRuntimes.last(runtime, chatId).route;
    return { kind: 'account', key: `${runtime}:${route}`, name: vaultName(runtime, route) };
  }
  const model = runtime === 'opencode' ? openCodeAsks.get(chatId) : null;
  if (!model) return { kind: 'unknown', name: runtime === 'cursor' ? 'Cursor' : runtime === 'antigravity' ? 'Antigravity' : 'OpenCode' };
  if (PLAN_PROVIDERS[model.providerId]) return { kind: 'account', key: `opencode:${model.providerId}`, name: `${PLAN_PROVIDERS[model.providerId]} in OpenCode` };
  const privacy = privacyOf(`${model.providerId}/${model.modelId}`, model.local);
  return { kind: privacy === 'shared' ? 'unknown' : privacy, name: modelTitle(model.modelId) };
}
const guardOpenCode = (chatId: string, model: { providerId: string; modelId: string; local: boolean }) => {
  openCodeAsks.set(chatId, model);
  vault.guard(chatId, 'opencode');
};
const freeNotices = () => {
  const connected = connectedHere();
  return { keys: keyDates.notices(Date.now(), connected), terms: termsWatch.news };
};
const openRouterSignIn = new OpenRouterSignIn((url) => shell.openExternal(url));
/** One key of a free service: tried at the service itself, then handed to OpenCode, which keeps it. */
async function connectFree(workspaceId: string, service: string, key: string, account?: string): Promise<FreeConnected> {
  let number = account;
  const done = await handOver({
    model: (id) => agents.snapshot(workspaceId).catalogue.models.find((m) => m.providerId === id && m.free)?.id,
    use: async (id) => {
      const on = repository.setting<FreeOn>(FREE_ON, {});
      if (serviceOn(id, on)) return;
      repository.saveSetting(FREE_ON, { ...on, [id]: true });
      // OpenCode learns about such a service only when it starts.
      if (DESCRIBED.has(id)) await agents.restart();
    },
    keep: (id, own, fields) => {
      number = fields.accountId || number;
      return agents.connectKey(workspaceId, id, own, fields);
    },
  }, { service, key, account });
  autoOpenCode.forget();
  if (done.state === 'connected') await keyDates.connected(service, key, account);
  // The same key works for more than models. One that the service did not confirm stays out of there.
  let also: FreeConnected['also'];
  if (done.state === 'connected' && done.sure)
    try {
      if (service === 'cloudflare-workers-ai' && number) also = (await media.keep('cloudflare', key, number), 'media');
      else if (service === 'nvidia') also = (await media.keep('nvidia', key), 'pictures');
      else if (service === 'groq') also = (await onlineVoice.keepGroq(key), 'voice');
      else if (service === 'agnes') also = (await media.keepVideo(key), 'video');
      if (also && also !== 'voice') await mediaChanged(media.view());
    } catch (e) {
      console.warn('Milo: a key was not kept for media.', (e as Error).message);
    }
  return { ...done, ...(also ? { also } : {}), view: await freeView() };
}
let awake: number | null = null;
/** What every agent does, for notifications, the icon by the clock and whoever else wants to know. */
const agentNews = new AgentNews();
let nextMessages: NextMessages;
let background: Background;
/** The window was closed, and Milo goes on without it. */
let windowHidden = false;
/** Milo is about to end, so closing the window does not only hide it. */
let quitting = false;
/** Notifications on the screen: one that nothing refers to is thrown away, and a click on it does nothing. */
const shownNotes = new Set<Note>();
type Note = Pick<Notification, 'show'> & { on(event: 'click', does: () => void): unknown };
/**
 * Before its first notification, and already when it is asked whether it can show any, Electron points the Start menu's
 * entry with this program's name to the program that runs. A test copy would take the place of the installed Milo there,
 * so tests bring a stand-in (`globalThis.miloTestNote`) and without one nothing is shown.
 */
const newNote = (options: { title: string; body: string; icon: string; silent: boolean }): Note | null => {
  if (process.env.MILO_TEST_DATA) return (globalThis as { miloTestNote?: (o: typeof options) => Note }).miloTestNote?.(options) ?? null;
  return Notification.isSupported() ? new Notification(options) : null;
};
/** How often each kind of news came, for a phone that shows the same things. */
const pushed: Record<string, number> = {};
const count = (kind: string) => void (pushed[kind] = (pushed[kind] || 0) + 1);
const push = (p: Push) => {
  count(p.type);
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('milo:push', p);
};
const keepsRunning = () => repository.preferences().keepRunning !== false && background.shown;
/** The conversation in the sidebar that an agent's own conversation belongs to. Null for the agents of Milo mode and of a team, which have their own news. */
function mainConversation(chatId: string) {
  const parent = repository.setting<string | null>(`sidechat.parent/${chatId}`, null);
  if (parent) return parent;
  // One of several agents in a conversation: the team reports for it.
  if (repository.setting<string | null>(`team.parent/${chatId}`, null)) return null;
  return repository.setting<string[]>('auto.all', []).includes(chatId) ? null : chatId;
}
const titleOf = (chatId: string) => {
  try {
    return repository.chat(chatId).chat.title;
  } catch {
    return 'Milo';
  }
};
function atWork(): AtWork[] {
  const all: AtWork[] = cliRuntimes.activeRuns().filter((r) => r.running).flatMap((r) => {
    const chatId = mainConversation(r.chatId);
    return chatId ? [{ chatId, title: titleOf(chatId), who: runtimeLabel[r.runtime], asks: r.approvals + r.questions > 0, auto: false }] : [];
  });
  const open = agents?.activeTurn();
  if (open) all.push({ chatId: open.chatId, title: open.title, who: 'OpenCode', asks: open.state === 'permission', auto: false });
  for (const a of auto?.projectsAtWork() || []) all.push({ chatId: a.chatId, title: titleOf(a.chatId), who: 'Milo', asks: a.asks, auto: true });
  for (const chatId of new Set((team?.atWork() || []).map((w) => w.chatId))) all.push({ chatId, title: titleOf(chatId), who: 'Several agents', asks: false, auto: false });
  return all;
}
/** The screen may turn off, but the computer does not go to sleep while an agent works. One that waits for the user does not keep it awake. */
let autoRuns = false;
function stayAwake() {
  const needed = autoRuns || atWork().some((a) => !a.asks) || phone?.inUse;
  if (needed && awake === null) awake = powerSaveBlocker.start('prevent-app-suspension');
  if (!needed && awake !== null) {
    powerSaveBlocker.stop(awake);
    awake = null;
  }
}
function openMilo(chatId?: string, inAuto = false) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  windowHidden = false;
  if (mainWindow.webContents.isCrashed()) mainWindow.webContents.reload();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (chatId) push({ type: 'open', chatId, auto: inAuto });
}
/** “Ask Milo about this note” in Obsidian: a new conversation with the note attached. It goes only where the vault may go. */
async function askAboutNote(rel: string): Promise<string | void> {
  const root = vault.place();
  if (!root) return 'Milo has no vault any more.';
  openMilo();
  const text = await textOf(root, rel);
  const name = path.basename(rel);
  if (frontMatter(text)?.props.private === true) {
    const answer = await dialog.showMessageBox(mainWindow!, {
      type: 'question', title: 'This note is private', message: 'Ask about a private note?', detail: `“${name.replace(/\.md$/i, '')}” says that agents get nothing from it. If you go on, the agent of the new chat reads it once you send your message.`,
      buttons: ['Cancel', 'Attach it'], defaultId: 0, cancelId: 0, noLink: true,
    });
    if (answer.response !== 1) return;
  }
  const chat = repository.createChat(`About ${name.replace(/\.md$/i, '')}`.slice(0, 80), null);
  conversationProjects.adopt(chat.id, chat.projectId);
  // First the mark, then the note: so it can never go to a service that may learn from it.
  vault.mark(chat.id);
  try {
    await attachments.take(chat.id, [{ name, data: Buffer.from(text) }]);
  } finally {
    push({ type: 'open', chatId: chat.id, auto: false });
  }
}
/** Milo starts together with Windows, without a window, so that routines run at their times. Only the user switches this on. */
const WITH_WINDOWS = '--with-windows';
const startup = {
  get: () => (process.env.MILO_TEST_DATA ? repository.setting('test.startup', false) : app.isPackaged ? app.getLoginItemSettings({ args: [WITH_WINDOWS] }).openAtLogin : null),
  set: (on: boolean) => {
    if (process.env.MILO_TEST_DATA) repository.saveSetting('test.startup', on);
    // The installer's uninstall part removes this entry by its name.
    else if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: on, name: 'Milo', args: [WITH_WINDOWS] });
  },
};
/** A Windows notification, when the user does not have Milo in front of them. */
function notify(kind: Telling['kind'], title: string, text: string, { chatId, inAuto = false, page, ...how }: { chatId?: string; inAuto?: boolean; page?: 'routines' | 'videos'; asks?: boolean; failed?: boolean } = {}) {
  if (!tells.take({ kind, title, text, chatId, ...how, ...(page === 'videos' ? { page } : {}) })) return;
  const note = newNote({ title, body: text, icon: miloIcon(), silent: repository.preferences().tells?.sound === false });
  if (!note) return;
  shownNotes.add(note);
  // Windows keeps old ones in its notification centre: enough stay clickable, without keeping all of them forever.
  if (shownNotes.size > 30) shownNotes.delete(shownNotes.values().next().value!);
  note.on('click', () => {
    shownNotes.delete(note);
    openMilo(chatId, inAuto);
    if (page) push({ type: 'page', page });
  });
  note.show();
}
function agentsNews(n: AgentNewsItem) {
  background.update();
  stayAwake();
  // Milo's own projects have their popups and notifications already.
  if (n.runtime === 'milo') return;
  if (n.kind === 'finished' && n.runtime === 'opencode') workLimits.works(n.chatId);
  // The user chose who goes on at a limit: only when nobody can, it is a problem to tell about.
  if (n.kind === 'failed' && n.runtime !== 'team' && workLimits.takes(n.chatId)) {
    void workLimits.takeOver(n.chatId).then((goes) => goes || turnEnded(n), () => turnEnded(n));
    return;
  }
  turnEnded(n);
}
function turnEnded(n: AgentNewsItem) {
  if (n.runtime !== 'team' && (n.kind === 'finished' || n.kind === 'stopped' || n.kind === 'failed')) {
    const goesOn = n.kind === 'finished' && nextMessages.waits(n.chatId);
    void nextMessages.ended(n.chatId, n.kind);
    // The next message goes at once: the work is not over yet.
    if (goesOn) return;
  }
  if (n.kind !== 'finished' && n.kind !== 'asks' && n.kind !== 'failed') return;
  const chatId = mainConversation(n.chatId);
  if (!chatId) return;
  const title = titleOf(chatId);
  // A notification stays in Windows' own list, so it says nothing about an incognito conversation.
  const text = repository.isIncognito(chatId) ? '' : brief(n.text);
  teamNews = [...teamNews.slice(-30), { chatId, title, team: true, items: [{ id: n.id, at: n.at, kind: n.kind === 'finished' ? 'finished' : 'needs-you', title: n.title, text: text || title }] }];
  notify(n.kind === 'asks' ? 'asks' : 'finished', n.title, [title, text].filter(Boolean).join('\n'), { chatId, asks: n.kind === 'asks', failed: n.kind === 'failed' });
  void tellLimits();
}
/** After an agent's turn, and now and then: whether a plan is nearly used up, or is back. */
let limitsAt = 0;
async function tellLimits() {
  if (!tells.wantsLimits || Date.now() - limitsAt < 5 * 60_000) return;
  limitsAt = Date.now();
  const accounts = await home.usage().catch(() => []);
  for (const n of tells.limits(accounts, (a) => [runtimeLabel[a.runtime], a.name].filter(Boolean).join(', '))) notify('limits', n.title, n.text);
}
/** The installer that starts when Milo has ended, because the user chose to update. */
let installer: string | null = null;
let updater: Updater;
/** The user went on working instead of closing: then nothing is installed either. */
function stayOpen() {
  quitting = false;
  if (!installer) return;
  installer = null;
  updater.leaving(false);
  push({ type: 'update' });
}
/** Quit was chosen: ask when that ends something, then close the window for good. */
async function quitMilo(update = false) {
  const running = atWork();
  if (running.length) {
    // The question stands in Milo's own window.
    if (windowHidden) openMilo();
    const answer = await dialog.showMessageBox({
      type: 'warning',
      title: update ? 'Update Milo?' : 'Quit Milo?',
      message: update ? 'Update Milo now and stop the agents?' : 'Quit Milo and stop the agents?',
      detail: `${workLine(running)}. What they did so far is saved, and you can let them go on later.`,
      buttons: ['Keep running', update ? 'Update now' : 'Quit Milo'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (answer.response !== 1) return stayOpen();
  }
  // Unsaved files and open terminals are asked about in the window itself.
  if (!dirtyFiles && !terminals.count) approvedClose = true;
  else if (windowHidden) openMilo();
  if (approvedClose) await goodbye();
  app.quit();
}
/** The copy that the user chose, until they bring it back or choose another. */
let chosenCopy = '';
let copying = false;
/** One copy or restore at a time. */
async function onlyOne<T>(work: () => Promise<T>) {
  if (copying) throw Error('Milo is still busy with a copy.');
  copying = true;
  try { return await work(); } finally { copying = false; }
}
const copyFilter = () => [{ name: 'Copy of Milo', extensions: [BACKUP_ENDING] }];
function makeCopy(password: string) {
  return onlyOne(async () => {
    if (repository.incognitoId()) throw Error('Close the incognito chat first. It must not get into a copy.');
    const name = `Milo ${new Date().toLocaleDateString('sv')}.${BACKUP_ENDING}`;
    const target = await dialog.showSaveDialog(mainWindow!, { title: 'Save a copy of everything in Milo', defaultPath: join(app.getPath('documents'), name), filters: copyFilter(), properties: ['showOverwriteConfirmation', 'dontAddToRecent'] });
    if (target.canceled || !target.filePath) return null;
    const about = await makeBackup(app.getPath('userData'), target.filePath, app.getVersion(), password);
    repository.saveSetting('backup.last', { at: about.at, file: target.filePath });
    return about;
  });
}
/** Agents and unsaved files would lose their work, so a restore waits for them. */
function readyToRestart() {
  if (atWork().length) throw Error('Agents are still working. Wait for them or stop them first.');
  if (dirtyFiles || terminals.count) throw Error('Save your files and close the terminals first.');
}
async function startAgain() {
  approvedClose = true;
  // In a test the program that started Milo starts it again.
  if (!process.env.MILO_TEST_DATA) app.relaunch();
  setTimeout(() => app.quit(), 300);
}
function restoreCopy(password: string) {
  return onlyOne(async () => {
    if (!chosenCopy) throw Error('Choose the copy first.');
    readyToRestart();
    const data = app.getPath('userData');
    const about = await prepareRestore(data, chosenCopy, password);
    const answer = await dialog.showMessageBox(mainWindow!, {
      type: 'warning',
      title: 'Bring this copy back?',
      message: `Go back to ${new Date(about.at).toLocaleString([], { dateStyle: 'long', timeStyle: 'short' })}?`,
      detail: `The copy is whole. It has ${about.conversations} ${about.conversations === 1 ? 'conversation' : 'conversations'}. It takes the place of everything in Milo now. Milo starts again. What is here now is put aside, and you can return to it in the same place.`,
      buttons: ['Keep what is here', 'Bring it back'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (answer.response !== 1) { dropRestore(data); return false; }
    try { readyToRestart(); } catch (e) { dropRestore(data); throw e; }
    approveRestore(data, about.at);
    await startAgain();
    return true;
  });
}
function restoreBefore() {
  return onlyOne(async () => {
    readyToRestart();
    const at = beforeRestore(app.getPath('userData'));
    if (!at) throw Error('Nothing from before a restore is there any more.');
    const answer = await dialog.showMessageBox(mainWindow!, {
      type: 'warning',
      title: 'Return to what was here before?',
      message: `Return to what was here until ${new Date(at).toLocaleString([], { dateStyle: 'long', timeStyle: 'short' })}?`,
      detail: 'Milo starts again. What is here now is put aside instead, so you can change your mind once more.',
      buttons: ['Keep what is here', 'Return to it'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (answer.response !== 1) return false;
    readyToRestart();
    undoRestore(app.getPath('userData'));
    await startAgain();
    return true;
  });
}
/** Before an update closes the window, it says so: otherwise Milo seems to have vanished. */
async function goodbye() {
  if (!installer || !mainWindow || mainWindow.isDestroyed() || windowHidden) return;
  push({ type: 'leaving' });
  await new Promise((done) => setTimeout(done, process.env.MILO_TEST_DATA ? 500 : 3500));
}
let hub: HubService;
let phone: PhoneService;
let home: HomeService;
let github: GitHubService;
let fontLibrary: FontLibrary;
let plugins: PluginService;
let packages: PluginPackages;
let media: MediaService;
let depth: Depth;
/** What Milo's media tools can do changed: the Plugins page and plans that wait for a yes show it. */
async function mediaChanged<T>(work: Promise<T>) {
  const done = await work;
  await auto?.pluginReady(MEDIA).catch(() => {});
  return done;
}
/** A download began or ended, or an agent asks for one. */
function mediaMoved() {
  push({ type: 'media' });
  void mediaChanged(Promise.resolve());
}
let conversationProjects: ConversationProjects;
let folders: ChatFolders;
let incognito: Incognito;
let guide: Guide | undefined;
let postPictures: PostPictures | undefined;
/** Any connected free service may see the pictures of a public post: they are public already. */
const postLooker = () => new PostPictures({
  get: getPublic,
  words: (pictures, until) => attachments.wordsIn(pictures, until),
  see: async (files, signal) => {
    if (!freeServices().services.some((s) => s.models > 0 && !s.rests)) throw Error('No free service is there.');
    const id = guideRoom(repository, conversationProjects, join(app.getPath('userData'), 'guide'));
    try {
      return (await auto.think(id, { installs: false, free: true, openCode: true, share: true, picker: 'milo', agents: 1, quick: true }, 'Pictures of a public post', lookRequest(files.length), seenSchema, wrongLook(files.length), signal, files)).pictures;
    } finally {
      void removeChat(id, false).catch(() => {});
    }
  },
});
/** The answer if it is there in time, otherwise nothing. */
const soon = <T,>(work: Promise<T>, ms: number) => Promise.race([work.catch(() => null), new Promise<null>((done) => setTimeout(done, ms, null))]);
let sharing: ShareService | undefined;
let pages: PageService | undefined;
/** Looked for once: a Blender that is added later is found after a restart. */
let blenderAt: { program: string | null } | null = null;
let tells: Tells;
let antigravityCredentials: AntigravityCredentials;
const toolLaunches = new ToolLaunches();
const setupTerminals=new Map<string,Set<string>>();
/** The running interactive Antigravity CLI tab per workspace, so repeated requests focus it. */
const antigravityTabs = new Map<string, { tabId: string; terminal: { id: string; pid: number; cwd: string } }>();
const keyTerminals=new Map<string,string>();
function closeProfileTerminals(profileId:string,except?:string){for(const id of setupTerminals.get(profileId)||[]){if(id===except)continue;try{terminals.close(id);}catch{}setupTerminals.get(profileId)?.delete(id);}}
let applicationLogs: ApplicationLogs;
let attachments: AttachmentService;
const terminals = new TerminalService();
const preview = new BrowserPreview(() => mainWindow, {
  open: (url,id) => openApplicationUrl(url,{id,fromBrowser:true}),
  openTab: url => openApplicationUrl(url,{fromBrowser:true}),
  read: () => repository.setting('browser.tabs', []),
  save: tabs => repository.saveSetting('browser.tabs',tabs),
  restore: () => repository.preferences().browserRestore !== false,
  initialZoom: () => repository.preferences().browserZoom || 1,
  // Tests stay off the network.
  home: () => (process.env.MILO_TEST_DATA ? '' : BROWSER_HOME),
});
async function openApplicationUrl(value: string, options: {id?:string;fromBrowser?:boolean;external?:boolean} = {}) {
  const route = applicationURL(value, options.fromBrowser);
  const external = options.external || route.kind==='authentication' || (!options.fromBrowser && repository.preferences().browserLinks==='external');
  const insecure = route.kind==='insecure' && !preview.httpApproved(options.id,route.url);
  if (route.kind==='authentication' || insecure) {
    const choice = await dialog.showMessageBox(mainWindow!, {
      type:'question',title:route.kind==='authentication'?'Continue authentication?':'Open unencrypted page?',
      message:route.kind==='authentication'?'This sign-in page opens in your normal browser.':'This HTTP connection is not encrypted.',
      detail:route.url,buttons:['Cancel',external?'Open system browser':'Open in Milo'],defaultId:0,cancelId:0,
    });
    if(choice.response!==1)return false;
  }
  if (external) { await shell.openExternal(externalURL(route.url)); return true; }
  const id = options.id || preview.create(false).id;
  try {
    preview.navigate(id,route.url);
    if(!options.id)toolLaunches.add({id,kind:'browser',title:'Browser'});
    return true;
  } catch(error) {if(!options.id)preview.closeTab(id);throw error;}
}
let dirtyFiles = 0;
/** Made late: a test chooses the folder first. */
let unsaved: UnsavedStore | undefined;
const unsavedText = () => (unsaved ??= new UnsavedStore(path.join(app.getPath('userData'), 'unsaved-text.json')));
/** The user gave up what was not saved. */
const nothingUnsaved = () => {
  dirtyFiles = 0;
  unsavedText().drop();
};
let approvedClose = false;
let shutdownFinished = false;
let shutdownStarted = false;
async function agentDispatch(operation: Operation, input: any) {
  switch (operation) {
    case 'agent.interfaceMode':
      return agents.interfaceMode(input.workspaceId, input.id, input.mode);
    case 'agent.audit':
      return agents.audit(input.workspaceId);
    case 'agent.verifyBatch':
      return agents.verifyBatch(input);
    case 'agent.models': {
      const found = agents.searchModels(input);
      const rests = new FreeRests(repository);
      return { ...found, items: found.items.map((m) => ({ ...m, rests: m.free ? rests.until(`${m.providerId}/${m.id}`) : null })) };
    }
    case 'agent.favorite':
      return agents.favorite(input.workspaceId, input.providerId, input.modelId, input.favorite);
    case 'agent.refresh':
      return agents.refresh(input.workspaceId, input.broader, input.requested);
    case 'agent.configure':
      return agents.configure(input);
    case 'agent.connectKey':
      return agents.connectKey(input.workspaceId, input.providerId, input.key, input.fields).then(async (done) => {
        await keyDates.connected(input.providerId, input.key, input.fields?.accountId);
        return done;
      });
    case 'agent.oauth':
      return agents.oauth(input, async (url) => void (await shell.openExternal(url)));
    case 'agent.auth':
      return agents.authenticate(input.workspaceId, input.providerId, input.action);
    case 'agent.test.cancel':
      return agents.cancelConnectionTest(input.workspaceId);
    case 'agent.test':
      return agents.testConnection(input);
    case 'agent.detect':
      return agents.detect();
    case 'agent.place': return openCodePlace(input.chatId, input.quiet, input.first);
    case 'agent.connect': {
      const connected = await agents.connect(input.workspaceId);
      freeWatch.seen(connected.catalogue.models);
      return connected;
    }
    case 'agent.disconnect':
      return agents.disconnect();
    case 'agent.state':
      workspace.root(input.workspaceId);
      return input.afterRevision === agents.version ? null : agents.snapshot(input.workspaceId);
    case 'agent.create':
      if (input.chatId && antigravity.runtime(input.chatId) !== 'opencode') throw Error('This conversation belongs to Antigravity. Start a new OpenCode chat.');
      // The first prompt is kept even when starting fails, so a retry does not lose it.
      if (input.chatId && input.firstPrompt)
        repository.submitDraft(input.chatId, input.firstPrompt, true, {
          providerId: input.providerId,
          modelId: input.modelId,
          agentId: input.agentId,
          variantId: input.variantId || null,
        });
      if (input.chatId) {
        // OpenCode runs in the folder open in the tools: it must be this conversation's project (v0.10.6).
        let open: string | null = null;
        try {
          open = workspace.root(input.workspaceId);
        } catch {
          /* OpenCode reports the missing folder itself */
        }
        const p = conversationProjects.get(input.chatId);
        if (p.kind === 'none' && p.source === 'explicit')
          throw Error('OpenCode works inside a project folder. Choose a project for this conversation, or use Codex, Claude Code or Cursor without a project.');
        if (open && p.kind === 'folder' && p.path.toLowerCase() !== open.toLowerCase())
          throw Error(`OpenCode works in the folder open in the tools (${open}), but this conversation’s project is ${p.name}. Choose “Show in tools” in the project picker first.`);
        if (open && p.kind === 'none') conversationProjects.set(input.chatId, { kind: 'path', path: open });
      }
      return agents.create(input);
    case 'agent.resume':
      return agents.resume(input.workspaceId, input.id);
    case 'agent.prompt': {
      // One work-mode writer per folder, across runtimes (OpenCode's lease ends when its turn does).
      const chatId = agents.sessionChat(input.id);
      const key = ProjectIntelService.key(workspace.root(input.workspaceId));
      const fresh = Boolean(chatId) && leases.holder(key)?.chatId !== chatId;
      if (chatId) {
        const claim = leases.acquire(key, chatId, 'opencode', { persist: false, workspaceId: input.workspaceId });
        if (!claim.ok) throw Error(claim.reason);
      }
      try {
        return await agents.prompt(input.workspaceId, input.id, input.text, input.configuration, input.attachments);
      } catch (error) {
        if (fresh && chatId) leases.release(key, chatId);
        throw error;
      }
    }
    case 'agent.stop':
      return agents.stop(input.workspaceId, input.id);
    case 'agent.permission':
      return agents.permission(input.workspaceId, input.id, input.requestId, input.decision);
  }
}
async function discardChanges(paths: string[]) {
  if (!paths.length) return true;
  const result = await dialog.showMessageBox(mainWindow!, {
    type: 'warning',
    title: 'Discard unsaved changes?',
    message: 'Discard unsaved file changes?',
    detail: paths.join('\n'),
    buttons: ['Keep editing', 'Discard changes'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  return result.response === 1;
}
async function workspaceDispatch(operation: Operation, input: any): Promise<unknown> {
  const id = input?.workspaceId;
  switch (operation) {
    case 'workspace.state':
      return workspace.snapshot();
    case 'workspace.open': {
      if (agents.running)
        throw new Error('Stop the active OpenCode task before switching workspaces.');
      if (dirtyFiles || terminals.count) {
        const result = await dialog.showMessageBox(mainWindow!, {
          type: 'warning',
          title: 'Switch workspace?',
          message: 'Switch workspace and close its terminals?',
          detail: `${dirtyFiles} unsaved file(s). Discard unsaved changes and stop active shell processes only if you are ready.`,
          buttons: ['Keep workspace', 'Switch workspace'],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        });
        if (result.response !== 1) return null;
      }
      let state;
      if (input.recentId) {
        await agents.disconnect();
        state = workspace.reopen(input.recentId);
      } else {
        const chosen = await dialog.showOpenDialog(mainWindow!, {
          title: 'Open development workspace',
          properties: ['openDirectory', 'dontAddToRecent'],
        });
        if (chosen.canceled || !chosen.filePaths[0]) return null;
        await agents.disconnect();
        state = workspace.select(chosen.filePaths[0]);
      }
      nothingUnsaved();
      terminals.closeAll();
      return state;
    }
    case 'workspace.tabs':
      return workspace.tabs(id, input.tabs, input.activeFile);
    case 'workspace.list':
      return workspace.list(id, input.path, input.showIgnored);
    case 'workspace.read':
      return workspace.read(id, input.path);
    case 'workspace.image':
      return workspace.image(id, input.path);
    case 'workspace.inspect':
      return workspace.inspect(id, input.paths);
    case 'workspace.write':
      return workspace.write(id, input.path, input.content, input.revision);
    case 'workspace.saveAs': {
      const root = workspace.root(id);
      const chosen = await dialog.showSaveDialog(mainWindow!, {
        title: 'Save a new copy inside this workspace',
        defaultPath: path.join(root, input.path),
        properties: ['showOverwriteConfirmation', 'dontAddToRecent'],
      });
      if (chosen.canceled || !chosen.filePath) return null;
      const relative = path.relative(root, chosen.filePath).split(path.sep).join('/');
      return workspace.saveAs(id, input.path, relative, input.content);
    }
    case 'workspace.create':
      return workspace.create(id, input.parent, input.name, input.kind);
    case 'workspace.rename':
      return workspace.rename(id, input.path, input.name);
    case 'workspace.delete': {
      await workspace.resolve(id, input.path);
      const result = await dialog.showMessageBox(mainWindow!, {
        type: 'warning',
        title: 'Move to Recycle Bin?',
        message: `Move “${input.path}” to the Recycle Bin?`,
        detail:
          'This changes the actual workspace filesystem, including the contents of a selected folder.',
        buttons: ['Keep', 'Move to Recycle Bin'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      return result.response === 1
        ? workspace.delete(id, input.path, (p) => shell.trashItem(p))
        : false;
    }
    case 'workspace.discard':
      return discardChanges(input.paths);
    case 'workspace.unsaved':
      if (input.files) unsavedText().keep(id, input.files);
      return input.files ? [] : unsavedText().of(id);
    case 'workspace.dirty':
      dirtyFiles = input.count;
      return true;
    case 'workspace.gitDiff':
      return workspace.gitDiff(id, input.path);
    case 'workspace.git':
      return workspace.git(id);
    case 'terminal.start': {
      const cwd = await workspace.resolve(id, input.cwd);
      return terminals.start(cwd, input.cols, input.rows);
    }
    case 'terminal.read':
      return terminals.read(input.id, input.cursor);
    case 'terminal.input':
      return terminals.input(input.id, input.data);
    case 'terminal.resize':
      return terminals.resize(input.id, input.cols, input.rows);
    case 'terminal.close':
      return terminals.close(input.id);
  }
}
const directoryGrants = new Map<string, { path: string; at: number }>();
const devURL = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined;
const rendererRoot = join(here, '../renderer');

function shortcut(action: 'search' | 'new-chat' | 'home' | 'settings' | 'side-chat' | 'workspace-hub') {
  mainWindow?.webContents.send('milo:shortcut', action);
}
function changeZoom(action: 'in' | 'out' | 'reset') {
  const steps: readonly number[] = zoomSteps;
  const current = repository.preferences().zoomFactor || 1;
  const index = steps.reduce((best, step, i) => (Math.abs(step - current) < Math.abs(steps[best] - current) ? i : best), 0);
  const value =
    action === 'reset'
      ? 1
      : steps[Math.max(0, Math.min(steps.length - 1, index + (action === 'in' ? 1 : -1)))];
  repository.updatePreferences({ zoomFactor: value });
  mainWindow?.webContents.setZoomFactor(value);
  mainWindow?.webContents.send('milo:shortcut', 'preferences');
  return value;
}
function saveWindow() {
  if (!mainWindow || mainWindow.isDestroyed() || !repository) return;
  const bounds =
    mainWindow.isMaximized() || mainWindow.isMinimized()
      ? mainWindow.getNormalBounds()
      : mainWindow.getBounds();
  repository.saveSetting('window', { ...bounds, maximized: mainWindow.isMaximized() });
}
/** A conversation's project as the renderer shows it: plus the folder open in the tools and a scope key. */
function projectView(chatId: string) {
  const p = conversationProjects.get(chatId);
  const own = p.kind === 'none' ? repository.chat(chatId).chat.projectId : null;
  const linked = own ? repository.snapshot().projects.find((x) => x.id === own)?.name || null : null;
  return { ...p, toolsPath: conversationProjects.toolsPath(), key: projectKey(p), linked };
}
/** An image inside `root` (after resolving links), for display only. */
async function readImageIn(root: string, requested: string) {
  const types: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp' };
  const base = await realpath(root);
  const absolute = isAbsolute(requested) ? normalize(requested) : resolve(base, requested);
  const mime = types[extname(absolute).toLowerCase()];
  if (!mime) throw new Error('Milo shows PNG, JPEG, GIF, WebP and BMP images only.');
  const real = await realpath(absolute).catch(() => {
    throw new Error('Image not found in this conversation’s folder.');
  });
  const rel = relative(base, real);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('This image is outside this conversation’s folder, so Milo does not open it.');
  const info = await stat(real);
  if (!info.isFile()) throw new Error('Not a file.');
  if (info.size > 12 * 1024 * 1024) throw new Error(`This image is ${(info.size / 1048576).toFixed(1)} MiB; Milo shows images up to 12 MiB.`);
  const data = await readFile(real);
  return { path: rel.split(sep).join('/'), mime, dataUrl: `data:${mime};base64,${data.toString('base64')}`, bytes: data.length };
}
/** The tools' workspace ID when it is the conversation's own project (else none). */
function sideWorkspace(chatId: string) {
  const p = conversationProjects.get(chatId);
  if (p.kind !== 'folder') return undefined;
  const s = workspace.snapshot();
  const open = s.recent.find((w) => w.id === s.activeId);
  return open && open.path.toLowerCase() === p.path.toLowerCase() ? open.id : undefined;
}
/** Where a new project's folder goes unless the user picks another place. */
function newProjectLocation() {
  const last = repository.setting<string>('projects.location', '');
  return last && existsSync(last) ? last : ownFolders();
}
/** Where Milo makes a folder for a conversation that needs one while the user chose none: always the same place. */
const ownFolders = () => join(process.env.MILO_TEST_DATA ? join(process.env.MILO_TEST_DATA, 'Documents') : app.getPath('documents'), 'Milo Projects');
function takeDirectory(token?: string): string | undefined {
  if (!token) return undefined;
  const grant = directoryGrants.get(token);
  if (!grant || Date.now() - grant.at > 600000)
    throw new Error('Directory selection expired. Choose the directory again.');
  directoryGrants.delete(token);
  return selectedDirectory(grant.path);
}
/** Another folder can be opened in the tools without anything being lost there. */
const toolsFree = () => !agents.running && !dirtyFiles && !terminals.count;
/**
 * Opens a conversation's folder in the shared tools, where OpenCode works. False: the user kept the one that is open.
 * `quiet`: nobody is asked, so a folder with unsaved files, a terminal or a working agent stays.
 */
async function showInTools(p: Extract<ConversationProject, { kind: 'folder' }>, quiet = false): Promise<boolean> {
  if (!p.available) throw new Error(p.error);
  const open = workspace.snapshot();
  if (open.recent.some((w) => w.id === open.activeId && w.path.toLowerCase() === p.path.toLowerCase())) return true;
  if (quiet && !toolsFree()) return false;
  if (agents.running) throw new Error('Stop the active OpenCode task before switching the folder open in the tools.');
  if (dirtyFiles || terminals.count) {
    const result = await dialog.showMessageBox(mainWindow!, {
      type: 'warning',
      title: 'Open in the tools?',
      message: `Open ${p.name} in the files, editor and terminals?`,
      detail: `${dirtyFiles} unsaved file(s) and ${terminals.count} terminal(s) in the folder open now. Unsaved changes are discarded and shells stop. Conversations keep their own projects.`,
      buttons: ['Keep the open folder', `Open ${p.name}`],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (result.response !== 1) return false;
  }
  await agents.disconnect();
  workspace.select(p.path);
  nothingUnsaved();
  terminals.closeAll();
  return true;
}
/** A copy of a project is about to be removed. The tools let go of it when nothing there would be lost. */
async function leaveCopy(folder: string) {
  const s = workspace.snapshot();
  const open = s.recent.find((w) => w.id === s.activeId);
  if (open?.path.toLowerCase() === folder.toLowerCase()) {
    if (!toolsFree()) return;
    await agents.disconnect();
  }
  workspace.forget(folder);
}
/**
 * A folder open in the tools that OpenCode may use for this conversation: its project, the one that is open anyway, or
 * one that Milo makes. Null: the user kept another folder open.
 * `first`: the message that starts OpenCode here. In Chat "No project" then means what it says: the chat gets a folder
 * of its own and does not move into whichever one is open. Without it somebody only looks at the models.
 */
async function openCodePlace(chatId: string, quiet = false, first?: string): Promise<string | null> {
  const p = conversationProjects.get(chatId);
  const { activeId } = workspace.snapshot();
  if (p.kind === 'none' && p.source === 'default' && activeId && first === undefined) return activeId;
  const project = conversationProjects.place(chatId, repository.chat(chatId).interfaceMode === 'work' ? 'work' : 'chat', first ? conversationTitle(first) : '');
  if (project.kind !== 'folder' || !(await showInTools(project, quiet))) return null;
  return workspace.snapshot().activeId;
}
/** OpenCode works in the folder that is open in the tools: null when this conversation's project is another one. */
function openCodeHere(chatId: string) {
  const p = conversationProjects.get(chatId);
  const open = workspace.snapshot();
  const workspaceId = open.activeId && open.recent.some((w) => w.id === open.activeId && (p.kind !== 'folder' || sameDirectory(w.path, p.path))) ? open.activeId : null;
  return workspaceId ? { workspaceId, snapshot: agents.snapshot(workspaceId, chatId) } : null;
}
/** Milo on the phone: what it may see and do is listed in phone/desk.ts. */
function createPhone() {
  const store = { get: <T,>(key: string, fallback: T) => repository.setting<T>(key, fallback), set: (key: string, value: unknown) => repository.saveSetting(key, value) };
  let telling: ReturnType<typeof setTimeout> | undefined;
  const desk = new PhoneDesk({
    desktop: dispatch as ConstructorParameters<typeof PhoneDesk>[0]['desktop'],
    listen: () => voice.start('phone'),
    moved: (chatId) => push({ type: 'limits', chatId, moved: true }),
    chat: (id) => repository.chat(id),
    accounts: () => accountHub.snapshot().accounts,
    setting: store,
    openCode: openCodeHere,
    toolsFree,
    typeCode: (route, code) => {
      const tab = cliTabs.get(`claude-code-login:${route}`);
      if (!tab || !terminals.isRunning(tab.terminal.id)) throw Error('This sign-in is no longer running. Start it again.');
      terminals.input(tab.terminal.id, `${code}\r`);
    },
    codexCode: (route, begin) => cliRuntimes.codeLogin(route, begin),
    pushes: () => ({ ...pushed }),
    // Only the window: a phone knows what it changed itself.
    managed: () => void (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents.send('milo:push', { type: 'settings' } satisfies Push)),
    routines: () => tells.forPhone(routines?.forPhone() || { news: [], asks: [], due: [] }),
    working: () => {
      const { chats } = repository.snapshot();
      const listed = new Map(chats.map((c) => [c.id, c]));
      const own: PhoneWork[] = cliRuntimes.activeRuns().flatMap((r) => {
        const chat = listed.get(r.chatId);
        if (!chat || !(r.running || r.approvals || r.questions)) return [];
        const asks = r.approvals ? 'Waits for your approval' : r.questions ? 'Waits for your answer' : '';
        return [{ chatId: r.chatId, title: chat.title, kind: chat.kind, runtime: r.runtime, who: runtimeLabel[r.runtime], doing: asks || (r.current ? plainly(r.current).words : 'Thinking'), state: asks ? 'asks' as const : 'working' as const, startedAt: r.startedAt }];
      });
      const oc = agents.activeTurn();
      const chat = oc && listed.get(oc.chatId);
      if (oc && chat) own.push({ chatId: chat.id, title: chat.title, kind: chat.kind, runtime: 'opencode', who: 'OpenCode', doing: oc.state === 'permission' ? 'Waits for your approval' : 'Working', state: oc.state === 'permission' ? 'asks' : 'working', startedAt: null });
      const projects = repository.setting<string[]>('auto.runs', []).flatMap((id) => (listed.has(id) ? autoWork(id, listed.get(id)!.title, auto.view(id)) || [] : []));
      return [...projects, ...own].sort((a, b) => Number(b.state === 'asks') - Number(a.state === 'asks'));
    },
    forget: (id) => removeChat(id, false),
    attach: (id, files) => attachments.take(id, files),
    changed: () => {
      clearTimeout(telling);
      telling = setTimeout(() => mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents.send('milo:changed'), 150);
    },
  });
  const test = process.env.MILO_TEST_DATA;
  return new PhoneService({
    desk, store,
    file: join(app.getPath('userData'), 'credentials', 'phone.key'),
    // Tests also run where Windows' own protection does not exist.
    protect: test && process.platform !== 'win32' ? { seal: async (t) => Buffer.from(t), open: async (b) => b.toString('utf8') } : { seal: encryptWindowsSecret, open: decryptWindowsSecret },
    host: test ? 'Test computer' : hostname(),
    version: app.getVersion(),
    relay: (test && process.env.MILO_TEST_RELAY) || MILO_RELAY,
    ...(test ? { port: 0 } : {}),
    ...(process.env.MILO_TEST_DATA ? (process.env.MILO_TEST_NETWORK ? { windows: async () => JSON.parse(process.env.MILO_TEST_NETWORK!) } : {}) : process.platform === 'win32' ? { windows: lookAtWindows } : {}),
    asked: (name) => notify('always', 'Add this phone to Milo?', `${name} wants to connect. Compare the number in Settings, Phone.`),
    moved: stayAwake,
  });
}
function createSharing() {
  const test = Boolean(process.env.MILO_TEST_DATA);
  const store = { get: <T>(key: string, fallback: T) => repository.setting(key, fallback), set: (key: string, value: unknown) => repository.saveSetting(key, value) };
  return new ShareService({
    store,
    file: join(app.getPath('userData'), 'credentials', 'share.key'),
    protect: test && process.platform !== 'win32' ? { seal: async (t) => Buffer.from(t), open: async (b) => b.toString('utf8') } : { seal: encryptWindowsSecret, open: decryptWindowsSecret },
    folder: join(app.getPath('userData'), 'shared'),
    chat: (id) => {
      try {
        const { chat, messages } = repository.chat(id);
        return { title: chat.title, updatedAt: chat.updatedAt, messages, folder: ((p) => (p.kind === 'folder' ? p.path : null))(conversationProjects.get(id)) };
      } catch {
        return null;
      }
    },
    group: (kind, id) => repository.chatsIn(kind, id),
    refuse: (id) => (repository.isIncognito(id) ? 'An incognito chat is not shared.' : SideChatService.isSide(repository, id) ? 'A side chat is not shared.' : null),
    clean: (text) => redactSecrets(text, (s) => antigravityCredentials.redact(s)).text,
    label: (runtime) => (runtime?.startsWith('milo:') ? 'Milo' : runtimeLabel[runtime as CliRuntimeId] || (runtime === 'antigravity' ? 'Antigravity' : 'OpenCode')),
    original: (id) => attachments.original(id),
    own: new OwnBoxes(join(app.getPath('userData'), 'shared', 'own'), { get: () => store.get('share.port', 0), set: (port) => store.set('share.port', port) }),
    hub: { me: () => github.hub.me(), call: (path, init) => github.hub.call(path, init) },
    begin: async (title, file, text) => {
      const { id } = repository.createChat(title);
      // What other people wrote goes to no free service that learns from it.
      repository.saveSetting(`chat.fromShare/${id}`, true);
      await attachments.shared(id, file, text);
      return id;
    },
    relay: () => repository.setting('phone.relay', '') || (test && process.env.MILO_TEST_RELAY) || MILO_RELAY,
    changed: () => push({ type: 'share' }),
    asked: (name, title) => notify('always', `Let ${name} read a chat?`, `“${title}”. Compare the number in the chat’s menu, Collaborators.`),
  });
}
/** A shared chat as the user sees it in the browser before others do. It is deleted when Milo starts again. */
const lookAt = () => join(app.getPath('userData'), 'shared', 'look.html');
function createPages(from: ShareService) {
  return new PageService({
    store: { get: (key, fallback) => repository.setting(key, fallback), set: (key, value) => repository.saveSetting(key, value) },
    ...from.forPages,
    original: (id) => attachments.original(id),
    picture: (bytes) => (pictureType(bytes) || '') as never,
    view: async () => (await import('../../relay/src/page.html?raw')).default,
    changed: () => push({ type: 'share' }),
  });
}
/** Deletes a conversation and everything that belongs to it. `learnedToo`: also what the memory took from it. */
async function removeIncognito(id: string) {
  const files = [
    ...repository.chat(id).messages.flatMap((m) => m.contextRefs as unknown[]),
    ...repository.setting<unknown[]>(`attachments.draft/${id}`, []),
    ...repository.incognitoChildren(id).flatMap((c) => repository.chat(c).messages.flatMap((m) => m.contextRefs as unknown[])),
  ].flatMap((r) => (typeof (r as { id?: unknown })?.id === 'string' ? [(r as { id: string }).id] : []));
  // OpenCode deletes its session while it is still connected.
  for (const remote of repository.openCodeSessions(id)) await agents?.eraseSession(remote).catch(() => {});
  await cliRuntimes.stop(id, 'You closed this incognito chat.').catch(() => {});
  for (let i = 0; i < 40 && cliRuntimes.activeRuns().some((r) => r.running && r.chatId === id); i++) await new Promise((r) => setTimeout(r, 100));
  await conversationProjects.erase(id).catch(() => {});
  await removeChat(id, true);
  await attachments?.erase(files).catch((e: Error) => console.warn('Milo:', e.message));
}
async function removeChat(id: string, learnedToo: boolean) {
  // Its side conversations go with it; a side conversation is unlinked from its parent.
  for (const child of [...sideChats.childrenOf(id), ...(await auto.forget(id)), ...(await team.forget(id))]) {
    await cliRuntimes.stop(child).catch(() => {});
    sideChats.forget(child);
    try {
      nextMessages.forget(child);
      repository.removeChat(child);
      await records.remove(child);
    } catch {}
  }
  sideChats.forget(id);
  chatSkills.forget(id);
  await agents.forgetChat(id);
  antigravity.forget(id);
  nextMessages.forget(id);
  workLimits.forget(id);
  await records.remove(id).catch(() => {});
  notebook.forget(id);
  vault.drop(id);
  // Other conversations' copies of the notes hold those of this one.
  await records.dropAll('notebook', repository);
  const removed = repository.removeChat(id);
  folders.forget(id);
  // A chat that is gone here does not stay online.
  await sharing?.forget(id).catch(() => {});
  await pages?.forget(id).catch(() => {});
  if (learnedToo) {
    memory.forgetFrom(id);
    await memory.revoke();
  }
  return removed;
}
/** A message that waited goes the same way as one that the user sends now. */
async function sendWaiting(chatId: string, message: { text: string; workspaceId?: string; attachments: string[] }) {
  const runtime = antigravity.runtime(chatId);
  if (runtime === 'opencode') {
    const session = agents.sessionFor(chatId);
    if (!session) throw Error('OpenCode is not connected to this conversation. Open it and send the message again.');
    const { providerId, modelId, agentId, variantId } = session;
    if (!(await dispatch('agent.prompt', { workspaceId: session.workspaceId, id: session.id, text: message.text, attachments: message.attachments, configuration: { providerId, modelId, agentId, variantId } })))
      throw Error(agents.sessionFor(chatId)?.error || 'OpenCode did not take the message.');
    return;
  }
  if (runtime === 'antigravity') throw Error('Antigravity cannot take messages from Milo.');
  const open = workspace.snapshot();
  const workspaceId = open.recent.some((w) => w.id === message.workspaceId) ? message.workspaceId : open.activeId || undefined;
  if (SideChatService.isSide(repository, chatId)) await sideChats.prepare(chatId, sideWorkspace(chatId));
  await dispatch('cliRuntime.send', { runtime, chatId, workspaceId, text: message.text, attachments: message.attachments });
}
/** The folder a request about Git is for: a conversation's own project, or the folder open in the tools. */
function githubFolder(target: GitHubTarget, writes = false) {
  const project = target.chatId ? conversationProjects.get(target.chatId) : null;
  if (project && project.kind !== 'folder') throw Error('This conversation has no project. Choose one first.');
  if (project && !project.available) throw Error(project.error);
  const root = project ? project.path : workspace.root(target.workspaceId || '');
  // A half-finished change of an agent is not what the user wants to save.
  const milo = writes && repository.setting<string[]>('auto.runs', []).some((id) => {
    const p = auto.run(id)?.status === 'working' ? conversationProjects.get(id) : null;
    return p?.kind === 'folder' && p.path.toLowerCase() === root.toLowerCase();
  });
  if (milo || (writes && leases.holder(ProjectIntelService.key(root)))) throw Error('An agent is working in this project. Wait until it is done, or stop it first.');
  return root;
}
async function dispatch(operation: Operation, input: any) {
  if (['agent.prompt', 'cliRuntime.send', 'message.save', 'auto.start', 'auto.say', 'team.start', 'next.add'].includes(operation)) attachments.ready();
  if(operation==='recovery.prepare')return recovery.prepare(input.workspaceId,input.chatId);
  if(operation==='recovery.accept')return recovery.accept(input.id,input.runtime,input.profileId,input.approved);
  if(operation==='antigravity.install') {
    if(input.action==='cancel'){nativeInstaller.cancel();return nativeInstaller.snapshot();}
    if(input.action==='state')return nativeInstaller.snapshot();
    return antigravitySetup.requestInstallation();
  }
  if(operation.startsWith('connections.')) {
    switch(operation) {
      case 'connections.list': return connectionProfiles.list();
      case 'connections.add': return connectionProfiles.add(input.name, input.authentication);
      case 'connections.saveKey':
        if (connectionProfiles.get(input.id).authentication === 'oauth-business')
          throw Error('Gemini Enterprise connections use Google sign-in, not an API key.');
        await antigravityCredentials.saveKey(input.id, input.key);
        return true;
      case 'connections.update': return connectionProfiles.update(input.id,input);
      case 'connections.current': return antigravity.profileId(input.chatId);
      case 'connections.bind': return antigravity.bind(input.chatId,input.profileId);
      case 'connections.remove': {
        connectionProfiles.get(input.id);
        const answer=await dialog.showMessageBox(mainWindow!,{type:'question',title:'Remove connection?',message:'Remove this connection and its Milo-managed key?',detail:'Existing chats, native session references and project files are preserved. Bound sessions will require this connection; use a reviewed handoff to continue elsewhere.',buttons:['Keep connection','Remove connection'],defaultId:0,cancelId:0});
        if(answer.response!==1)return false;
        antigravity.disconnectProfile(input.id);closeProfileTerminals(input.id);await antigravityCredentials.remove(input.id);return connectionProfiles.remove(input.id);
      }
    }
  }
  if (operation.startsWith('page.')) {
    const p = pages!;
    switch (operation) {
      case 'page.view': return p.view();
      case 'page.start': return p.share(input.chatId, input.files);
      case 'page.update': return p.update(input.page, input.files);
      case 'page.stop': return p.stop(input.page, input.anyway);
      case 'page.file': {
        const { title, html } = await p.file(input.chatId, input.files);
        const name = title.replace(/[\p{C}<>:"/\\|?*]+/gu, ' ').trim().replace(/[. ]+$/, '').slice(0, 80) || 'Chat';
        const target = await dialog.showSaveDialog(mainWindow!, { title: 'Save the chat as a file', defaultPath: join(app.getPath('downloads'), `${name}.html`), filters: [{ name: 'Web page', extensions: ['html'] }], properties: ['showOverwriteConfirmation'] });
        if (target.canceled || !target.filePath) return false;
        await writeFile(target.filePath, html);
        return true;
      }
      case 'page.look': {
        const { html } = await p.file(input.chatId, input.files);
        await mkdir(join(lookAt(), '..'), { recursive: true });
        await writeFile(lookAt(), html);
        const wrong = process.env.MILO_TEST_DATA ? '' : await shell.openPath(lookAt());
        if (wrong) throw Error(wrong);
        return true;
      }
    }
  }
  if (operation.startsWith('share.')) {
    const s = sharing!;
    switch (operation) {
      case 'share.view': return s.view();
      case 'share.set': return s.set(input);
      case 'share.preview': return s.preview(input.chatId, input.group);
      case 'share.start': return s.share(input.chatId, input.files, input.way, input.group && { kind: input.group, out: input.out || [] }, input.login);
      case 'share.room': return s.room(input.box, input.chatId, input.on);
      case 'share.files': return s.files(input.chatId, input.on);
      case 'share.picture': return s.picture(input.box, input.place, input.file);
      case 'share.save': {
        const { name } = await s.fileOf(input.box, input.place, input.file);
        const target = await dialog.showSaveDialog(mainWindow!, { title: 'Save a file of a shared chat', defaultPath: join(app.getPath('downloads'), name), properties: ['showOverwriteConfirmation'] });
        if (target.canceled || !target.filePath) return false;
        await s.save(input.box, input.place, input.file, target.filePath);
        return true;
      }
      case 'share.invite': return s.invite(input.box, input.login);
      case 'share.left': return s.forgetLeft(input.url);
      case 'share.uninvite': return s.uninvite(input.box, input.token);
      case 'share.decide': return s.decide(input.box, input.token, input.yes);
      case 'share.remove': return s.remove(input.box, input.key);
      case 'share.stop': return s.stop(input.box, input.anyway);
      case 'share.join': return s.join(input.link);
      case 'share.read': return s.read(input.box);
      case 'share.leave': return s.leave(input.box);
      case 'share.branch': return s.branch(input.box, input.after, input.back);
      case 'share.unbranch': return s.unbranch(input.chatId);
    }
  }
  if (operation.startsWith('phone.')) {
    switch (operation) {
      case 'phone.view': return phone.view();
      case 'phone.deploy': {
        // Fixed destination. The user connects their own accounts in the system browser.
        const repo = RELEASES_PAGE.replace(/\/releases$/, '');
        await shell.openExternal(`https://deploy.workers.cloudflare.com/?url=${repo}/tree/main/relay`);
        return true;
      }
      case 'phone.configure': return phone.configure(input);
      case 'phone.invite': return phone.invite(input?.cancel);
      case 'phone.confirm': return phone.confirm(input.id, input.yes);
      case 'phone.remove': return phone.remove(input.id);
      case 'phone.windows': {
        if (process.platform !== 'win32') throw new Error('This page is part of Windows.');
        if (input.page === 'network') await shell.openExternal('ms-settings:network');
        else spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'control.exe'), ['/name', 'Microsoft.WindowsFirewall'], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
        return true;
      }
    }
  }
  if (operation.startsWith('telemetry.')) {
    switch (operation) {
      case 'telemetry.summary': return telemetry.summary(input);
      case 'telemetry.configure': return telemetry.configure(input);
      case 'telemetry.clear': {
        const answer = await dialog.showMessageBox(mainWindow!, { type: 'warning', title: 'Delete performance data?', message: 'Delete Milo’s local performance records?', detail: 'This removes execution and handoff metrics stored on this computer. Conversations and project files are not affected. This cannot be undone.', buttons: ['Keep', 'Delete'], defaultId: 0, cancelId: 0 });
        if (answer.response !== 1) return { removed: 0 };
        return telemetry.clear(input?.before);
      }
      case 'telemetry.export': return telemetry.export();
    }
  }
  if (operation.startsWith('intel.')) {
    switch (operation) {
      case 'intel.state': return projectIntel.state(input.workspaceId);
      case 'intel.refresh': await projectIntel.refresh(input.workspaceId); return projectIntel.state(input.workspaceId);
      case 'intel.forget': projectIntel.forget(input.workspaceId); return projectIntel.state(input.workspaceId);
      case 'intel.configure': return projectIntel.configure(input.enabled);
      case 'intel.note': projectIntel.note(input.workspaceId, input.action === 'add' ? { action: 'add', text: input.text } : { action: 'remove', id: input.id }); return projectIntel.state(input.workspaceId);
      case 'intel.exclude': projectIntel.exclude(input.workspaceId, input.factId, input.excluded); return projectIntel.state(input.workspaceId);
    }
  }
  if (operation.startsWith('jev.')) {
    switch (operation) {
      case 'jev.status': return jev.status();
      case 'jev.configure': return jev.configure(input.provider, input.model);
      case 'jev.saveKey': return jev.saveKey(input.key);
      case 'jev.removeKey': return jev.removeKey();
      case 'jev.picker': return jev.choose(input.picker);
      case 'jev.test': return jev.test();
      case 'jev.evaluate': return jev.evaluate(input);
      case 'jev.cancel': return jev.cancel(input.requestId);
      case 'jev.journal': return jev.journal(input);
    }
  }
  if (operation.startsWith('handoff.')) {
    switch (operation) {
      case 'handoff.prepare': return handoffs.prepare(input.chatId, input.workspaceId, input.runtime, input.options);
      case 'handoff.approve': return handoffs.approve(input.id, input.text);
      case 'handoff.cancel': return handoffs.cancel(input.id);
    }
  }
  if (operation === 'agents.version') {
    const agent = input.agent as VersionedAgent;
    const installed = async () => (agent === 'opencode' ? await agents.connection.inspect() : await cliRuntimes.detect(agent));
    const { version, installed: there } = await installed();
    if (there && input.action === 'again') {
      if (agent === 'opencode') await versions.ensure(agent, agents.connection.installation.executable, version, true);
      else await cliRuntimes.tryAgain(agent);
    }
    if (there && input.action === 'allow' && versions.view(agent, version).state === 'unfinished') {
      const name = `${agentName[agent]} ${version}`;
      const answer = await dialog.showMessageBox(mainWindow!, {
        type: 'warning', title: `Use ${name} anyway?`, message: `Use ${name} anyway?`,
        detail: 'Milo could not find out whether this version stays in the open folder and asks before it changes something. Milo still sends all its limits, but it cannot promise that this version keeps to them. This counts for this version only.',
        buttons: ['Cancel', 'Use it anyway'], defaultId: 0, cancelId: 0,
      });
      if (answer.response === 1) versions.allow(agent, version);
    }
    return versions.view(agent, there ? version : '');
  }
  if (operation.startsWith('cliRuntime.') || operation === 'accounts.status') {
    switch (operation) {
      case 'cliRuntime.status': return cliRuntimes.status(input.runtime, input.refresh, input.route);
      case 'cliRuntime.refreshModels': return cliRuntimes.refreshModels(input.runtime);
      case 'cliRuntime.favorite': return cliRuntimes.favorite(input.runtime, input.model, input.favorite);
      case 'cliRuntime.catalog': return cliRuntimes.catalog();
      case 'cliRuntime.offer': return cliRuntimes.offer(input.runtime, input.route);
      case 'accounts.status': {
        const refresh = input?.refresh as AccountRuntime | undefined;
        for (const runtime of ['codex', 'claude-code', 'cursor'] as CliRuntimeId[]) {
          // Without a refresh this only runs `--version` once; no app-server or sign-in check starts.
          if (refresh === runtime) {
            await cliRuntimes.status(runtime, true, input?.route || 'subscription');
            if (!input?.route && cliRuntimes.account(runtime, 'api-key').keyPresent) await cliRuntimes.status(runtime, true, 'api-key');
          } else await cliRuntimes.detect(runtime).catch(() => null);
          for (const status of cliRuntimes.accountStatuses()) accountHub.set(status);
        }
        accountHub.set(antigravityAccountStatus(antigravitySetup.snapshot()));
        return accountHub.snapshot();
      }
      case 'cliRuntime.state': return cliRuntimes.state(input.runtime, input.chatId);
      case 'cliRuntime.configure': return cliRuntimes.configure(input.runtime, input.chatId, input);
      case 'cliRuntime.send': {
        return cliRuntimes.send(input.runtime, input.chatId, input.workspaceId, input.text, input.attachments?.length ? async (can) => {
          const prepared = await attachments.forAgent(input.chatId, input.attachments, can);
          return { block: prepared.block, files: prepared.files, images: prepared.images, saved: (messageId) => attachments.sentWith(input.chatId, messageId, prepared.refs) };
        } : undefined);
      }
      case 'cliRuntime.stop': await cliRuntimes.stop(input.chatId); return cliRuntimes.state(input.runtime, input.chatId);
      case 'cliRuntime.approve': return cliRuntimes.approve(input.runtime, input.chatId, input.approvalId, input.decision);
      case 'cliRuntime.answer': return cliRuntimes.answer(input.runtime, input.chatId, input.questionId, input.answers);
      case 'cliRuntime.login': return input.cancel ? cliRuntimes.cancelLogin(input.route) : cliRuntimes.login(input.runtime, input.route, input.linkOnly);
      case 'cliRuntime.signInLink': {
        const route: CliRoute = input.route || 'subscription';
        // Claude Code prints its link a moment after its terminal opens.
        const claudeLink = () => {
          const tab = cliTabs.get(`${input.runtime === 'cursor' ? 'cursor' : 'claude-code'}-login:${route}`);
          if (!tab || !terminals.isRunning(tab.terminal.id)) throw Error('This sign-in is no longer running. Start it again.');
          return (input.runtime === 'cursor' ? cursorSignInLink : claudeSignInLink)(terminals.output(tab.terminal.id));
        };
        const link = await waitForLink(input.runtime === 'codex' ? () => cliRuntimes.signInLink(route) : claudeLink);
        await clipboard.writeText(link);
        return true;
      }
      case 'cliRuntime.accounts': {
        const runtime = input.runtime as CliRuntimeId;
        if (input.action === 'add') return cliRuntimes.addAccount(runtime, input.name);
        if (input.action === 'rename') return cliRuntimes.renameAccount(runtime, input.route, input.name);
        if (input.action === 'default') return cliRuntimes.setDefaultAccount(runtime, input.route);
        if (input.action === 'remove') {
          const name = runtimeLabel[runtime];
          const account = cliRuntimes.namedAccounts(runtime).find((a) => a.route === input.route);
          if (!account || account.main) return cliRuntimes.namedAccounts(runtime);
          const answer = await dialog.showMessageBox(mainWindow!, {
            type: 'warning', title: `Remove this ${name} account?`, message: `Remove “${account.name}” from Milo?`,
            detail: `Milo signs this account out and deletes its ${name} folder, including ${name}’s own session files for it. Your Milo conversations stay; the ones that used it ask you to choose another account. The account itself is not changed.`,
            buttons: ['Cancel', 'Remove account'], defaultId: 0, cancelId: 0,
          });
          if (answer.response === 1) return cliRuntimes.removeAccount(runtime, input.route, claudeLogout);
        }
        return cliRuntimes.namedAccounts(runtime);
      }
      case 'cliRuntime.logout': {
        const name = runtimeLabel[input.runtime as CliRuntimeId];
        const changing = input.intent === 'change-account';
        const extra = input.route && input.route !== 'subscription' ? cliRuntimes.namedAccounts(input.runtime).find((a) => a.route === input.route)?.name : null;
        const answer = await dialog.showMessageBox(mainWindow!, {
          type: 'warning',
          title: changing ? `Change the ${name} account?` : `Sign out of ${name}?`,
          message: extra ? `Sign out of the ${name} account “${extra}”?` : changing ? `Change the ${name} account?` : `Sign out of ${name}?`,
          detail: `${changing ? `Milo first signs out of ${name}, then opens its own sign-in so you can choose the other account. ` : ''}${extra ? 'Only this account in Milo is signed out; your other accounts stay signed in. Running conversations that use it are stopped;' : `This signs out ${name} for your whole Windows user, including outside Milo. Running ${name} conversations in Milo are stopped;`} their history stays. API-key connections are not changed.`,
          buttons: ['Cancel', changing ? 'Sign out and continue' : 'Sign out'], defaultId: 0, cancelId: 0,
        });
        if (answer.response !== 1) return (await cliRuntimes.status(input.runtime, false, input.route)).account;
        return cliRuntimes.logout(input.runtime, claudeLogout, input.intent || 'sign-out', input.route);
      }
      case 'cliRuntime.saveKey': return cliRuntimes.saveKey(input.runtime, input.key);
      case 'cliRuntime.removeKey': return cliRuntimes.removeKey(input.runtime);
      case 'cliRuntime.executable': {
        if (input.action === 'automatic') return cliRuntimes.setExecutable(input.runtime, null);
        const exe = input.runtime === 'codex' ? 'codex.exe' : input.runtime === 'cursor' ? 'cursor-agent.cmd' : 'claude.exe';
        const chosen = await dialog.showOpenDialog(mainWindow!, { title: `Choose ${exe}`, filters: [{ name: exe, extensions: [input.runtime === 'cursor' ? 'cmd' : 'exe'] }], properties: ['openFile'] });
        return chosen.canceled || !chosen.filePaths[0] ? cliRuntimes.detect(input.runtime) : cliRuntimes.setExecutable(input.runtime, chosen.filePaths[0]);
      }
      case 'cliRuntime.install': {
        const runtime = input.runtime as CliRuntimeId;
        const name = runtimeLabel[runtime];
        const key = `cli-install:${runtime}`;
        const existing = cliTabs.get(key);
        // A second Install while one runs focuses it instead of starting another installer.
        if (existing && terminals.isRunning(existing.terminal.id)) {
          toolLaunches.add({ id: existing.tabId, request: randomUUID(), kind: 'terminal', title: `${name} install`, profile: 'cli-install', terminal: existing.terminal });
          return { status: 'running', tabId: existing.tabId };
        }
        if ((await cliRuntimes.detect(runtime)).installed) return { status: 'cancelled', tabId: null };
        const answer = await dialog.showMessageBox(mainWindow!, {
          type: 'question', title: `Install ${name}?`, message: `Install ${name} with its official installer?`,
          detail: `Milo runs this official command for your Windows user (no administrator rights) in a Work terminal tab you can watch:\n\n${installCommand[runtime]}\n\nIt downloads from the provider and adds the CLI to your user PATH. When it finishes, Milo checks the installed version and continues with the CLI's own sign-in.`,
          buttons: ['Cancel', 'Install'], defaultId: 0, cancelId: 0,
        });
        if (answer.response !== 1) return { status: 'cancelled', tabId: null };
        const cwd = join(app.getPath('userData'), 'cli-signin');
        await mkdir(cwd, { recursive: true });
        // A fixed, provider-published command only; never text from the renderer.
        const shell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
        const terminal = terminals.startProgram(shell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', installCommand[runtime]], cwd, 120, 30, runtimeEnvironment(runtime, { route: 'subscription' }));
        const tabId = `terminal:cli:${randomUUID()}`;
        cliTabs.set(key, { tabId, terminal });
        toolLaunches.add({ id: tabId, request: randomUUID(), kind: 'terminal', title: `${name} install`, profile: 'cli-install', terminal });
        // When the installer ends, detect again; the account and picker views follow by themselves.
        void terminals.exited(terminal.id).then(async () => {
          const detection = await cliRuntimes.detect(runtime);
          if (detection.installed) await cliRuntimes.status(runtime, true, 'subscription').catch(() => {});
        }).catch(() => {});
        return { status: 'started', tabId };
      }
      case 'cliRuntime.terminal': {
        const runtime = input.runtime as CliRuntimeId;
        const detection = await cliRuntimes.detect(runtime);
        if (!detection.installed || !detection.path) throw Error(detection.error);
        // Sign-in needs no project: a stable Milo folder. The interactive CLI runs only in the open folder.
        const login = input.purpose === 'login';
        if (login && runtime === 'codex') throw Error('Codex signs in through your browser from the Connect dialog.');
        const cwd = login ? join(app.getPath('userData'), 'cli-signin') : workspace.root(input.workspaceId);
        if (login) await mkdir(cwd, { recursive: true });
        const route = (login && input.route) || 'subscription';
        const account = route === 'subscription' ? null : cliRuntimes.namedAccounts(runtime).find((a) => a.route === route)?.name;
        const profile = runtime === 'cursor' ? (login ? 'cursor-login' : 'cursor-cli') : login ? 'claude-code-login' : runtime === 'codex' ? 'codex-cli' : 'claude-code-cli';
        const title = runtime === 'cursor' ? (login ? 'Cursor sign-in' : 'Cursor') : login ? `Claude Code sign-in${account ? ` · ${account}` : ''}` : runtime === 'codex' ? 'Codex CLI' : 'Claude Code';
        const key = `${profile}:${login ? route : input.workspaceId}`;
        // The tab says which added account signed in.
        const withRoute = (terminal: TerminalInfo) => (account ? { ...terminal, route } : terminal);
        const existing = cliTabs.get(key);
        if (existing && terminals.isRunning(existing.terminal.id) && (!input.tabId || input.tabId === existing.tabId)) {
          if (!input.tabId) toolLaunches.add({ id: existing.tabId, request: randomUUID(), kind: 'terminal', title, profile, workspaceId: login ? undefined : input.workspaceId, terminal: withRoute(existing.terminal) });
          return { status: 'focused', tabId: existing.tabId, terminal: existing.terminal };
        }
        // Fixed, validated invocations only: the interactive CLI, or the CLI's own sign-in.
        // Cursor's launcher is a .cmd: its bundled program is started directly instead.
        const program = runtime === 'cursor' && detection.launch ? detection.launch : { file: detection.path, args: [] as string[] };
        const args = assertSafeCursorArguments([...program.args, ...(login ? (runtime === 'cursor' ? ['login'] : ['auth', 'login']) : [])]);
        const env = runtime === 'cursor' ? cursorEnvironment({ route: 'subscription' }) : runtimeEnvironment(runtime, await cliRuntimes.credential(runtime, route));
        // Somebody at the phone opens the link there. In a wide terminal it stays in one piece.
        const elsewhere = login && runtime === 'cursor' && isAway();
        const terminal = terminals.startProgram(program.file, args, cwd, elsewhere ? 500 : 120, 30, elsewhere ? { ...env, NO_OPEN_BROWSER: '1' } : env);
        const tabId = input.tabId || `terminal:cli:${randomUUID()}`;
        cliTabs.set(key, { tabId, terminal });
        // Auto-refresh: when the CLI's own sign-in ends, ask its status interface again and push it.
        if (login) void terminals.exited(terminal.id).then(() => cliRuntimes.status(runtime, true, route)).catch(() => {});
        if (!input.tabId) toolLaunches.add({ id: tabId, request: randomUUID(), kind: 'terminal', title, profile, workspaceId: login ? undefined : input.workspaceId, terminal: withRoute(terminal) });
        return { status: 'opened', tabId, terminal };
      }
    }
  }
  if (operation.startsWith('antigravity.') || operation.startsWith('runtime.')) {
    switch (operation) {
      case 'runtime.get': return antigravity.runtime(input.chatId);
      case 'runtime.select':
        // Side conversations run only where independent sessions exist (Codex, Claude Code, Cursor).
        if (SideChatService.isSide(repository, input.chatId) && !(SIDE_RUNTIMES as readonly string[]).includes(input.runtime))
          throw Error(SIDE_RUNTIME_REASON[input.runtime as 'opencode' | 'antigravity'] || 'Side Chat runs on Codex, Claude Code or Cursor.');
        {
          const selected = antigravity.select(input.chatId, input.runtime);
          // A side chat still named after its first agent is renamed after the new one.
          if (SideChatService.isSide(repository, input.chatId)) {
            const title = repository.chat(input.chatId).chat.title;
            if (/^Side chat · (Codex|Claude Code|Cursor)$/.test(title)) repository.updateChat({ id: input.chatId, title: `Side chat · ${{ codex: 'Codex', 'claude-code': 'Claude Code', cursor: 'Cursor' }[selected as 'codex'] || title.slice(12)}` });
          }
          return selected;
        }
      case 'antigravity.detect': return antigravity.detect();
      case 'antigravity.cliAccount': {
        if (input.action === 'state') return antigravitySetup.snapshot();
        if (input.action === 'cancel') return antigravitySetup.cancel(input.id);
        if (input.action === 'open-browser') return antigravitySetup.openBrowser(input.id);
        if (input.action === 'dismiss') return antigravitySetup.dismiss(input.id);
        return antigravitySetup.start(input.action);
      }
      case 'antigravity.credentials': return antigravityCredentials.state(input?.profileId);
      case 'antigravity.setupCancel': return antigravityCredentials.cancel();
      case 'antigravity.terminal': {
        if (input.kind === 'signin') {
          const state = antigravitySetup.start('sign-in');
          return { status: 'started', tabId: null, terminal: state.terminal };
        }
        // Throws unless this is the explicitly opened workspace.
        const root = workspace.root(input.workspaceId);
        const detection = await antigravity.detect();
        const plan = planAntigravityTerminal('interactive', {
          executable: detection.installed && detection.compatible ? detection.path : null,
          workspaceRoot: root,
          signinRoot: join(app.getPath('userData'), 'antigravity-signin'),
        });
        const key = `interactive:${input.workspaceId}`;
        const existing = antigravityTabs.get(key);
        if (!input.tabId && existing && terminals.isRunning(existing.terminal.id)) {
          // Asking again focuses the running CLI instead of starting a duplicate.
          toolLaunches.add({ id: existing.tabId, request: randomUUID(), kind: 'terminal', title: 'Antigravity CLI', profile: 'antigravity-cli', workspaceId: input.workspaceId, terminal: existing.terminal });
          return { status: 'focused', tabId: existing.tabId, terminal: existing.terminal };
        }
        if (existing && input.tabId && existing.tabId === input.tabId && terminals.isRunning(existing.terminal.id))
          return { status: 'focused', tabId: existing.tabId, terminal: existing.terminal };
        const terminal = terminals.startProgram(plan.file, plan.args, plan.cwd, 120, 30, scrubbedCliEnvironment());
        const tabId = input.tabId || `terminal:agy:${randomUUID()}`;
        antigravityTabs.set(key, { tabId, terminal });
        // A Restart from an existing tab gets its session back directly; new tabs are launched.
        if (!input.tabId)
          toolLaunches.add({ id: tabId, request: randomUUID(), kind: 'terminal', title: 'Antigravity CLI', profile: 'antigravity-cli', workspaceId: input.workspaceId, terminal });
        return { status: 'opened', tabId, terminal };
      }
      case 'antigravity.inspect': return antigravity.inspect(input.workspaceId,input.profileId);
      case 'antigravity.setup': {
        const cwd = workspace.root(input.workspaceId);
        const detection = await antigravity.detect();
        const profileId=input.profileId||connectionProfiles.defaultId()||LEGACY_CONNECTION;connectionProfiles.get(profileId);
        const cliHome = profileId===LEGACY_CONNECTION?join(app.getPath('userData'),'antigravity-cli-home'):join(app.getPath('userData'),'antigravity-cli-home',profileId);
        const geminiDirectory = await prepareGeminiProfile(join(cliHome,'.gemini'));
        const environment = {...antigravityCredentials.environment(profileId),HOME:cliHome,USERPROFILE:cliHome};
        const selectedModel = antigravity.manualModel(input.workspaceId);
        const model = input.action==='terminal' && detection.path && antigravityCredentials.state(profileId).keyPresent && detection.modelListingSupported && selectedModel
          ? await terminalModel(detection.path,cwd,environment,selectedModel,antigravity.manualEffort(input.workspaceId)||undefined) : null;
        const terminal = terminals.start(cwd, 100, 28, environment);
        if(!setupTerminals.has(profileId))setupTerminals.set(profileId,new Set());setupTerminals.get(profileId)!.add(terminal.id);if(input.action==='key')keyTerminals.set(profileId,terminal.id);
        try {
          const command = detection.path ? `& ${powershellLiteral(detection.path)} --version` : undefined;
          const interactiveCommand = detection.path && model ? `& ${powershellLiteral(detection.path)} --settings ${powershellLiteral(join(geminiDirectory,'antigravity-cli','settings.json'))} --model ${powershellLiteral(model)} --mode plan` : undefined;
          const prompt = input.action === 'key' ? await antigravityCredentials.prompt(profileId) : null;
          toolLaunches.add({ id: randomUUID(), kind: 'terminal', title: 'Antigravity setup', workspaceId: input.workspaceId, terminal, command, interactiveCommand });
          if (prompt) terminals.input(terminal.id, prompt);
          return true;
        } catch (error) { terminals.close(terminal.id); throw error; }
      }
      case 'antigravity.executable': {
        if (input.action === 'automatic') return antigravity.setExecutable(null);
        const chosen = await dialog.showOpenDialog(mainWindow!, {
          title: 'Choose the official Antigravity CLI executable',
          filters: [{ name: 'Antigravity CLI', extensions: ['exe'] }],
          properties: ['openFile', 'dontAddToRecent'],
        });
        return chosen.canceled || !chosen.filePaths[0] ? antigravity.detect() : antigravity.setExecutable(chosen.filePaths[0]);
      }
      case 'antigravity.state': return antigravity.state(input.workspaceId, input.chatId);
      case 'antigravity.connect': return antigravity.connect(input.workspaceId, input.chatId);
      case 'antigravity.authenticate': return antigravity.authenticate(input.workspaceId, input.chatId, input.methodId);
      case 'antigravity.configure': return antigravity.configure(input.workspaceId, input.chatId, input.values);
      case 'antigravity.prompt': vault.guard(input.chatId, 'antigravity'); return antigravity.prompt(input.workspaceId, input.chatId, input.text);
      case 'antigravity.cancel': return antigravity.cancel(input.workspaceId, input.chatId);
      case 'antigravity.permission': return antigravity.permission(input.workspaceId, input.chatId, input.requestId, input.optionId);
      case 'antigravity.disconnect': workspace.root(input.workspaceId); repository.chat(input.chatId); return antigravity.disconnect(input.chatId);
    }
  }
  if (operation.startsWith('agent.')) return agentDispatch(operation, input);
  if (operation.startsWith('workspace.') || operation.startsWith('terminal.')) {
    try {
      return await workspaceDispatch(operation, input);
    } catch (error) {
      throw fileError(error);
    }
  }
  switch (operation) {
    case 'snapshot':
      return repository.snapshot();
    case 'ui.route':
      // After a restart nothing points to a conversation that is gone.
      if (input.page === 'chat' && repository.isIncognito(input.id)) return true;
      if (input.page === 'chat') {
        repository.chat(input.id);
        repository.saveSetting('ui.lastConversation', input.id);
      }
      if (input.page === 'project') repository.project(input.id);
      repository.saveSetting('ui.route', input);
      return true;
    case 'project.pin': {
      repository.project(input.id);
      const pins = new Set(repository.setting<string[]>('ui.pinnedProjects', []));
      input.pinned ? pins.add(input.id) : pins.delete(input.id);
      repository.saveSetting('ui.pinnedProjects', [...pins]);
      return true;
    }
    case 'project.create':
      return repository.createProject(
        input.name,
        input.description,
        takeDirectory(input.directoryToken) ?? null,
      );
    case 'project.update':
      return repository.updateProject(
        input.id,
        input.name,
        input.description,
        takeDirectory(input.directoryToken),
      );
    case 'project.remove': {
      const project = repository.project(input.id);
      const result = await dialog.showMessageBox(mainWindow!, {
        type: 'warning',
        title: 'Remove project from Milo?',
        message: `Remove “${project.name}”?`,
        detail:
          'Only Milo metadata is removed. Your local directory and files are never deleted. Chats will remain in your library.',
        buttons: ['Keep project', 'Remove project'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      return result.response === 1 ? repository.removeProject(input.id) : false;
    }
    case 'directory.choose': {
      const result = await dialog.showOpenDialog(mainWindow!, {
        title: 'Choose a local project directory',
        properties: ['openDirectory', 'dontAddToRecent'],
      });
      if (result.canceled || !result.filePaths[0]) return null;
      const path = selectedDirectory(result.filePaths[0]),
        token = randomUUID();
      for (const [key, grant] of directoryGrants)
        if (Date.now() - grant.at > 600000) directoryGrants.delete(key);
      directoryGrants.set(token, { path, at: Date.now() });
      return { path, token };
    }
    case 'attachment.paste':
      return attachments.pasteImage(input.chatId, input.mime, input.base64);
    case 'attachment.excerpt':
      return attachments.excerpt(input.chatId, input.from, input.source, input.text);
    case 'tools.take': return toolLaunches.take();
    case 'preview.action':
      return preview.action(input.action, input.url, input.id);
    case 'preview.new': return preview.create();
    case 'preview.tabs': return preview.list();
    case 'preview.clearData':
      // A preview build (a.11) kept Google sign-ins in a Chrome profile of its own.
      await rm(join(app.getPath('userData'), 'chrome-window'), { recursive: true, force: true }).catch(() => {});
      return preview.clearData();
    case 'preview.close': return preview.closeTab(input.id);
    case 'preview.picture': return preview.picture(input.id);
    case 'preview.bounds':
      return preview.bounds(input);
    case 'attachment.list':
      return attachments.list(input.chatId);
    case 'attachment.remove':
      return attachments.remove(input.chatId, input.id);
    case 'attachment.allow':
      return attachments.allow(input.chatId, input.id);
    case 'attachment.preview':
      return attachments.preview(input.chatId, input.id);
    case 'attachment.extract':
      return attachments.extract(input.chatId, input.id, input.names);
    case 'attachment.pick': {
      repository.chat(input.chatId);
      const chosen = await dialog.showOpenDialog(mainWindow!, {
        title: 'Attach to this conversation',
        properties:
          input.kind === 'folder'
            ? ['openDirectory', 'dontAddToRecent']
            : ['openFile', 'multiSelections', 'dontAddToRecent'],
      });
      return chosen.canceled ? [] : attachments.importPaths(input.chatId, chosen.filePaths);
    }
    case 'chat.mode': {
      const chat = repository.chat(input.id).chat;
      if (chat.agentSessionId) {
        const session = agents
          .snapshot(workspace.snapshot().activeId!)
          .sessions.find((s) => s.id === chat.agentSessionId);
        if (!session) throw Error('Open the original workspace first.');
        await agents.interfaceMode(session.workspaceId, session.id, input.mode);
      }
      if (input.mode === 'work' && SideChatService.isSide(repository, input.id))
        throw Error('Side Chat is advisory: it stays in read-only Chat mode. Promote it to a main conversation to work in the project.');
      repository.saveSetting(`chat.mode/${input.id}`, input.mode);
      // Choosing Work in a conversation that never chose a project uses the folder open in the tools,
      // recorded in the conversation and shown on its project chip (it can be changed there).
      if (input.mode === 'work') {
        conversationProjects.asProject(input.id);
        const p = conversationProjects.get(input.id);
        const open = conversationProjects.toolsPath();
        if (p.kind === 'none' && p.source === 'default' && open && !cliRuntimes.busy(input.id))
          try {
            workspace.root(workspace.snapshot().activeId || '');
            conversationProjects.set(input.id, { kind: 'path', path: open });
          } catch {
            /* the open folder is gone: the conversation keeps no project */
          }
      }
      return true;
    }
    case 'chat.draft':
      repository.chat(input.id);
      repository.saveSetting(`chat.draft/${input.id}`, input.text);
      return true;
    case 'chat.export': {
      const MARKDOWN_FILE = { name: 'Markdown', extensions: ['md'] };
      const JSON_FILE = { name: 'JSON', extensions: ['json'] };
      const thread = repository.chat(input.id);
      const target = await dialog.showSaveDialog(mainWindow!, {
        title: 'Export conversation locally',
        defaultPath: `Milo-conversation.${input.format === 'json' ? 'json' : 'md'}`,
        filters: input.format === 'json' ? [JSON_FILE, MARKDOWN_FILE] : [MARKDOWN_FILE, JSON_FILE],
        properties: ['showOverwriteConfirmation', 'dontAddToRecent'],
      });
      if (target.canceled || !target.filePath) return false;
      // The type that the user picked in the dialog counts.
      const format = /\.json$/i.test(target.filePath) ? 'json' : /\.(?:md|markdown)$/i.test(target.filePath) ? 'markdown' : input.format;
      const content =
        format === 'json'
          ? JSON.stringify({ chat: thread.chat, messages: thread.messages }, null, 2)
          : `# ${thread.chat.title}\n\n` +
            thread.messages.map((m) => `## ${m.role}\n\n${m.content}\n`).join('\n');
      writeFileSync(target.filePath, content, 'utf8');
      return true;
    }
    case 'incognito.open': return incognito.open();
    case 'incognito.close': return incognito.close(input.id);
    case 'chat.create': {
      const chat = input.draft
        ? repository.beginChat(input.projectId, input.fresh, input.folder)
        : repository.createChat(input.title, input.projectId);
      conversationProjects.adopt(chat.id, chat.projectId);
      if (input.folder) folders.move(chat.id, input.folder);
      return chat;
    }
    case 'chat.update':
      return repository.updateChat(input);
    case 'ask.seen': return asks.seen(input.id);
    case 'ask.answer': return asks.answer(input.id, input.response, input.checked);
    case 'folder.save':
      return folders.save(input);
    case 'folder.pin':
      return folders.pin(input.id, input.pinned);
    case 'folder.move':
      return folders.move(input.chatId, input.folder);
    case 'folder.remove':
      return folders.remove(input.id);
    case 'chat.remove': {
      const chat = repository.chat(input.id).chat;
      const learned = memory.countFrom(input.id);
      const result = await dialog.showMessageBox(mainWindow!, {
        type: 'warning',
        title: 'Delete chat?',
        message: `Delete “${chat.title}”?`,
        detail: `This permanently removes the local conversation and its saved messages.${learned ? ` What agents noted in it for your projects (${learned} ${learned === 1 ? 'line' : 'lines'}) stays in Milo’s memory unless you tick the box. Lines that you pinned or changed stay in any case. You can look at them in Settings > Memory.` : ''}`,
        ...(learned ? { checkboxLabel: 'Also delete what the memory learned from it' } : {}),
        buttons: ['Keep chat', 'Delete chat'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      if (result.response !== 1) return false;
      return removeChat(input.id, Boolean(learned && result.checkboxChecked));
    }
    case 'chat.get':
      return repository.chat(input.id);
    case 'message.save': {
      if (antigravity.runtime(input.chatId) === 'antigravity') {
        if (repository.chat(input.chatId).antigravitySessionId) throw Error('This conversation belongs to its native Antigravity session. Start a new chat for local notes.');
        antigravity.select(input.chatId, 'opencode');
      }
      const attached = { refs: attachments.refs(input.chatId, input.attachments || []) };
      const before = repository.chat(input.chatId).chat.messageCount;
      repository.submitDraft(input.chatId, input.content);
      const message =
        before === 0 && repository.chat(input.chatId).messages.length === 1
          ? repository.chat(input.chatId).messages[0]
          : repository.saveMessage(input.chatId, input.content);
      repository.saveSetting(`chat.draft/${input.chatId}`, '');
      if (attached.refs.length) {
        repository.db
          .prepare('UPDATE messages SET contextRefs=? WHERE id=?')
          .run(JSON.stringify(attached.refs), message.id);
        attachments.submitted(input.chatId, message.id, attached.refs);
      }
      return { ...message, contextRefs: attached.refs };
    }
    case 'search':
      return repository.search(input.query);
    case 'preferences.update': {
      const heard = tellsOn(repository.preferences(), 'phone', 'routines');
      const result = repository.updatePreferences({ ...input, ...(input.themeStudio && { themeStudio: studioFrom(input.themeStudio) }) } as Partial<Preferences>);
      if (input.tells) tells.changed(heard);
      if (input.zoomFactor !== undefined) mainWindow?.webContents.setZoomFactor(result.zoomFactor!);
      if (input.keepRunning !== undefined) background.show(input.keepRunning);
      if (input.themeStudio !== undefined) appIcon?.soon(iconTheme);
      return result;
    }
    case 'app.zoom':
      return changeZoom(input.action);
    case 'app.info':
      return {
        version: app.getVersion(),
        electron: process.versions.electron,
        chromium: process.versions.chrome,
        node: process.versions.node,
        dataDirectory: app.getPath('userData'),
        logsDirectory: applicationLogs.directory,
        packaged: app.isPackaged,
        calm: Boolean(process.env.MILO_TEST_DATA && !process.env.MILO_TEST_TOUR),
      };
    case 'app.storage':
      return storageView(app.getPath('userData'), join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'opencode'));
    case 'app.backup.state':
      return { last: repository.setting<BackupState['last']>('backup.last', null), before: beforeRestore(app.getPath('userData')) };
    case 'app.backup.make':
      return makeCopy(input.password);
    case 'app.backup.choose': {
      const chosen = await dialog.showOpenDialog(mainWindow!, { title: 'Choose a copy of Milo', defaultPath: app.getPath('documents'), filters: copyFilter(), properties: ['openFile', 'dontAddToRecent'] });
      if (chosen.canceled || !chosen.filePaths[0]) return null;
      chosenCopy = '';
      const about = await aboutBackup(chosen.filePaths[0]);
      chosenCopy = chosen.filePaths[0];
      return about;
    }
    case 'app.backup.restore':
      return restoreCopy(input.password);
    case 'app.backup.undo':
      return restoreBefore();
    case 'app.openFolder': {
      const target = input.target === 'data' ? app.getPath('userData') : applicationLogs.directory;
      const error = await shell.openPath(target);
      if (error) throw Error('The folder could not be opened. Copy its path instead.');
      return true;
    }
    case 'app.diagnostics':
      return {
        events: applicationLogs.snapshot(),
        security: { sandbox: true, contextIsolation: true, nodeIntegration: false },
      };
    case 'window.state':
      return {
        maximized: mainWindow!.isMaximized(),
        minimized: mainWindow!.isMinimized(),
        visible: mainWindow!.isVisible(),
        focused: mainWindow!.isFocused(),
      };
    case 'window.control':
      if (input.action === 'minimize') mainWindow!.minimize();
      else if (input.action === 'maximize')
        mainWindow!.isMaximized() ? mainWindow!.unmaximize() : mainWindow!.maximize();
      else mainWindow!.close();
      return true;
    case 'clipboard.write':
      await clipboard.writeText(input.text);
      return true;
    case 'link.open': return openApplicationUrl(input.url,{external:input.external});
    case 'plugins.list': return plugins.list(input?.workspaceId);
    case 'plugins.catalog': return plugins.catalog();
    case 'plugins.preview': return plugins.preview(input.draft);
    case 'plugins.install': return plugins.install(input.draft, input.secrets);
    case 'plugins.update': return plugins.update(input.id, input.change as never, input.secrets);
    case 'plugins.remove': return plugins.remove(input.id);
    case 'plugins.test': return plugins.test(input.id);
    case 'plugins.call': return plugins.call(input.id, input.tool, input.args, input.confirmWrite);
    case 'plugins.cancel': return plugins.cancel(input.id);
    case 'plugins.signIn': return plugins.signIn(input.id);
    case 'plugins.signOut': return plugins.signOut(input.id);
    case 'plugins.logs': return plugins.logsFor(input.id);
    case 'plugins.calls': return plugins.calls(input || {});
    case 'plugins.external': return plugins.external(input?.workspaceId);
    case 'plugins.import': return plugins.importExternal(input.runtime, input.file, input.name);
    case 'plugins.forChat': {
      const runtime = (input.runtime || antigravity.runtime(input.chatId)) as never;
      return plugins.forChat(input.chatId, runtime, SideChatService.isSide(repository, input.chatId));
    }
    case 'plugins.quick': return plugins.setQuick(input.id, input.on);
    case 'plugins.quickWeb': return plugins.quickWeb(input.on);
    case 'plugins.setForChat': return plugins.setForChat(input.chatId, input.pluginId, input.on);
    case 'plugins.capabilities': return plugins.capabilities();
    case 'plugins.registry': return plugins.registrySearch(input.query, input.cursor);
    case 'plugins.check': return plugins.check(input.id);
    case 'plugins.look': return plugins.look(input.now);
    case 'plugins.renew': return plugins.renew(input.id, input.to);
    case 'plugins.find': return plugins.findFor(input.words, input.online);
    case 'plugins.packages': return packages.list();
    case 'plugins.package': return packages.look(input.link);
    case 'plugins.dependencies': return plugins.dependencies();
    case 'plugins.installDependency': {
      // Node.js, uv or FFmpeg from winget's official packages, after you confirm, in a terminal tab you can watch.
      const label = { node: 'Node.js (LTS)', uv: 'uv', ffmpeg: 'FFmpeg' }[input.id as 'node' | 'uv' | 'ffmpeg'];
      const present = input.id === 'ffmpeg' ? Boolean(findFfmpeg()) : (await plugins.dependencies()).find((d) => d.id === input.id)?.found;
      if (present) return { status: 'present', tabId: null };
      const key = `plugin-dependency:${input.id}`;
      const existing = cliTabs.get(key);
      if (existing && terminals.isRunning(existing.terminal.id)) {
        toolLaunches.add({ id: existing.tabId, request: randomUUID(), kind: 'terminal', title: `Install ${label}`, profile: 'cli-install', terminal: existing.terminal });
        return { status: 'started', tabId: existing.tabId };
      }
      const answer = await dialog.showMessageBox(mainWindow!, {
        type: 'question',
        title: `Install ${label}?`,
        message: `Install ${label} with winget?`,
        detail: `Milo runs this command in a terminal tab you can watch:\n\n${dependencyInstall[input.id as 'node' | 'uv' | 'ffmpeg']}\n\nIt ${input.id === 'ffmpeg' ? 'downloads about 120 MB and ' : ''}installs the publisher’s official package from the winget repository. ${input.id === 'node' ? 'Windows may ask for administrator approval; you can decline there.' : 'It installs for your Windows user only.'} When it finishes, choose Check again in Milo.`,
        buttons: ['Cancel', 'Install'],
        defaultId: 0,
        cancelId: 0,
      });
      if (answer.response !== 1) return { status: 'cancelled', tabId: null };
      const cwd = join(app.getPath('userData'), 'cli-signin');
      await mkdir(cwd, { recursive: true });
      const shell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      // A fixed command only; never text from the renderer.
      const terminal = terminals.startProgram(shell, ['-NoProfile', '-Command', dependencyInstall[input.id as 'node' | 'uv' | 'ffmpeg']], cwd, 120, 30, Object.fromEntries(['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PATHEXT', 'ComSpec', 'ProgramFiles', 'ProgramFiles(x86)', 'ProgramData', 'HOMEDRIVE', 'HOMEPATH', 'OS', 'PROCESSOR_ARCHITECTURE'].filter((k) => process.env[k]).map((k) => [k, process.env[k] as string])));
      const tabId = `terminal:plugin-dependency:${randomUUID()}`;
      cliTabs.set(key, { tabId, terminal });
      toolLaunches.add({ id: tabId, request: randomUUID(), kind: 'terminal', title: `Install ${label}`, profile: 'cli-install', terminal });
      return { status: 'started', tabId };
    }
    case 'fonts.list': return installedFonts();
    case 'fonts.library': return fontLibrary.library();
    case 'fonts.catalog': return fontLibrary.catalog(Boolean(input?.refresh));
    case 'fonts.download': return fontLibrary.download(input.id);
    case 'fonts.downloadPack': return fontLibrary.downloadPack();
    case 'fonts.remove': return fontLibrary.remove(input.id);
    case 'fonts.inspect': return fontLibrary.inspect(input.family);
    case 'fonts.import': {
      const chosen = await dialog.showOpenDialog(mainWindow!, {
        title: 'Import font files',
        properties: ['openFile', 'multiSelections', 'dontAddToRecent'],
        filters: [{ name: 'Fonts', extensions: ['ttf', 'otf', 'woff', 'woff2'] }],
      });
      if (chosen.canceled || !chosen.filePaths.length) return [];
      return fontLibrary.importFiles(chosen.filePaths);
    }
    case 'sidechat.list': return sideChats.list(input.parentId);
    case 'sidechat.create': return sideChats.create(input.parentId, input.runtime);
    // The main conversation's own project (v0.10.6): project facts and Git only when it has one and
    // the tools show it; a conversation without a project sends none.
    case 'sidechat.configure': return sideChats.configure(input.id, { mode: input.mode, strategy: input.strategy, custom: input.custom }, sideWorkspace(input.id));
    case 'sidechat.inspect': return sideChats.inspect(input.id, sideWorkspace(input.id));
    case 'sidechat.prepare': return sideChats.prepare(input.id, sideWorkspace(input.id));
    case 'sidechat.promote': {
      // On its own it still holds what its main conversation told it.
      if (vault.has(input.id)) vault.mark(input.id, true);
      return sideChats.promote(input.id);
    }
    case 'auto.state': return auto.view(input.chatId);
    case 'auto.open': return auto.open(input.chatId, input.open);
    case 'auto.start':
      if (vault.has(input.chatId)) throw Error('This conversation holds notes from your vault, and Milo mode does not work with those yet. Start it in a new conversation.');
      return auto.start(input.chatId, input.statement, input.options, await auto.attach(input.chatId, input.attachments || [], input.statement));
    case 'auto.say': return auto.say(input.chatId, input.text, await auto.attach(input.chatId, input.attachments || []));
    case 'auto.next': return auto.next(input.chatId);
    case 'auto.plugin': return auto.plugin(input.chatId, input.id, { on: input.on, tool: input.tool, add: input.add, get: input.get, connect: input.connect });
    case 'auto.click': return auto.click(input.chatId, input.id, input.allow);
    case 'auto.skill': return auto.skill(input.chatId, input.id, { on: input.on, scripts: input.scripts });
    case 'auto.preview': return auto.preview(input.chatId);
    case 'auto.looks': return auto.looks(input.chatId);
    case 'auto.pause': return auto.pause(input.chatId);
    case 'auto.resume': return auto.resume(input.chatId);
    case 'auto.news': return [...auto.since(input.after), ...teamNews.filter((n) => n.items[0].at > input.after)];
    case 'next.view': return nextMessages.view(input.chatId);
    case 'next.add': return nextMessages.add(input.chatId, input.text, input.workspaceId, input.attachments);
    case 'next.take': return nextMessages.take(input.chatId, input.id, input.edit);
    case 'next.send': return nextMessages.send(input.chatId);
    case 'update.view': return updater.view();
    case 'update.automatic':
      updater.setAutomatic(input.on);
      if (input.on) void updater.look(true);
      return updater.view();
    case 'update.act':
      if (input.action === 'look') await updater.look();
      else if (input.action === 'download') updater.download();
      else if (input.action === 'pause') updater.pause();
      else if (input.action === 'later') updater.later();
      else if (input.action === 'page') await shell.openExternal(RELEASES_PAGE);
      else {
        installer = await updater.installer();
        updater.leaving(true);
        // Not awaited: the window gets its answer before it closes.
        setImmediate(() => void quitMilo(true));
      }
      // The popup and the settings show the same.
      push({ type: 'update' });
      return updater.view();
    case 'media.view': void media.freshEleven().then(() => push({ type: 'videos' })); return media.view();
    case 'media.connect': return mediaChanged(media.connect(input.service, input.key, input.account));
    case 'media.video': return mediaChanged(media.connectVideo(input.key));
    case 'media.eleven': return mediaChanged(media.connectEleven(input.key).then((v) => (push({ type: 'videos' }), v)));
    case 'media.forget': return mediaChanged(media.forget(input.service));
    case 'media.page': return shell.openExternal(input.page === 'elevenlabs' ? 'https://elevenlabs.io/app/settings/api-keys' : input.page === 'ffmpeg' ? 'https://ffmpeg.org/download.html' : input.page === 'music-licence' ? 'https://stability.ai/community-license-agreement' : input.page === 'anime-licence' ? 'https://huggingface.co/circlestone-labs/Anima/blob/main/LICENSE.md' : input.page === 'voices-licence' ? 'https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE' : input.page === 'agnes' ? ONLINE_SOURCES.find((s) => s.id === 'agnes')!.url : PICTURE_SERVICES.find((s) => s.id === input.page)!.url);
    case 'media.download': return media.download(input.part, input.action);
    case 'media.answer': return media.answer(input.part, input.yes);
    case 'media.remove': return mediaChanged(media.remove(input.part));
    case 'media.act': return media.act(input.who, input.mood);
    case 'media.listen': return media.listen(input.voice, input.language);
    case 'voice.view': return voiceSetup();
    case 'voice.online':
      onlineVoice.choose(input.use, input.language);
      return voiceSetup();
    case 'voice.groq':
      await (input.key ? onlineVoice.connectGroq(input.key) : onlineVoice.forgetGroq());
      return voiceSetup();
    case 'voice.download':
      if (input.action === 'start') voice.model.start();
      else voice.model.cancel();
      return voiceSetup();
    case 'voice.remove':
      await voice.remove();
      return voiceSetup();
    case 'voice.warm': return voice.warm();
    case 'voice.start': return voice.start();
    case 'voice.audio': return voice.audio(input.id, input.pcm, input.cut);
    case 'voice.stop': return voice.stop(input.id);
    case 'skills.view': return skills.view();
    case 'skills.find': return skills.find(input.words);
    case 'skills.open': return skills.open(input.id);
    case 'skills.keep': return skills.keepRead(input.id, input.hash);
    case 'skills.look': return skills.lookForNews(input.now);
    case 'skills.news': return skills.news(input.id);
    case 'skills.update': return skills.update(input.id, input.hash);
    case 'skills.chat': return chatSkills.view(input.chatId, input.draft);
    case 'skills.search': return chatSkills.search(input.chatId, input.words);
    case 'skills.fetch': return chatSkills.fetch(input.chatId, input.id);
    case 'skills.use': return chatSkills.use(input.chatId, input.id, input.hash, input.scripts);
    case 'skills.unuse': return chatSkills.unuse(input.chatId, input.id);
    case 'skills.addFolder': {
      const chosen = await dialog.showOpenDialog(mainWindow!, { title: 'Choose a folder with skills', properties: ['openDirectory', 'dontAddToRecent'] });
      return chosen.canceled || !chosen.filePaths[0] ? null : skills.addFolder(chosen.filePaths[0]);
    }
    case 'skills.removeFolder': return skills.removeFolder(input.path);
    case 'skills.set': return skills.set(input.id, input.on);
    case 'skills.quick': return skills.setQuick(input.on);
    case 'skills.remove': return skills.remove(input.id);
    case 'skills.text': {
      const project = input.chatId ? conversationProjects.get(input.chatId) : null;
      return skills.text(input.id, project?.kind === 'folder' && project.available ? project.path : null, input.chatId);
    }
    case 'free.services': return freeServices();
    case 'free.view': return freeView();
    case 'free.plan': {
      if (!ONLINE_SOURCES.some((s) => s.id === input.provider && s.free === 'plan')) throw Error('This service has no such setting.');
      const plans = repository.setting<string[]>(FREE_PLANS, []).filter((p) => p !== input.provider);
      repository.saveSetting(FREE_PLANS, input.on ? [...plans, input.provider] : plans);
      autoOpenCode.forget();
      agents.touch();
      return freeView();
    }
    case 'free.service': {
      if (!ONLINE_SOURCES.some((s) => s.id === input.provider)) throw Error('Milo does not know this service.');
      repository.saveSetting(FREE_ON, { ...repository.setting<FreeOn>(FREE_ON, {}), [input.provider]: input.on });
      autoOpenCode.forget();
      // OpenCode learns about such a service only when it starts.
      if (DESCRIBED.has(input.provider)) void agents.restart().catch(() => {});
      else agents.touch();
      return freeView();
    }
    case 'free.connect': return connectFree(input.workspaceId, input.service, input.key, input.account);
    case 'free.signIn': {
      const key = await openRouterSignIn.key();
      mainWindow?.focus();
      return connectFree(input.workspaceId, 'openrouter', key);
    }
    case 'free.signInCancel': return openRouterSignIn.cancel();
    case 'free.look':
      await Promise.all([freeWatch.look(), termsWatch.look()]);
      return freeView();
    case 'free.read':
      freeWatch.read();
      termsWatch.read();
      return freeView();
    case 'limits.view': return workLimits.view(input.chatId);
    case 'limits.set': return workLimits.set(input.chatId, input.setting);
    case 'limits.share': return workLimits.share(input.chatId, input.share);
    case 'limits.go': void workLimits.takeOver(input.chatId, true); return workLimits.view(input.chatId);
    case 'limits.cancel': workLimits.cancel(input.chatId); return workLimits.view(input.chatId);
    case 'limits.back': return workLimits.goBack(input.chatId, input.stay);
    case 'free.download':
      await localSetup.start(input.model);
      return freeView();
    case 'free.cancel':
      localSetup.cancel();
      return freeView();
    case 'free.room':
      await localSetup.room(input.model);
      return freeView();
    case 'free.rest':
      localCard!.setRest(input.rest);
      return freeView();
    case 'free.card':
      await cardInUse()?.free();
      return freeView();
    case 'free.serve':
      if (input.on) await cardInUse()?.serve();
      localCard!.setServes(input.on);
      autoOpenCode.forget();
      return freeView();
    case 'free.notices': return freeNotices();
    case 'free.later':
      keyDates.later(input.service);
      termsWatch.read(input.service);
      return freeNotices();
    case 'free.keyEnds':
      if (!ONLINE_SOURCES.some((s) => s.id === input.service)) throw Error('Milo does not know this service.');
      keyDates.set(input.service, input.day);
      return freeView();
    case 'free.page': {
      if (input.terms) {
        const page = TERMS.find((t) => t.service === input.source && (t.page || t.url) === input.terms);
        if (!page) throw Error('This page is not in Milo’s list.');
        return shell.openExternal(page.page || page.url);
      }
      const url = ONLINE_SOURCES.find((s) => s.id === input.source)?.url || (Object.hasOwn(LOCAL_SOURCES, input.source) ? LOCAL_SOURCES[input.source as LocalSource].url : '');
      if (!url) throw Error('This source has no page.');
      return shell.openExternal(url);
    }
    case 'team.view': return team.view(input.chatId);
    case 'team.agents': return team.agents(input.chatId, input.runtimes);
    case 'team.start': return team.start(input.chatId, input.tasks as TeamTask[], input.message, input.attachments);
    case 'team.tell': return team.tell(input.chatId, input.helper, input.text);
    case 'team.stop': return team.stop(input.chatId, input.helper);
    case 'team.add': return team.add(input.chatId, input.helper, input.sort);
    case 'team.diff': return team.diff(input.chatId, input.helper);
    case 'team.dismiss': return team.dismiss(input.chatId, input.helper);
    case 'auto.guide': return auto.guide(input.chatId, input.agent, input.text);
    case 'auto.step': return auto.step(input.chatId, input.stepId, input.action);
    case 'auto.models': return auto.models(input.chatId, input.stepId);
    case 'auto.model': return auto.model(input.chatId, input.stepId, { ...input, route: input.route as CliRoute });
    case 'auto.login': return auto.login(input.chatId, input.loginId, input.action, input.values);
    case 'auto.choices': return auto.choose(input.chatId, input);
    case 'auto.picker': return auto.picker(input.chatId, input.picker);
    case 'auto.budget': return auto.budget(input.chatId, input.budget);
    case 'auto.stop': return auto.stop(input.chatId);
    case 'auto.account': return auto.account(input.chatId, input.runtime, input.route as CliRoute | null);
    case 'hub.state': return hub.state(input.chatId, input.git !== false);
    case 'project.forChat': return projectView(input.chatId);
    case 'guide.begin': return guide!.begin();
    case 'guide.ask': return input.cards ? guide!.cards(input.id, input.question) : guide!.ask(input.id, input.question);
    case 'cuts.view': return cuts!.view();
    case 'cuts.create': {
      if (input.key) return cuts!.create(await cuts!.brought(input.key), input.wish, input.models);
      const chosen = await dialog.showOpenDialog(mainWindow!, { title: 'Choose your recordings', filters: [{ name: 'Films and sounds', extensions: ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi', 'mp3', 'wav', 'm4a', 'flac', 'ogg', 'opus', 'aac'] }], properties: ['openFile', 'multiSelections', 'dontAddToRecent'] });
      return chosen.canceled ? cuts!.view() : cuts!.create(chosen.filePaths, input.wish, input.models);
    }
    case 'cuts.bring': return cuts!.bring(input.key, input.name, input.at, Buffer.from(input.base64, 'base64'));
    case 'cuts.go': return cuts!.go(input.id);
    case 'cuts.say': return cuts!.say(input.id, input.text);
    case 'cuts.set': return cuts!.set(input.id, input);
    case 'cuts.back': return cuts!.back(input.id);
    case 'cuts.file': return cuts!.part(input.id, input.at);
    case 'cuts.stop': return cuts!.stop(input.id);
    case 'cuts.open': {
      const { folder, film } = cuts!.open(input.id);
      if (film) shell.showItemInFolder(film);
      else if (await shell.openPath(folder)) throw Error('The folder could not be opened.');
      return true;
    }
    case 'cuts.remove': return cuts!.remove(input.id);
    case 'videos.view': return videos!.view();
    case 'videos.create': return videos!.create(input.idea, input.shape, input.length, input.models, input.kind, input.style, input.look, input.blender);
    case 'videos.go': return videos!.go(input.id);
    case 'videos.say': return videos!.say(input.id, input.text, input.scene);
    case 'videos.set': {
      const { id, ...change } = input;
      return videos!.set(id, change);
    }
    case 'videos.skill': return videos!.skillText(input.id, input.skill);
    case 'videos.scene': {
      const { id, scene, ...change } = input;
      return videos!.scene(id, scene, change);
    }
    case 'videos.pictures': {
      if (input.remove) return videos!.pictures(input.id, [], input.remove);
      const chosen = await dialog.showOpenDialog(mainWindow!, { title: 'Choose pictures for this video', filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'webp'] }], properties: ['openFile', 'multiSelections', 'dontAddToRecent'] });
      return chosen.canceled ? videos!.view() : videos!.pictures(input.id, chosen.filePaths);
    }
    case 'videos.addPicture': {
      const folder = await mkdtemp(join(app.getPath('temp'), 'milo-picture-'));
      try {
        const file = join(folder, path.basename(input.name).replace(/[^\p{L}\p{N} ._-]/gu, '-'));
        await writeFile(file, Buffer.from(input.base64, 'base64'));
        return await videos!.pictures(input.id, [file]);
      } finally {
        await rm(folder, { recursive: true, force: true }).catch(() => {});
      }
    }
    case 'videos.file': return videos!.part(input.id, input.scene || 'film', input.at);
    case 'videos.learn': {
      if (input.from === 'words') {
        if (!input.text) throw Error('Say in a few words how it should look.');
        return videos!.learn({ words: input.text, models: input.models });
      }
      if (input.from === 'web') return videos!.learn({ web: publicSite(input.text || ''), models: input.models });
      const chosen = await dialog.showOpenDialog(mainWindow!, { title: 'Choose a video or a picture whose look Milo learns', filters: [{ name: 'Videos and pictures', extensions: ['mp4', 'mov', 'webm', 'mkv', 'm4v', 'png', 'jpg', 'jpeg', 'webp'] }], properties: ['openFile', 'dontAddToRecent'] });
      return chosen.canceled ? videos!.view() : videos!.learn({ file: chosen.filePaths[0], words: input.text, models: input.models });
    }
    case 'videos.learnPicture': {
      const folder = await mkdtemp(join(app.getPath('temp'), 'milo-look-'));
      try {
        const file = join(folder, `look${/\.(png|jpe?g|webp|mp4|mov|webm)$/i.exec(input.name)?.[0].toLowerCase() || '.jpg'}`);
        await writeFile(file, Buffer.from(input.base64, 'base64'));
        return await videos!.learn({ file, models: input.models });
      } finally {
        await rm(folder, { recursive: true, force: true }).catch(() => {});
      }
    }
    case 'videos.forget': return videos!.forget(input.look);
    case 'videos.back': return videos!.back(input.id);
    case 'videos.stop': return videos!.stop(input.id);
    case 'videos.open': {
      const { folder, film } = videos!.open(input.id);
      if (film) shell.showItemInFolder(film);
      else if (await shell.openPath(folder)) throw Error('The folder could not be opened.');
      return true;
    }
    case 'videos.remove': return videos!.remove(input.id);
    case 'routines.view': return routines!.view();
    case 'routines.create': return routines!.create(input.wish, input.models);
    case 'routines.say': return routines!.say(input.id, input.text);
    case 'routines.answer': return routines!.answer(input.id, input.answers, input.rest);
    case 'routines.set': {
      const { id, ...change } = input;
      return routines!.set(id, change);
    }
    case 'routines.source': {
      if (input.remove) return routines!.unsource(input.id, input.remove);
      const chosen = await dialog.showOpenDialog(mainWindow!, { title: 'Choose a folder this routine may read', properties: ['openDirectory', 'dontAddToRecent'] });
      return chosen.canceled || !chosen.filePaths[0] ? routines!.view() : routines!.source(input.id, chosen.filePaths[0]);
    }
    case 'routines.deliver': {
      if (!input.on) return routines!.deliver(input.id, null);
      const chosen = await dialog.showOpenDialog(mainWindow!, { title: 'Choose where finished results are copied to', properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'] });
      return chosen.canceled || !chosen.filePaths[0] ? routines!.view() : routines!.deliver(input.id, chosen.filePaths[0]);
    }
    case 'routines.approve': return routines!.approve(input.id, input.change);
    case 'routines.switch': return routines!.switch(input.id, input.on);
    case 'routines.run': return routines!.run(input.id, input.trial);
    case 'routines.again': return routines!.goOn(input.id);
    case 'routines.stop': return routines!.stop(input.id);
    case 'routines.decide': return routines!.decide(input.ask, input.value, input.text);
    case 'routines.open': {
      const target = routines!.file(input.id, input.run, input.file);
      // A file is shown in its folder, never started: an agent wrote it.
      if (input.file) shell.showItemInFolder(target);
      else if (await shell.openPath(target)) throw Error('The folder could not be opened.');
      return true;
    }
    case 'routines.skill': return routines!.skillText(input.id, input.skill);
    case 'routines.read': return routines!.read(input.id, input.run, input.file);
    case 'routines.remove': return routines!.remove(input.id);
    case 'routines.windows': return routines!.windows(input.on);
    case 'posts.save': return posts!.edit(input.id, input.text), routines!.view();
    case 'posts.send': return await posts!.send(input.id, input.text), routines!.view();
    case 'posts.set': {
      const { id, to } = input as { id: string; to: 'hold' | 'drop' | 'done' | 'missing' | 'look' | 'bare' };
      if (to === 'look') await posts!.look(id);
      else if (to === 'hold') posts!.hold(id);
      else if (to === 'drop') posts!.drop(id);
      else if (to === 'done') posts!.done(id);
      else if (to === 'missing') posts!.notThere(id);
      else posts!.bare(id);
      return routines!.view();
    }
    case 'posts.picture': {
      const picture = await posts!.shown(input.id).catch(() => null);
      const image = picture && nativeImage.createFromBuffer(picture.bytes);
      if (!image || image.isEmpty()) return null;
      const small = image.getSize().width > 720 ? image.resize({ width: 720 }) : image;
      return `data:image/jpeg;base64,${small.toJPEG(82).toString('base64')}`;
    }
    case 'posts.page': {
      const post = routines!.view().posts.find((p) => p.id === input.id);
      if (!post) throw Error('This post is not there any more.');
      if (post.place !== 'x') await clipboard.writeText(post.text);
      await shell.openExternal(post.place === 'x' ? xPage(post.text) : POST_PLACES[post.place].home);
      return true;
    }
    case 'posts.connect': return await posts!.connect(input.place, input.app), routines!.view();
    case 'posts.cancel': return posts!.cancel(), routines!.view();
    case 'posts.disconnect': return await posts!.disconnect(input.place), routines!.view();
    case 'posts.money': return posts!.setMoney(input.most), routines!.view();
    case 'posts.console': return void (await shell.openExternal(POST_CONSOLE[input.place as PostPlace])), true;
    case 'vault.view': return vault.view();
    case 'vault.choose': {
      if (input) {
        if (!(await foundVaults(OBSIDIAN_LIST())).some((v) => v.path === input.path)) throw Error('Obsidian does not know this vault any more. Choose its folder yourself.');
        return vault.choose(input.path).finally(vaultMoved);
      }
      const chosen = await dialog.showOpenDialog(mainWindow!, { title: 'Choose your Obsidian vault', properties: ['openDirectory', 'dontAddToRecent'] });
      return chosen.canceled || !chosen.filePaths[0] ? vault.view() : vault.choose(chosen.filePaths[0]).finally(vaultMoved);
    }
    case 'vault.forget': return vault.forget().finally(vaultMoved);
    case 'vault.read': return vault.read(input.path, input.on).finally(() => brain.sync());
    case 'brain.view': return brain.view();
    case 'brain.vaults': return foundVaults(OBSIDIAN_LIST());
    case 'brain.folders': return brain.folders();
    case 'brain.plugin': {
      if (input.do === 'add') return obsidian.add();
      if (input.do === 'remove') return obsidian.remove();
      if (input.do === 'pair') obsidian.pair();
      return obsidian.view();
    }
    case 'brain.facts': {
      if (input.do === 'on' || input.do === 'off') repository.saveSetting('brain.facts', input.do === 'on');
      else if (input.do !== 'look') facts.answer(input.id, input.do === 'yes');
      return factsView();
    }
    case 'brain.show': return brain.show(input.folders);
    case 'brain.find': return brain.find(input.words, input.notes);
    case 'brain.open': return brain.open(input.id);
    case 'vault.write': return vault.write(input);
    case 'vault.diary': vault.diary!.set(input); return vault.view();
    case 'vault.diaryNow': vault.diary!.writeNow(); return vault.view();
    case 'vault.account': return vault.account(input.key, input.answer, input.chatId);
    case 'vault.suggestion': return vault.away(input.id);
    case 'vault.chat': return { ...vault.chat(input.chatId), facts: factsUsed(repository, input.chatId) };
    case 'vault.open': return vault.open(input.id);
    case 'memory.state': return memory.viewOf(input.chatId);
    case 'memory.page': return memory.page();
    case 'memory.configure': memory.configure(input.enabled); await memory.revoke(); return memory.page();
    case 'memory.user': memory.user.change(input); return memory.page();
    case 'memory.main': memory.main.change(input); return memory.page();
    case 'memory.project':
      memory.change(input.project, input.change);
      if (!['pin', 'answer', 'rule-add', 'rule-remove'].includes(input.change.action)) await memory.revoke();
      return memory.page();
    case 'memory.answer': memory.answer(input.chatId, input.id, input.yes); return memory.viewOf(input.chatId);
    case 'recipe.make':
      // Recipes go to agents in every project.
      if (vault.has(input.chatId)) throw Error('This conversation holds notes from your vault, so Milo makes no recipe of it: recipes go to agents in all your projects.');
      notebook.sync(input.chatId); return recipes.make(input.chatId);
    case 'recipe.list': return recipes.list();
    case 'recipe.change': return recipes.change(input);
    case 'record.points': notebook.sync(input.chatId); return notebook.record.points(input.chatId);
    case 'record.change': return notebook.record.change(input.chatId, input.change);
    case 'record.unfinished':
      if (cliRuntimes.busy(input.chatId) || agents?.busyFor(input.chatId)) return null;
      notebook.sync(input.chatId);
      return notebook.record.unfinished(input.chatId);
    case 'record.close': return notebook.record.close(input.chatId, input.last);
    case 'notebook.page': return notebook.page(input.project, input.search);
    case 'notebook.notes': return notebook.notes(input.chatId);
    case 'notebook.change': return notebook.change(input.chatId, input.change);
    case 'notebook.keep':
      notebook.keep(input.chatId, input.out);
      if (input.out) await records.dropAll('notebook', repository);
      return true;
    case 'memory.saved':
      memory.saved(input.chatId, input.action);
      if (input.action === 'undo') await memory.revoke();
      return memory.viewOf(input.chatId);
    case 'project.remember': {
      const project = conversationProjects.get(input.chatId);
      if (project.kind !== 'folder') throw Error('This conversation has no project. Choose one at the top of the conversation first.');
      projectIntel.noteFor(project.path, { action: 'add', text: input.text });
      return project.name;
    }
    case 'project.choices': return conversationProjects.choices();
    case 'project.setForChat': {
      if (input.target.kind === 'path') workspace.remember(input.target.path);
      conversationProjects.set(input.chatId, input.target);
      return projectView(input.chatId);
    }
    case 'project.newLocation': return newProjectLocation();
    case 'project.createForChat': {
      const location = takeDirectory(input.locationToken) ?? newProjectLocation();
      const project = conversationProjects.create(input.chatId, input.name, location);
      if (project.kind === 'folder') workspace.remember(project.path);
      repository.saveSetting('projects.location', location);
      return projectView(input.chatId);
    }
    case 'project.chooseFolder': {
      const chosen = await dialog.showOpenDialog(mainWindow!, { title: 'Choose this conversation’s project folder', properties: ['openDirectory', 'dontAddToRecent'] });
      if (chosen.canceled || !chosen.filePaths[0]) return null;
      workspace.remember(chosen.filePaths[0]);
      conversationProjects.set(input.chatId, { kind: 'path', path: chosen.filePaths[0] });
      if (input.projectId) {
        const project = repository.project(input.projectId);
        repository.updateProject(project.id, project.name, project.description, selectedDirectory(chosen.filePaths[0]));
        repository.updateChat({ id: input.chatId, projectId: project.id });
      }
      return projectView(input.chatId);
    }
    case 'project.image': {
      // The conversation's own folder; conversations from before v0.10.6 may have used the shared chat folder.
      const roots = [conversationProjects.root(input.chatId).root];
      const legacy = join(app.getPath('userData'), 'cli-runtimes', 'chat-only');
      if (repository.runtimeSessions(input.chatId).some((r) => r.directory?.toLowerCase() === legacy.toLowerCase())) roots.push(legacy);
      let last: Error | null = null;
      for (const root of roots)
        try {
          return await readImageIn(root, input.path);
        } catch (e) {
          last = e as Error;
        }
      throw last || new Error('Image not found.');
    }
    case 'project.showInTools': {
      const p = conversationProjects.get(input.chatId);
      if (p.kind !== 'folder') throw new Error('This conversation has no project.');
      return showInTools(p, input.quiet);
    }
    case 'home.agents': return home.agents();
    case 'home.usage': return home.usage();
    case 'usage.view': {
      const rests = new FreeRests(repository).list();
      return { plans: await home.plans(), free: freeServices().services.map((s) => ({ ...s, rests: rests.filter((r) => r.id === s.id || r.id.startsWith(`${s.id}/`)) })) };
    }
    case 'github.graph': return github.graph();
    case 'github.account': return github.account();
    case 'github.signIn': return github.signIn(input.token);
    case 'github.signOut': return github.signOut();
    case 'github.repos': return github.repos(input.page);
    case 'github.repo': return github.repository(input.repo);
    case 'github.list': return github.list(input.repo, input.part, input.page, input);
    case 'github.item': return github.item(input.repo, input.part, input.id);
    case 'github.project': return github.project(githubFolder(input));
    case 'github.save': return github.save(githubFolder(input, true), input.message);
    case 'github.publish': return github.publish(githubFolder(input, true), input);
    case 'github.push': return github.push(githubFolder(input), input.anyway);
    case 'hub.switchBranch': {
      // The conversation's own project (v0.10.6); without a conversation, the folder open in the tools.
      const scope = input.chatId ? hub.scope(input.chatId) : null;
      if (scope && scope.kind !== 'folder') throw new Error('No project selected. Select a project to switch its branch.');
      if (scope && !scope.available) throw new Error(scope.error);
      const root = scope ? scope.path : workspace.root(workspace.snapshot().activeId || '');
      const running = cliRuntimes.activeRuns().find((r) => r.running);
      const busy = agents?.running ? 'OpenCode is working.' : running ? `${running.runtime === 'claude-code' ? 'Claude Code' : running.runtime === 'codex' ? 'Codex' : 'Cursor'} is working.` : null;
      return hub.switchBranch(root, input.branch, Boolean(input.remote), { busy, unsaved: !scope || scope.inTools ? dirtyFiles : 0 });
    }
    case 'hub.diff': {
      const scope = hub.scope(input.chatId);
      if (!scope || scope.kind !== 'folder' || !scope.available) throw new Error('No project selected. Select a project to view its changes.');
      return hub.diff(scope.path, input.path);
    }
    case 'hub.openWorktree': {
      if (input.chatId) {
        // Use the worktree for this conversation (its project changes, visibly; the tools stay as they are).
        const scope = hub.scope(input.chatId);
        if (!scope || scope.kind !== 'folder' || !scope.available) throw new Error('No project selected.');
        const target = await hub.worktree(scope.path, input.path);
        if (!target) throw new Error('That folder is not one of this repository’s worktrees.');
        if (target.current) return true;
        workspace.remember(target.path);
        conversationProjects.set(input.chatId, { kind: 'path', path: target.path });
        return true;
      }
      const s = workspace.snapshot();
      const active = s.recent.find((x) => x.id === s.activeId);
      if (!active) throw new Error('Open a folder first.');
      const target = await hub.worktree(active.path, input.path);
      if (!target) throw new Error('That folder is not one of this repository’s worktrees.');
      if (target.current) return true;
      if (agents.running || cliRuntimes.activeRuns().some((r) => r.running)) throw new Error('Stop the agent at work before switching folders.');
      if (dirtyFiles || terminals.count) {
        const result = await dialog.showMessageBox(mainWindow!, {
          type: 'warning',
          title: 'Open worktree?',
          message: 'Open this worktree and close the current folder’s terminals?',
          detail: `${dirtyFiles} unsaved file(s). Discard unsaved changes and stop active shell processes only if you are ready.`,
          buttons: ['Stay here', 'Open worktree'],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        });
        if (result.response !== 1) return false;
      }
      await agents.disconnect();
      workspace.select(target.path);
      nothingUnsaved();
      terminals.closeAll();
      return true;
    }
  }
}

/** Linux and macOS, where Milo is only developed, cannot show an .ico by the clock. */
const ownIcon = () => {
  const file = process.platform === 'win32' ? 'milo.ico' : 'milo-32.png';
  return app.isPackaged ? join(process.resourcesPath, 'milo.ico') : join(app.getAppPath(), 'resources/brand', file);
};
let appIcon: AppIcon | undefined;
const miloIcon = () => appIcon?.path || ownIcon();
/** A phone app from before the moving background knows nothing of it, so what is set here stays. */
const studioFrom = (given: ThemeStudio | PlainStudio): ThemeStudio => {
  if (given.version === 5) return given;
  const { theme, themeStudio } = repository.preferences();
  return { ...studioForLegacy(theme, themeStudio), ...given, version: 5 };
};
const iconTheme = (): [ThemeStudio, boolean] => {
  const { theme, themeStudio } = repository.preferences();
  return [studioForLegacy(theme, themeStudio), !nativeTheme.shouldUseDarkColors];
};
/** Milo's icon follows the theme. Tests and copies run from the source leave the shortcuts on this computer alone. */
function dressMilo() {
  if (process.platform !== 'win32') return;
  // Windows cannot always name these folders, and Milo opens without them just as well.
  const place = (name: 'appData' | 'desktop', inside = '') => {
    try {
      return [join(app.getPath(name), inside, 'Milo.lnk')];
    } catch {
      return [];
    }
  };
  appIcon = new AppIcon({
    folder: join(app.getPath('userData'), 'icon'),
    own: ownIcon(),
    use: (icon) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setIcon(icon);
      background?.wear(icon);
    },
    ...(app.isPackaged && !process.env.MILO_TEST_DATA
      ? {
          shortcuts: {
            files: [...place('appData', 'Microsoft/Windows/Start Menu/Programs'), ...place('appData', 'Microsoft/Internet Explorer/Quick Launch/User Pinned/TaskBar'), ...place('desktop')],
            program: process.execPath,
            read: (file: string) => shell.readShortcutLink(file),
            write: (file: string, icon: string) => void shell.writeShortcutLink(file, 'update', { target: process.execPath, icon, iconIndex: 0 }),
          },
        }
      : {}),
  });
  appIcon.set(...iconTheme());
  nativeTheme.on('updated', () => appIcon!.soon(iconTheme));
}
function createWindow() {
  const saved = restoreBounds(
    repository.setting<WindowState | null>('window', null),
    screen.getAllDisplays().map((d) => d.workArea),
  );
  mainWindow = new BrowserWindow({
    ...saved,
    minWidth: 900,
    minHeight: 640,
    show: false,
    backgroundColor: '#141414',
    title: 'Milo',
    icon: miloIcon(),
    titleBarStyle: 'hidden',
    titleBarOverlay: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(here, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
      spellcheck: false,
    },
  });
  const window = mainWindow;
  window.webContents.setZoomFactor(repository.preferences().zoomFactor || 1);
  window.webContents.once('did-finish-load', () =>
    window.webContents.setZoomFactor(repository.preferences().zoomFactor || 1),
  );
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !input.control) return;
    if (['+', '=', 'Add', '-', 'Subtract', '0'].includes(input.key)) {
      event.preventDefault();
      changeZoom(
        input.key === '0' ? 'reset' : ['-', 'Subtract'].includes(input.key) ? 'out' : 'in',
      );
    }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (!isTrustedFrame(url, devURL)) event.preventDefault();
  });
  window.webContents.on('will-redirect', (event, url) => {
    if (!isTrustedFrame(url, devURL)) event.preventDefault();
  });
  window.webContents.on('will-attach-webview', (event) => event.preventDefault());
  window.webContents.on('render-process-gone', () => {
    preview.close();
    terminals.closeAll();
    void agents.disconnect().catch(() => {});
    dirtyFiles = 0;
    asks.drop();
    // Opening the hidden window again loads it afresh.
    if (!window.isDestroyed() && !windowHidden)
      dialog.showErrorBox(
        'Milo renderer stopped',
        'Please close and reopen Milo. Your saved data is preserved.',
      );
  });
  window.webContents.on('did-fail-load', (_event, code, _description, _url, isMainFrame) => {
    if (isMainFrame && code !== -3)
      dialog.showErrorBox(
        'Milo could not load',
        'The application interface could not be loaded. Reinstall Milo if the problem persists. Saved data will be retained.',
      );
  });
  window.once('ready-to-show', () => {
    // Normalize the DWM frame after construction; otherwise Windows can add two pixels per restart.
    const initial = window.getBounds();
    window.setBounds({
      x: saved.x ?? initial.x,
      y: saved.y ?? initial.y,
      width: saved.width,
      height: saved.height,
    });
    // Started together with Windows: Milo waits by the clock.
    if (process.argv.includes(WITH_WINDOWS) && background?.shown) {
      windowHidden = true;
      return;
    }
    if (saved.maximized) window.maximize();
    window.show();
  });
  window.on('focus', () => updater?.back());
  window.on('close', saveWindow);
  window.on('close', (event) => {
    if (approvedClose) return;
    // A second close while it is hidden comes from outside, such as an installer that wants Milo to end.
    if (!quitting && !windowHidden && keepsRunning()) {
      event.preventDefault();
      windowHidden = true;
      if (window.isFullScreen()) window.setFullScreen(false);
      window.hide();
      push({ type: 'hidden' });
      if (!repository.setting('background.told', false)) {
        repository.saveSetting('background.told', true);
        notify('always', 'Milo keeps running', 'Your agents go on with their work. Click Milo’s icon by the clock to open it again or to quit.');
      }
      return;
    }
    const running = quitting ? [] : atWork();
    if (!dirtyFiles && !terminals.count && !agents.running && !running.length) return;
    event.preventDefault();
    if (windowHidden) openMilo();
    void dialog
      .showMessageBox(window, {
        type: 'warning',
        title: 'Close workspace?',
        message: 'Close Milo?',
        detail: `${dirtyFiles} unsaved file(s), ${terminals.count} running terminal(s). ${workLine(atWork())}. Closing discards unsaved edits, and stops the terminals and agents.`,
        buttons: ['Keep working', 'Close Milo'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      })
      .then((result) => {
        if (result.response === 1) {
          approvedClose = true;
          unsavedText().drop();
          void goodbye().then(() => window.close());
        } else stayOpen();
      });
  });
  // Windows is shutting down or signing out: nobody is there to answer a question.
  window.on('session-end', () => {
    installer = null;
    approvedClose = true;
    app.quit();
  });
  let timer: ReturnType<typeof setTimeout>;
  const scheduleSave = () => {
    clearTimeout(timer);
    timer = setTimeout(saveWindow, 250);
  };
  window.on('resize', scheduleSave);
  window.on('move', scheduleSave);
  window.on('closed', () => {
    approvedClose = true;
    clearTimeout(timer);
    mainWindow = null;
  });
  if (devURL) void window.loadURL(devURL);
  else void window.loadURL('milo://app/index.html');
}

if (ownInstance)
  app
    .whenReady()
    .then(async () => {
      mkdirSync(app.getPath('userData'), { recursive: true });
      applicationLogs = new ApplicationLogs(app.getPath('userData'), new Set(Object.keys(schemas)));
      // A copy that the user brought back takes its place before anything is opened. Nothing else may start when that stops halfway.
      try {
        finishRestore(app.getPath('userData'));
      } catch (e) {
        dialog.showErrorBox('Milo could not finish bringing back your copy', `Another program may hold a file of Milo. Close it or restart the computer, and then open Milo again: it goes on where it was. Nothing is lost.\n\n${(e as Error).message}`);
        approvedClose = true;
        app.exit(1);
        return;
      }
      repository = new Repository(join(app.getPath('userData'), 'milo.sqlite3'));
      workspace = new WorkspaceService(repository);
      const own = ['auto-work', 'team-work'].map((n) => join(app.getPath('userData'), n).toLowerCase() + sep);
      workspace.passing = (folder) => own.some((o) => folder.toLowerCase().startsWith(o)) || Boolean(conversationProjects?.forChatOnly(folder));
      antigravityCredentials = new AntigravityCredentials(join(app.getPath('userData'), 'credentials'),id=>{connectionProfiles.credentialsChanged(id);antigravity.disconnectProfile(id);closeProfileTerminals(id,keyTerminals.get(id));});
      await antigravityCredentials.load();
      connectionProfiles=new ConnectionProfiles(repository,id=>antigravityCredentials.state(id).keyPresent);
      antigravity = new AntigravityService(repository, workspace, undefined, undefined, {
        profileRoot: join(app.getPath('userData'), 'antigravity-gemini'),
        profiles:connectionProfiles,environmentFor:id=>antigravityCredentials.environment(id),redact:text=>antigravityCredentials.redact(text),
        get environment() { return antigravityCredentials.environment(); },
      });
      nativeInstaller=new AntigravityInstaller(join(app.getPath('userData'),'cli-install-staging'),join(process.env.LOCALAPPDATA||app.getPath('userData'),'agy','bin','agy.exe'));
      antigravitySetup = new AntigravitySetup({
        installer: nativeInstaller,
        detect: () => antigravity.detect(),
        approveInstallation: async () => (await dialog.showMessageBox(mainWindow!, {
          type: 'question', title: 'Install Antigravity CLI?',
          message: 'Download and install Google’s official CLI for this Windows user?',
          detail: 'Milo verifies the published SHA-512 and checks any Windows signature before running the CLI. Installation requires no administrator access.',
          buttons: ['Cancel', 'Install official CLI'], defaultId: 0, cancelId: 0,
        })).response === 1,
        confirmAccountAction: async (action, active) => {
          const switching = action === 'switch-account';
          const title = switching ? 'Change the Google account in Antigravity?' : 'Sign out of Antigravity?';
          const sessions = active
            ? `${active} open Gemini Enterprise conversation${active === 1 ? '' : 's'} in Milo will be stopped; ${active === 1 ? 'its' : 'their'} history stays saved. `
            : '';
          const next = switching ? 'Milo then opens Google sign-in so you can choose another account. ' : '';
          return (await dialog.showMessageBox(mainWindow!, {
            type: 'warning', title, message: title,
            detail: `Antigravity CLI keeps one Google sign-in for this Windows user, shared with Google’s other Antigravity apps on this PC. Signing out affects them too. ${sessions}${next}Milo chats, drafts, projects, files, OpenCode and API-key connections are not changed.`,
            buttons: ['Cancel', switching ? 'Sign out and change account' : 'Sign out'], defaultId: 0, cancelId: 0,
          })).response === 1;
        },
        googleSessions: () => antigravity.googleSessions(),
        stopGoogleSessions: () => antigravity.stopGoogleSessions(),
        openTerminal: async (executable, args) => {
          // A stable, empty Milo folder: sign-in needs no project and never runs in one.
          const signinRoot = join(app.getPath('userData'), 'antigravity-signin');
          await mkdir(signinRoot, { recursive: true });
          const plan = planAntigravityTerminal('signin', { executable, signinRoot });
          // Wide columns keep the CLI's sign-in link on one line; the tab refits on attach.
          const info = terminals.startProgram(plan.file, plan.args, plan.cwd, 240, 30, scrubbedCliEnvironment());
          // The tab owns the session: closing the tab ends it.
          toolLaunches.add({
            id: `terminal:agy-signin:${randomUUID()}`,
            request: randomUUID(),
            kind: 'terminal',
            title: 'Antigravity sign-in',
            profile: 'antigravity-signin',
            terminal: info,
          });
          return {
            info,
            exited: terminals.exited(info.id),
            output: () => { try { return terminals.output(info.id); } catch { return ''; } },
            running: () => terminals.isRunning(info.id),
            close: () => { try { terminals.close(info.id); } catch {} },
          };
        },
        openBrowser: async (url) => {
          const checked = validAuthorizationUrl(url);
          if (!checked) throw Error('Milo opens only Google’s own sign-in page.');
          // OAuth always uses the system browser, never an embedded Electron view.
          await shell.openExternal(checked);
        },
        signOut: (executable, progress) => signOutOfCli(executable, app.getPath('temp'), progress),
      });
      // Antigravity has no status command: publish what its own operations report (deduplicated).
      setInterval(() => accountHub.set(antigravityAccountStatus(antigravitySetup.snapshot())), 1000).unref();
      const cliSecrets = new CliRuntimeSecrets(join(app.getPath('userData'), 'credentials'));
      await cliSecrets.load();
      // v0.10.3: local telemetry, the execution event log, workspace leases and project intelligence.
      telemetry = new TelemetryService(repository, (text) => antigravityCredentials.redact(text), async (name, content) => {
        const target = await dialog.showSaveDialog(mainWindow!, { title: 'Export performance data', defaultPath: name, properties: ['showOverwriteConfirmation', 'dontAddToRecent'] });
        if (target.canceled || !target.filePath) return null;
        writeFileSync(target.filePath, content, 'utf8');
        return target.filePath;
      });
      leases = new ExecutionLeases(repository, (e) => {
        try {
          telemetry.event({ executionId: null, ...e });
        } catch {}
      });
      // A lease left by an earlier Milo process: it ended while an agent was working in that folder.
      for (const lost of leases.recoverInterrupted())
        try {
          repository.addRuntimeMessage(lost.chatId, 'assistant', `_Interrupted: Milo closed unexpectedly while ${runtimeLabel[lost.runtime as keyof typeof runtimeLabel] || lost.runtime} was working (started ${new Date(lost.acquiredAt).toLocaleString()}). Its last operations may be incomplete and were not replayed. Check the project state (Git changes, tests) before continuing._`, { runtime: lost.runtime as 'codex' | 'claude-code' | 'cursor', state: 'error' });
        } catch {}
      projectIntel = new ProjectIntelService(repository, {
        root: (id) => workspace.root(id),
        redact: (text) => antigravityCredentials.redact(text),
        event: () => {},
        outcomes: (workspaceId) =>
          telemetry.summary({ workspaceId }).recent.map((r) => ({ at: r.endedAt, runtime: r.runtime, model: r.model, outcome: r.outcome, evidence: r.evidence.status, reason: r.evidence.reason })),
      });
      // The project a conversation belongs to, also while its agent works in a copy of it.
      const projectRoot = (chatId: string, workspaceId?: string) => {
        const home = repository.setting<string | null>(PROJECT_HOME(chatId), null);
        if (home) return home;
        const project = conversationProjects.get(chatId);
        // A conversation that never chose a project has none, except OpenCode's, which works in the open folder.
        return project.kind === 'folder' ? project.path : project.source === 'default' && workspaceId && antigravity.runtime(chatId) === 'opencode' ? workspace.root(workspaceId) : null;
      };
      const vaultChats = (since: string, until: string): ChatPage[] => repository.snapshot().chats.filter((c) => c.updatedAt > since && mainConversation(c.id) === c.id).flatMap((c) => {
          const { messages } = repository.chat(c.id);
          const last = messages.at(-1)?.createdAt || '';
          if (last <= since || last > until) return [];
          const root = projectRoot(c.id);
          return [{ id: c.id, title: c.title, project: root ? projectName(root) : null, projectId: root ? ProjectIntelService.key(root) : null, apart: Boolean(root && memory.apart(ProjectIntelService.key(root))), messages }];
        });
      vault = new VaultService(repository, {
        file: join(app.getPath('userData'), 'vault-index.sqlite3'),
        main: (chatId) => ['auto', 'team', 'sidechat'].map((k) => repository.setting<string | null>(`${k}.parent/${chatId}`, null)).find(Boolean) || chatId,
        auto: (chatId) => Boolean(auto?.view(chatId).run),
        reader: vaultReader,
        accounts: () => [
          ...(['claude-code', 'codex'] as const).flatMap((runtime) => [
            ...cliRuntimes.namedAccounts(runtime).map((a) => ({ key: `${runtime}:${a.route}`, name: vaultName(runtime, a.route) })),
            ...(accountHub.snapshot().accounts.some((a) => a.runtime === runtime && a.route === 'api-key' && a.state === 'signed-in') ? [{ key: `${runtime}:api-key`, name: vaultName(runtime, 'api-key') }] : []),
          ]),
          ...Object.entries(PLAN_PROVIDERS).filter(([id]) => connectedHere().includes(id)).map(([id, name]) => ({ key: `opencode:${id}`, name: `${name} in OpenCode` })),
        ],
        clean: (text) => redactSecrets(text, (s) => antigravityCredentials.redact(s)).text,
        label: (runtime) => runtimeLabel[runtime as CliRuntimeId] || (runtime === 'antigravity' ? 'Antigravity' : 'OpenCode'),
        projects: () => memory.page().projects.map((p) => ({ id: p.id, name: p.name, apart: !p.shared, rules: p.rules.map((r) => r.text), entries: p.entries })),
        chats: vaultChats,
        open: (url) => shell.openExternal(url),
        changed: (chatId) => push({ type: 'vault', chatId }),
        ...(process.env.MILO_TEST_DATA ? { writeMs: 300 } : {}),
      });
      brain = new Brain(repository, {
        file: join(app.getPath('userData'), 'brain.sqlite3'),
        vault: vault.chosen,
        clean: (text) => redactSecrets(text, (s) => antigravityCredentials.redact(s)).text,
        open: (url) => shell.openExternal(url),
        changed: () => push({ type: 'brain' }),
      });
      facts = new Facts(join(app.getPath('userData'), 'facts.sqlite3'), (text) => redactSecrets(text, (s) => antigravityCredentials.redact(s)).text !== text);
      obsidian = new ObsidianLink(repository, {
        pipe: pipeOf(process.env.MILO_TEST_DATA || homedir()),
        source: app.isPackaged ? join(process.resourcesPath, 'obsidian') : join(app.getAppPath(), 'resources', 'obsidian'),
        vault: vault.place,
        touched: () => brain.touched(),
        show: async (rel) => {
          const id = await brain.idOf(rel);
          openMilo();
          if (id === null) return 'This note is not in the picture. In Milo, open Second brain, Options, Choose folders.';
          push({ type: 'brain-note', id });
        },
        ask: askAboutNote,
        changed: () => push({ type: 'brain' }),
      });
      obsidian.listen();
      notebook = new Notebook(repository, {
        vault: vault.gate,
        redact: (text) => antigravityCredentials.redact(text),
        place: (chatId) => {
          const root = projectRoot(chatId);
          return root ? ProjectIntelService.key(root) : '';
        },
        own: (chatId) => !repository.isIncognito(chatId) && !['auto.parent', 'team.parent', 'sidechat.parent'].some((k) => repository.setting(`${k}/${chatId}`, null)),
      });
      const projectName = (root: string) => repository.projectFolders().find((p) => sameDirectory(p.directory, root))?.name || path.basename(root);
      recipes = new Recipes(repository, {
        clean: (text) => redactSecrets(text, (s) => antigravityCredentials.redact(s)).text,
        project: (chatId) => {
          const root = projectRoot(chatId);
          return root ? { id: ProjectIntelService.key(root), name: projectName(root) } : null;
        },
        apart: (project) => memory.apart(project),
        run: (chatId) => auto?.run(chatId) || null,
        record: (chatId) => notebook.record.points(chatId),
      });
      memory = new ProjectMemory(repository, {
        vault: vault.gate,
        notebook,
        recipes,
        root: projectRoot,
        name: projectName,
        redact: (text) => antigravityCredentials.redact(text),
        note: (root, change) => projectIntel.noteFor(root, change),
        notes: (root) => projectIntel.userOf(root).notes.map(({ id, text }) => ({ id, text })),
        folders: () => repository.projectFolders().map((p) => p.directory),
        file: async (chatId, text, name = 'memory') => {
          const file = records.file(chatId, name);
          await records.write(file, text);
          HandoffService.readable(repository, chatId, [file]);
          return file;
        },
        dropFiles: () => records.dropAll('memory', repository),
        hasFile: (chatId) => repository.setting<string[]>(`chat.readableFiles/${chatId}`, []).includes(records.file(chatId, 'memory')),
        window: (chatId, runtime) => (runtime === 'opencode' ? agents?.contextWindowFor(chatId)?.tokens ?? null : null),
      });
      /** Milo's notes stay away from a service that may learn, except those of a project that the user opened to such services. */
      const reachOf = (chatId: string, learns: boolean): Reach => {
        const step = repository.setting<string | null>(`auto.parent/${chatId}`, null);
        const opened = auto?.shares(step || repository.setting<string | null>(`team.parent/${chatId}`, null) || repository.setting<string | null>(`sidechat.parent/${chatId}`, null) || chatId) === true;
        return opened && (learns || step) ? 'own' : learns ? 'none' : 'all';
      };
      /** Everything an agent has to hear besides the user's message, whichever agent it is. */
      const remind = (chatId: string, workspaceId: string | undefined, runtime: CodingRuntime, queued: string | null, asked: string, learns = false) => withRich(repository, chatId, runtime, Boolean(queued), withPosts((link, signal) => media.readPost(link, signal), asked, !['auto.parent', 'team.parent', 'sidechat.parent'].some((k) => repository.setting(`${k}/${chatId}`, null)), reminded(chatId, workspaceId, runtime, queued, asked, learns), undefined, (addresses, ms) => (postPictures ??= postLooker()).tell(addresses, runtime === 'opencode' && !repository.isIncognito(chatId), ms, new AbortController().signal)));
      const reminded = async (chatId: string, workspaceId: string | undefined, runtime: CodingRuntime, queued: string | null, asked: string, learns = false) => {
        const reach = runtime === 'opencode' ? reachOf(chatId, learns) : 'all';
        // It could open what another agent of this conversation was given.
        if (reach !== 'all') await records.drop(chatId, ['memory', 'notebook'], repository);
        // Neither the memory nor the vault says anything here, and neither hears of it.
        if (repository.isIncognito(chatId)) return team.remind(chatId, chatSkills.remind(chatId, workspaceId, runtime, handoffs.remind(chatId, workspaceId, runtime, queued, reach)));
        const known = vault.during(chatId, runtime, () => memory.remind(chatId, workspaceId, runtime, handoffs.remind(chatId, workspaceId, runtime, queued, reach), asked, reach));
        const noted = vault.remind(chatId, runtime, known, asked, smallShare(runtime === 'opencode' ? agents?.contextWindowFor(chatId)?.tokens : null));
        const facted = withFacts(repository, facts, chatId, runtime, factsOn() && !learns && vault.factsFor(chatId, runtime), asked, noted, () => push({ type: 'vault', chatId }));
        return team.remind(chatId, chatSkills.remind(chatId, workspaceId, runtime, facted));
      };
      versions = new AgentVersions(repository, { changed: (agent) => agent !== 'opencode' && cliRuntimes.versionChanged(agent) });
      cliRuntimes = new CliRuntimeService(repository, workspace, cliSecrets, {
        versions,
        approvals: approvalServer,
        dataRoot: join(app.getPath('userData'), 'cli-runtimes'),
        openUrl: async (url) => {
          const checked = validCodexLoginUrl(url);
          if (!checked) throw Error('Milo opens only the provider’s own sign-in page.');
          await shell.openExternal(checked);
        },
        // Verification harness only: never set for an ordinary profile.
        executionOverride: Boolean(process.env.MILO_TEST_DATA && process.env.MILO_VERIFY_CLI_EXECUTION === '1'),
        publish: (status) => accountHub.set(status),
        unpublish: (runtime, route) => accountHub.remove(runtime, route),
        telemetry,
        leases,
        // Created later in startup; read on each turn.
        plugins: () => plugins ?? null,
        projects: () => conversationProjects ?? null,
        recover: async (chatId, workspaceId, runtime, exclude) => {
          const own = await handoffs.recover(chatId, workspaceId, runtime, exclude);
          const main = SideChatService.isSide(repository, chatId) ? await sideChats.again(chatId, workspaceId) : null;
          if (!own && !main) return null;
          return { text: [own?.text || '[Milo context recovery: this is a new session.]', repository.isIncognito(chatId) ? null : memory.again(chatId, workspaceId), await chatSkills.again(chatId, workspaceId, runtime), RICH_NOTE, main].filter(Boolean).join('\n\n'), files: repository.setting<string[]>(`chat.readableFiles/${chatId}`, []) };
        },
        unattended: (chatId) => auto?.unattended(chatId) ?? team?.unattended(chatId) ?? null,
        guard: (chatId, runtime) => vault.guard(chatId, runtime),
        remind,
        learn: (chatId, runtime, report, files) => {
          if (repository.isIncognito(chatId)) return;
          memory.learn(chatId, runtimeLabel[runtime], report, files);
          notebook.learn(chatId, report);
          vault.learn(chatId, runtimeLabel[runtime], report?.vault);
          if (report?.recipe && !vault.has(chatId)) recipes.learn(chatId, runtimeLabel[runtime], report.recipe);
        },
        turn: (n) => agentNews.tell(n),
        ...(process.env.MILO_TEST_DATA && process.env.MILO_TEST_TURN_TIMING
          ? { timing: { quietAfterMs: Number(process.env.MILO_TEST_TURN_TIMING.split(',')[0]), stopConfirmMs: Number(process.env.MILO_TEST_TURN_TIMING.split(',')[1]) } }
          : {}),
      });
      leases.liveness(['codex', 'claude-code', 'cursor'], (chatId) => cliRuntimes.busy(chatId) !== null);
      // Restore earlier connections in the background: each CLI's own status check, after the window is up.
      setTimeout(() => cliRuntimes.restoreConnections(), 2000).unref();
      jev = new JevService(repository, join(app.getPath('userData'), 'credentials'));
      await jev.load();
      // Whole-conversation records agents may read when a switch cannot carry everything.
      records = new ContextArchive(join(app.getPath('userData'), 'conversation-records'));
      const windowOf = (chatId: string, runtime: CliRuntimeId) => {
        const reported = cliRuntimes.contextWindow(chatId, runtime);
        const assumed = ASSUMED_WINDOW[runtime];
        return reported || (assumed ? { tokens: assumed, source: `assumed until ${runtimeLabel[runtime]} reports its own after a first reply` } : null);
      };
      handoffs = new HandoffService(repository, workspace, {
        archive: records,
        notebook,
        documents: (messages, budget) => attachments.documents(messages, budget),
        runtimeOf: (chatId) => antigravity.runtime(chatId),
        projectScope: (chatId) => {
          const project = conversationProjects.get(chatId);
          const state = workspace.snapshot();
          const active = state.recent.find((item) => item.id === state.activeId);
          const key = projectKey(project);
          return { key, workspaceId: project.kind === 'folder' && project.available && active && sameDirectory(project.path, active.path) ? active.id : undefined };
        },
        busy: (chatId) => cliRuntimes.busy(chatId) || (agents?.busyFor(chatId) ? 'OpenCode is still working on this conversation. Let it finish, or stop it, then switch.' : null),
        unsaved: () => dirtyFiles,
        redact: (text) => antigravityCredentials.redact(text),
        openCodeSession: (chatId) => repository.chat(chatId).chat.agentSessionId || null,
        projectProfile: async (workspaceId) => {
          const profile = projectIntel.profile(workspaceId);
          return profile ? { profile, stale: (await projectIntel.freshness(workspaceId, profile)).status !== 'fresh', user: projectIntel.user(workspaceId) } : null;
        },
        memory: (chatId, workspaceId, runtime) => memory.preview(chatId, workspaceId, runtime),
        projectNotes: (chatId, workspaceId) => {
          const root = projectRoot(chatId, workspaceId);
          return root ? projectIntel.userOf(root).notes.map((n) => n.text) : null;
        },
        metrics: (m) => telemetry.handoffApproved(m),
        destination: async (runtime, chatId, model) => {
          if (runtime === 'antigravity')
            return { blocked: 'Coding with Antigravity is not available yet in Milo (its tool restrictions are not verified, and Google does not allow personal sign-in for third-party apps).', contextWindow: null, mode: null };
          if (runtime === 'opencode') {
            const window = agents?.contextWindowFor(chatId, model);
            return { ...(model && window ? { model: window.name } : {}), blocked: null, contextWindow: window?.tokens ?? null, windowSource: window?.source, mode: null };
          }
          const status = await cliRuntimes.status(runtime, false);
          if (!status.detection.installed) return { blocked: `${runtimeLabel[runtime]} is not installed. Choose it in the model picker to install and connect it first.`, contextWindow: null, mode: null };
          if (!status.gate.executionEnabled) return { blocked: status.gate.reason, contextWindow: null, mode: null };
          if (!status.account.signedIn && !status.keyPresent)
            return { blocked: `${runtimeLabel[runtime]} is not connected. Choose it in the model picker and Connect first; nothing was shared.`, contextWindow: null, mode: null };
          const window = windowOf(chatId, runtime);
          return { blocked: null, contextWindow: window?.tokens ?? null, windowSource: window?.source, mode: status.gate.workEnabled ? null : 'chat' };
        },
      });
      sideChats = new SideChatService(repository, {
        handoffs,
        runtimeOf: (chatId) => antigravity.runtime(chatId),
        busy: (chatId) => cliRuntimes.busy(chatId) || (agents?.busyFor(chatId) ? 'OpenCode is still working on this conversation.' : null),
        window: (chatId, runtime) => ((SIDE_RUNTIMES as readonly string[]).includes(runtime) ? windowOf(chatId, runtime as 'codex') : null),
        documents: (messages) => attachments.documents(messages),
        live: (chatId) => cliRuntimes.live(chatId) || agents?.live(chatId) || null,
        writeRecord: (file, text) => records.write(file, text),
      });
      folders = new ChatFolders(repository);
      incognito = new Incognito(repository, {
        remove: removeIncognito,
        openCode: async (id) => (await agents?.eraseSession(id)) ?? false,
        home: (s) => cliRuntimes.sessionHome(s),
      });
      tells = new Tells(repository, {
        watching: () => Boolean(mainWindow && !mainWindow.isDestroyed() && !windowHidden && mainWindow.isFocused()),
        idle: () => (process.env.MILO_TEST_DATA ? 0 : powerMonitor.getSystemIdleTime()),
        waiting: () => home.agents().filter((a) => a.asks).map((a) => a.chatId),
      });
      setInterval(() => void tellLimits(), 10 * 60_000).unref();
      conversationProjects = new ConversationProjects(repository, {
        dataRoot: join(app.getPath('userData'), 'cli-runtimes'),
        // Milo's own copies of a project are never offered to another conversation.
        recent: () => workspace.snapshot().recent.filter((w) => !workspace.passing(w.path)),
        toolsPath: () => {
          const s = workspace.snapshot();
          const open = s.recent.find((x) => x.id === s.activeId)?.path;
          if (!open || !workspace.passing(open)) return open || null;
          // A chat with a free model has its own folder open: the project from before is still the user's.
          return s.recent.find((w) => !workspace.passing(w.path) && existsSync(w.path))?.path ?? null;
        },
        busy: (chatId) =>
          cliRuntimes.busy(chatId) ||
          (agents?.busyFor(chatId) ? 'OpenCode is still working on this conversation.' : null) ||
          (['working', 'waiting', 'needs-you', 'paused'].includes(auto?.view(chatId).run?.status || '') ? 'Milo has an unfinished project in this conversation.' : null),
        detach: (chatId) => repository.forgetRuntimeSessions(chatId),
        ownPlace: ownFolders,
        placed: (chatId) => {
          const p = conversationProjects.get(chatId);
          if (p.kind === 'folder' && !workspace.passing(p.path)) workspace.remember(p.path);
          push({ type: 'project', chatId });
        },
        dropRecords: (chatId) => {
          void records.remove(chatId).catch(() => {});
          // Once the new project is saved, its notes belong there.
          setImmediate(() => {
            try {
              notebook.sync(chatId);
            } catch {}
          });
          void records.dropAll('notebook', repository);
        },
      });
      localCard = new LocalCard(repository, { memory: () => localSetup.memory(), ...(process.env.MILO_TEST_DATA ? { serve: async () => (globalThis as { miloTestServe?: () => unknown }).miloTestServe?.() } : {}) });
      autoOpenCode = new AutoOpenCode(repository, { left: leaveCopy, plugins: () => plugins, connection: openCodeConnection, card: cardInUse, projects: conversationProjects, unattended: (chatId) => auto.unattended(chatId) ?? team?.unattended(chatId) ?? null, leases, guard: guardOpenCode, remind: (chatId, _workspaceId, queued, asked, learns) => remind(chatId, undefined, 'opencode', queued, asked, learns) });
      team = new TeamService(repository, {
        agents: autoAgents(cliRuntimes, autoOpenCode, (model) => new AutoScores(repository).points('opencode', model) ?? 45),
        projects: conversationProjects,
        modeOf: (chatId) => repository.chat(chatId).interfaceMode || 'chat',
        context: async (chatId, helper, runtime) => {
          // The task itself is the last message by now.
          if (repository.chat(chatId).messages.filter((m) => m.role !== 'system').length < 2) return null;
          const pkg = await handoffs.sideContext(chatId, undefined, runtime, null, { strategy: 'smart' }, { record: { chatId: helper, name: 'main-conversation' }, team: true });
          if (pkg.record) {
            await records.write(pkg.record.file, pkg.record.text);
            HandoffService.readable(repository, helper, [pkg.record.file]);
          }
          return pkg.text;
        },
        attachments: { forAgent: (...a) => attachments.forAgent(...a), sentWith: (...a) => attachments.sentWith(...a) },
        places: join(app.getPath('userData'), 'team-work'),
        news: (chatId, title, text) => {
          agentNews.tell({ chatId, runtime: 'team', kind: 'finished', title, text });
        },
      });
      skills = new SkillService(repository, {
        root: join(app.getPath('userData'), 'skills'),
        titles: () => new Map(repository.snapshot().chats.map((c) => [c.id, c.title])),
        home: process.env.MILO_TEST_DATA ? null : app.getPath('home'),
        fetch: (url, init) => net.fetch(url, init),
      });
      chatSkills = new ChatSkills(repository, {
        skills,
        place: (chatId, workspaceId) => {
          if (repository.chat(chatId).interfaceMode !== 'work') return { reading: true };
          const root = projectRoot(chatId, workspaceId || workspace.snapshot().activeId || undefined);
          return root ? { root } : { blocked: 'Choose a project first. Milo puts the skills there for the agent.' };
        },
      });
      // Tests bring a small download and the words that are heard.
      const voiceTest = process.env.MILO_TEST_DATA && process.env.MILO_TEST_VOICE ? JSON.parse(process.env.MILO_TEST_VOICE) : null;
      onlineVoice = new OnlineVoice({
        repo: repository,
        secrets: new PluginSecrets(join(app.getPath('userData'), 'credentials', 'voice')),
        fetch: (url, init) => net.fetch(voiceTest?.services ? url.replace(/^https:\/\/[^/]+/, voiceTest.services) : url, init),
        get cloudflare() {
          return media.cloudflare;
        },
      });
      voice = new VoiceService(
        new VoiceModel(process.env.MILO_TEST_DATA && process.env.MILO_TEST_VOICE_MODEL || join(app.getPath('userData'), 'voice', 'parakeet-tdt-0.6b-v2'), (url, init) => net.fetch(url, init), voiceTest?.source),
        () => utilityProcess.fork(join(here, 'voice.js'), [], { serviceName: 'Milo voice typing', stdio: 'ignore', env: Object.fromEntries(['SystemRoot', 'TEMP', 'TMP', 'PATH'].flatMap((k) => (process.env[k] ? [[k, process.env[k]!]] : []))) }),
        voiceTest?.words,
        undefined,
        onlineVoice,
      );
      // Tests bring services of their own and a small stand-in for the speech model.
      const mediaTest = process.env.MILO_TEST_DATA && process.env.MILO_TEST_MEDIA ? JSON.parse(process.env.MILO_TEST_MEDIA) : null;
      const mediaModel = (folder: string, part: MediaPart, source: ModelSource) =>
        new VoiceModel(join(app.getPath('userData'), ['speech', 'voices'].includes(part) ? 'voice' : 'media', folder), (url, init) => net.fetch(url, init), mediaTest?.sources?.[part] || source, () => mediaMoved());
      const mediaProcess = (file: string, serviceName: string) => () => utilityProcess.fork(join(here, file), [], { serviceName, stdio: 'ignore', env: Object.fromEntries(['SystemRoot', 'TEMP', 'TMP', 'PATH'].flatMap((k) => (process.env[k] ? [[k, process.env[k]!]] : []))) });
      const [tuneModel, effectModel] = [mediaModel('stable-audio-3-small', 'music', MUSIC_MODEL), mediaModel('stable-audio-3-small-sfx', 'effects', EFFECTS_MODEL)];
      // They share the part that reads words and the part that writes sound.
      tuneModel.near = [effectModel];
      effectModel.near = [tuneModel];
      const humming = (words: string, rate: number) => ({ samples: new Float32Array(words.length * 1200).map((_v, i) => Math.sin(i / 20) * 0.3), rate });
      const material = new Material({
        editor: () => (mediaTest && 'editor' in mediaTest ? mediaTest.editor : findFfmpeg()),
        ear: { ready: () => voice.model.ready, words: ({ samples, rate }) => voice.times(samples, rate) },
        letters: () => (app.isPackaged ? join(process.resourcesPath, 'captions.ttf') : join(app.getAppPath(), 'resources', 'captions.ttf')),
        folder: join(app.getPath('userData'), 'material'),
      });
      depth = new Depth(mediaModel('depth-anything-v2-small', 'depth', DEPTH_MODEL), mediaProcess('depth.js', 'Milo depth'));
      const reels = new Reels(mediaModel('yt-dlp', 'reels', REEL_READER), mediaTest?.reader, mediaTest ? 0 : undefined);
      const reader = () => readFile(join(app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources'), 'reader', 'defuddle.js'), 'utf8');
      media = new MediaService({
        depth,
        material,
        repo: repository,
        secrets: new PluginSecrets(join(app.getPath('userData'), 'credentials', 'media')),
        fetch: (url, init) => net.fetch(mediaTest ? url.replace(/^https:\/\/[^/]+/, mediaTest.services) : url, init),
        editor: () => (mediaTest && 'editor' in mediaTest ? mediaTest.editor : findFfmpeg()),
        speech: new Speech(
          mediaModel('kokoro-82m-v1.0', 'speech', KOKORO),
          mediaProcess('speech.js', 'Milo speech'),
          mediaTest?.spoken ? (text) => humming(text, 24_000) : undefined,
        ),
        voices: new Tongues(mediaModel('supertonic-3', 'voices', SUPERTONIC), mediaProcess('speech.js', 'Milo speech'), mediaTest?.spoken ? (text) => humming(text, 44_100) : undefined),
        moods: new Moods(mediaModel('qwen3-tts-1.7b', 'moods', MOODS_MODEL), mediaTest?.spoken ? (text) => humming(text, 24_000) : undefined),
        music: new Music(tuneModel, mediaProcess('music.js', 'Milo music')),
        effects: new Music(effectModel, mediaProcess('music.js', 'Milo sound effects'), undefined, EFFECTS),
        painter: new Painter(mediaModel('z-image-turbo', 'drawing', DRAWING), mediaModel('fastwan-2.2-5b', 'video', VIDEO_MODEL), mediaModel('anima-turbo-1.1', 'anime', ANIME), mediaTest?.painter && [process.execPath, mediaTest.painter]),
        reels,
        // Sites that do not like to be read by programs are asked slowly, and Instagram has one count for both ways.
        posts: new Posts(doors(reader, (id, signal) => reels.film(id, signal)), (site) => (site === 'Instagram' ? reels.manners : new Manners(site === 'web' ? 'This site' : site, ['X', 'LinkedIn', 'Threads', 'Facebook'].includes(site) ? undefined : 2000))),
        get: getPublic,
        changed: () => mediaMoved(),
        card: async () => (mediaTest && 'card' in mediaTest ? mediaTest.card : findCard()),
        free: async () => {
          if (mediaTest && 'free' in mediaTest) return mediaTest.free;
          const disk = await statfs(app.getPath('userData'));
          return disk.bavail * disk.bsize;
        },
      });
      auto = new AutoService(repository, {
        skills,
        // Made after this one.
        get plugins() {
          return plugins;
        },
        cli: autoAgents(cliRuntimes, autoOpenCode),
        projects: conversationProjects,
        jev: () => (jev.status().keyPresent ? (input) => jev.evaluate(input) : null),
        picker: { usual: () => jev.status().picker, choose: (picker) => jev.choose(picker) },
        // The screen may turn off, but the computer does not go to sleep in the middle of a project.
        look: lookAtPage,
        material: {
          is: (root) => material.is(root),
          look: async (root, words, signal) => material.look(root, {}, words, signal, false),
          touched: (root) => material.touched(root),
          made: (root, words, signal) => material.made(root, words, signal),
        },
        // What a routine found today is no knowledge about a project.
        learned: (run) => (run.options.routine ? undefined : memory.learnAuto(run)),
        github: (root, visibility) => github.finished(root, visibility),
        aboutUser: (chatId, by, lines) => memory.user.propose(chatId, by, lines),
        siteKit: app.isPackaged ? join(process.resourcesPath, 'sitekit') : join(app.getAppPath(), 'resources', 'sitekit'),
        tryouts: join(app.getPath('userData'), 'model-tests'),
        reads: join(app.getPath('userData'), 'skill-reading'),
        places: join(app.getPath('userData'), 'auto-work'),
        // The user's own browser session, which agents never see or control.
        signIn: (url) => {
          const tab = preview.create(false);
          preview.navigate(tab.id, url);
          toolLaunches.add({ id: tab.id, request: randomUUID(), kind: 'browser', title: 'Sign in' });
        },
        news: (chatId, n) => {
          // Routines tell about their runs themselves, the way the user chose.
          if (auto.run(chatId)?.options.routine) return routines?.nudge();
          if (!['login', 'plugin', 'needs-you', 'finished'].includes(n.kind)) return;
          agentNews.tell({ chatId, runtime: 'milo', kind: n.kind === 'finished' ? 'finished' : 'asks', title: n.title, text: n.text });
          notify('project', n.title, n.text, { chatId, inAuto: true, asks: n.kind !== 'finished' });
        },
        // Made later than this service, so it is looked up when it is used.
        attachments: { copyInto: (...a) => attachments.copyInto(...a), read: (...a) => attachments.read(...a), sentWith: (...a) => attachments.sentWith(...a) },
        show: async (chatId, page, open, quiet) => {
          const known = preview.list().find((t) => t.id === autoTab?.id);
          const shown = known && autoTab?.chatId === chatId ? known.id : null;
          if (!shown && !open) return false;
          if (quiet && shown && preview.inUse(shown)) return false;
          const url = await autoPreview.open(page);
          const id = shown || preview.create(false, true).id;
          autoTab = { id, chatId };
          preview.navigate(id, url);
          if (open) toolLaunches.add({ id, request: randomUUID(), kind: 'browser', title: 'Your project' });
          return true;
        },
        active: (running) => {
          if (!running) void autoOpenCode.close();
          autoRuns = running;
          stayAwake();
          background?.update();
        },
      });
      packages = new PluginPackages({
        remember: (entries) => plugins.remember(entries),
        repo: { tree: (repo, signal) => skills.everything(repo, signal), text: (repo, file, signal) => skills.textOf(repo, file, signal), raw: (...at) => skills.rawOf(...at), guides: (...at) => skills.guides(...at) },
      });
      plugins = new PluginService(repository, {
        media,
        material: (root) => material.is(root),
        secrets: new PluginSecrets(join(app.getPath('userData'), 'credentials', 'plugins')),
        grant: (chatId) => auto?.grant(chatId),
        conversationWorkspaceId: (chatId) => {
          const project = conversationProjects.get(chatId);
          if (project.kind !== 'folder' || !project.available) return null;
          return workspace.snapshot().recent.find((folder) => sameDirectory(folder.path, project.path))?.id ?? null;
        },
        workspace: () => {
          const s = workspace.snapshot();
          const w = s.recent.find((x) => x.id === s.activeId);
          return w ? { id: w.id, name: w.name, path: w.path } : null;
        },
        // Sign-in pages open in the system browser (never inside Milo).
        openUrl: (url) => shell.openExternal(url),
        // The official MCP Registry, read with Chromium's network stack; its last list is cached.
        check: new PluginCheck({ fetch: (url, init) => net.fetch(url, init as never) as never, registry: REGISTRY }),
        registry: new PluginRegistry({ fetch: (url, init) => net.fetch(url, init as never) as never, cacheFile: join(app.getPath('userData'), 'plugins', 'registry-cache.json') }),
        // Remote servers use Chromium's network stack (proxy settings, IPv4/IPv6 fallback).
        fetch: (url, init) => net.fetch(String(url), init as never),
        // Local servers Milo starts for a test get a minimal environment (no Milo secrets).
        baseEnv: () => Object.fromEntries(['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'HOMEDRIVE', 'HOMEPATH', 'PATHEXT', 'ComSpec', 'ProgramFiles', 'ProgramFiles(x86)', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'OS'].filter((k) => process.env[k]).map((k) => [k, process.env[k] as string])),
      });
      void plugins.addOwn().catch((e) => console.warn('Milo media could not be added.', (e as Error).message));
      fontLibrary = new FontLibrary({
        userRoot: join(app.getPath('userData'), 'fonts'),
        bundledRoot: app.isPackaged ? join(process.resourcesPath, 'fonts') : join(app.getAppPath(), 'build', 'fonts'),
        fetch: (url, init) => net.fetch(url, init),
        system: async () => (await installedFonts()).fonts,
      });
      github = new GitHubService(repository, {
        fetch: (url, init) => net.fetch(url, init),
        secrets: new PluginSecrets(join(app.getPath('userData'), 'credentials', 'github')),
        // Tests bring a stand-in for GitHub and never reach the real one.
        ...(process.env.MILO_TEST_DATA ? { api: process.env.MILO_TEST_GITHUB || 'http://127.0.0.1:9', web: process.env.MILO_TEST_GITHUB_FILES || 'file:///nowhere' } : {}),
      });
      home = new HomeService(repository, {
        cli: cliRuntimes,
        auto: () => auto,
        team: () => team,
        openCode: () => agents?.activeTurn() || null,
        root: (chatId) => {
          const project = conversationProjects.get(chatId);
          return project.kind === 'folder' ? project.path : null;
        },
      });
      hub = new HubService(repository, {
        workspace: () => {
          const s = workspace.snapshot();
          const w = s.recent.find((x) => x.id === s.activeId);
          return w ? { id: w.id, name: w.name, path: w.path } : null;
        },
        cli: cliRuntimes,
        project: (chatId) => projectView(chatId),
        openCode: () => agents?.activeTurn() || null,
        browserTabs: () => preview.list(),
        terminals: () => terminals.list(),
        intel: projectIntel,
        telemetry,
        accounts: () => accountHub.snapshot(),
        unsaved: () => dirtyFiles,
        plugins: () => plugins ?? null,
      });
      recovery=new RecoveryService(repository,workspace,antigravity,connectionProfiles,text=>antigravityCredentials.redact(text),()=>dirtyFiles);
      attachments = new AttachmentService(repository, join(app.getPath('userData'), 'attachments'), new SeparateReader(() => utilityProcess.fork(join(here, 'fileReader.js'), [], { serviceName: 'Milo file reader', stdio: 'ignore', env: Object.fromEntries(['SystemRoot', 'TEMP', 'TMP', 'PATH'].flatMap((k) => (process.env[k] ? [[k, process.env[k]!]] : []))) })));
      leases.liveness(['opencode'], (chatId) => Boolean(agents?.busyFor(chatId) || autoOpenCode?.busy(chatId)));
      agents = new AgentService(
        repository,
        workspace,
        openCodeConnection(),
        loadModelSeed(
          app.isPackaged
            ? join(process.resourcesPath, 'opencode-catalog.json')
            : join(app.getAppPath(), 'resources/opencode-catalog.json'),
        ),
        undefined,
        attachments,
        () => plugins ?? null,
        (chatId, workspaceId, queued, asked, learns) => remind(chatId, workspaceId, 'opencode', queued, asked, learns),
        undefined,
        (chatId, report, files) => {
          if (repository.isIncognito(chatId)) return;
          memory.learn(chatId, 'OpenCode', report, files);
          notebook.learn(chatId, report);
          vault.learn(chatId, 'OpenCode', report?.vault);
          if (report?.recipe && !vault.has(chatId)) recipes.learn(chatId, 'OpenCode', report.recipe);
        },
        (n) => agentNews.tell(n),
      );
      agents.card = cardInUse();
      agents.guard = guardOpenCode;
      vault.begin();
      void incognito.tidy();
      posts = new PostService(repository, {
        secrets: new PluginSecrets(join(app.getPath('userData'), 'credentials', 'posts')),
        open: (url) => shell.openExternal(url), loopback,
        changed: () => push({ type: 'routines' }),
      });
      routines = new RoutineService(repository, {
        posts,
        auto, projects: conversationProjects, plugins, skills,
        place: () => join(ownFolders(), '..', 'Milo Routines'),
        keptOut: () => [vault.place()].flatMap((f) => f || []),
        plans: () => (['codex', 'claude-code'] as const).some((r) => cliRuntimes.namedAccounts(r).length > 0),
        tell: (title, text) => notify('routines', title, text, { page: 'routines' }),
        watched: () => Boolean(mainWindow && !mainWindow.isDestroyed() && !windowHidden && mainWindow.isFocused()),
        changed: () => push({ type: 'routines' }),
        forget: (chatId) => void removeChat(chatId, false).catch(() => {}),
        windows: startup,
      });
      routines.begin();
      vault.diary = new Diary(repository, {
        vault, chats: vaultChats,
        clean: (text) => redactSecrets(text, (s) => antigravityCredentials.redact(s)).text,
        label: (runtime) => ({ codex: 'ChatGPT', 'claude-code': 'Claude' } as Record<string, string>)[runtime || ''] || runtimeLabel[runtime as CliRuntimeId] || (runtime === 'antigravity' ? 'Antigravity' : 'OpenCode'),
        think: (...a) => auto.think(...a),
        room: join(app.getPath('userData'), 'diary'),
        projects: conversationProjects,
        forget: (chatId) => void removeChat(chatId, false).catch(() => {}),
        changed: () => push({ type: 'vault' }),
        facts: { on: factsOn, offer: (found) => { if (facts.offer(found)) push({ type: 'brain' }); } },
      });
      vault.diary.begin();
      videos = new VideoService(repository, {
        auto, projects: conversationProjects,
        place: () => join(ownFolders(), '..', 'Milo Videos'),
        fonts: () => (app.isPackaged ? join(process.resourcesPath, 'fonts') : join(app.getAppPath(), 'build', 'fonts')),
        drawings: () => (app.isPackaged ? join(process.resourcesPath, 'drawings.json') : join(app.getAppPath(), 'resources', 'drawings.json')),
        band: () => (app.isPackaged ? join(process.resourcesPath, 'band.ogg') : join(app.getAppPath(), 'resources', 'band.ogg')),
        photo: (file, stop) => depth.photo(file, stop),
        paint: { by: () => media?.painters() ?? [], make: (...a) => media.paint(...a), bordered: (file) => { const image = nativeImage.createFromPath(file).resize({ width: 400 }), { width, height } = image.getSize(); return !image.isEmpty() && bordered(image.toBitmap(), width, height); } },
        clips: { by: () => media?.filmers() ?? [], make: (...a) => media.clip(...a) },
        people: () => (app.isPackaged ? join(process.resourcesPath, 'people') : join(app.getAppPath(), 'resources', 'people')),
        solid: () => (app.isPackaged ? join(process.resourcesPath, 'solid.js') : join(app.getAppPath(), 'resources', 'solid.js')),
        blender: () => {
          const program = (blenderAt ??= { program: findBlender() }).program;
          return program ? { program, script: app.isPackaged ? join(process.resourcesPath, 'blender', 'render.py') : join(app.getAppPath(), 'resources', 'blender', 'render.py') } : null;
        },
        data: (file, most) => {
          const image = nativeImage.createFromPath(file);
          if (image.isEmpty()) return null;
          const { width, height } = image.getSize();
          const small = Math.max(width, height) > most ? image.resize(width > height ? { width: most, quality: 'best' } : { height: most, quality: 'best' }) : image;
          return /\.png$/i.test(file) ? small.toDataURL() : `data:image/jpeg;base64,${small.toJPEG(88).toString('base64')}`;
        },
        editor: () => findFfmpeg(),
        web: sitePicture,
        post: { is: (link) => Boolean(wayOf(link)), take: (link, take, signal) => media.withPost(link, take, signal) },
        fetch: (url, init) => net.fetch(url, init),
        skills,
        speak: { ready: () => media.speaks(), say: (text, v, signal) => media.say(text, v, signal), acts: () => media.acts(), act: (text, who, how, signal, seed) => media.actor(text, who, how, signal, seed), paid: () => media.eleven(), pay: (text, v, around, signal) => media.sayPaid(text, v, around, signal) },
        hear: { ready: () => voice.model.ready, words: ({ samples, rate }) => voice.times(samples, rate) },
        picture: (file) => {
          const image = nativeImage.createFromPath(file);
          return image.isEmpty() ? null : image.getSize();
        },
        tell: (title, text) => notify('videos', title, text, { page: 'videos' }),
        changed: () => push({ type: 'videos' }),
        forget: (chatId) => void removeChat(chatId, false).catch(() => {}),
      });
      guide = new Guide({
        think: (...a) => auto.think(...a),
        ready: (...a) => auto.whoAnswers(...a),
        open: () => freeServices().services.some((s) => s.models > 0 && !s.rests && (s.id === 'opencode' || neverLearns(`${s.id}/`))),
        room: () => {
          const id = guideRoom(repository, conversationProjects, join(app.getPath('userData'), 'guide'));
          return { chatId: id, done: () => void removeChat(id, false).catch(() => {}) };
        },
        state: async () => {
          // Nobody waits for a slow program or for GitHub: what is not known in time is not called missing.
          const [has, signedIn] = await Promise.all([soon(media.view(), 1500), soon(github.account(), 1500)]);
          const agent = accountHub.snapshot().accounts.some((a) => ['codex', 'claude-code'].includes(a.runtime) && a.state === 'signed-in' && !a.runtimeBlocked);
          const free = freeServices().services.some((s) => s.models > 0);
          const ready = (part: 'speech' | 'moods' | 'drawing' | 'music' | 'video') => !has || has.parts[part].state === 'ready' && !has.parts[part].blocked;
          return {
            agent, free, any: agent || free, ffmpeg: !has || has.editor.found, listen: voice.model.ready, voice: ready('speech') || ready('moods'), blender: Boolean((blenderAt ??= { program: findBlender() }).program),
            pictures: !has || has.services.some((s) => s.connected) || ready('drawing'), music: ready('music'), film: !has || has.films || ready('video'),
            github: !signedIn || signedIn.signedIn, phone: phone.view().phones.length > 0, vault: Boolean(vault.place()),
          };
        },
      });
      cuts = new CutService(repository, {
        auto, projects: conversationProjects,
        place: () => join(ownFolders(), '..', 'Milo Videos'),
        band: () => (app.isPackaged ? join(process.resourcesPath, 'band.ogg') : join(app.getAppPath(), 'resources', 'band.ogg')),
        letters: () => (app.isPackaged ? join(process.resourcesPath, 'captions.ttf') : join(app.getAppPath(), 'resources', 'captions.ttf')),
        editor: () => findFfmpeg(),
        hear: { ready: () => voice.model.ready, words: ({ samples, rate }) => voice.times(samples, rate) },
        tell: (title, text) => notify('videos', title, text, { page: 'videos' }),
        changed: () => push({ type: 'videos' }),
        forget: (chatId) => void removeChat(chatId, false).catch(() => {}),
      });
      // Without its server LM Studio offers no models at all.
      if (localCard.serves) setTimeout(() => void cardInUse()?.serve().catch((e: Error) => console.warn('Milo:', e.message)), 4000).unref();
      setTimeout(() => void notebook.fill(repository.snapshot().chats.map((c) => c.id)), 8000).unref();
      const scores = new AutoScores(repository);
      workLimits = new WorkLimits(repository, {
        desktop: dispatch as ConstructorParameters<typeof WorkLimits>[1]['desktop'],
        applies: (chatId) => {
          const run = auto.view(chatId).run?.status;
          return repository.chat(chatId).interfaceMode === 'work' && mainConversation(chatId) === chatId && !(run && ['working', 'waiting', 'needs-you', 'paused'].includes(run));
        },
        runtime: (chatId) => antigravity.runtime(chatId),
        issue: (chatId) => {
          const runtime = antigravity.runtime(chatId);
          return runtime === 'opencode' ? agents.limitFor(chatId) : runtime === 'antigravity' ? null : cliRuntimes.last(runtime, chatId).issue;
        },
        busy: (chatId) => cliRuntimes.busy(chatId) !== null || agents.busyFor(chatId),
        openCode: openCodeHere,
        place: async (chatId, asked) => ((await openCodePlace(chatId, !asked)) ? openCodeHere(chatId) : null),
        free: async (chatId, allow, points) => {
          const models = await autoOpenCode.models(chatId, allow, points);
          // The program that asked them is not needed for this conversation.
          if (!autoRuns && !team.atWork().length) void autoOpenCode.close();
          return models;
        },
        points: (model, work) => scores.points('opencode', model, work),
        accounts: (runtime, chatId) => {
          const own = cliRuntimes.namedAccounts(runtime).filter((a) => vault.goes(chatId, vaultReader(chatId, runtime, a.route)));
          if (!own.length) throw Error(`This conversation holds notes from your vault, and ${runtimeLabel[runtime]} may not get them.`);
          return own;
        },
        status: async (runtime, route) => {
          const { detection, account, gate, rateLimits } = await cliRuntimes.status(runtime, false, route);
          return { installed: detection.installed, signedIn: account.signedIn, blocked: !gate.executionEnabled ? gate.reason : !gate.workEnabled ? gate.workReason : '', limits: rateLimits };
        },
        known: (runtime) => {
          const own = accountHub.snapshot().accounts.filter((a) => a.runtime === runtime && isPlanRoute(a.route));
          const ready = own.some((a) => a.state === 'signed-in');
          // Not asked yet says nothing: it is asked before it takes over.
          return { ready, reason: ready || own.some((a) => a.state === 'unchecked' || a.state === 'checking') ? '' : `${runtimeLabel[runtime]} is not signed in to a plan.` };
        },
        route: (runtime, chatId) => cliRuntimes.last(runtime, chatId).route,
        // What came from the vault goes to no service that may learn from it, whatever the project allows.
        shares: (chatId) => (vault.has(chatId) ? false : auto.shares(chatId)),
        holdsNotes: (chatId) => vault.has(chatId) || repository.setting(`chat.fromShare/${chatId}`, false) || holdsNotes(repository, chatId),
        share: (chatId, on) => auto.allowShare(chatId, on),
        switchTo: async (chatId, runtime, why) => {
          const preview = await handoffs.prepare(chatId, undefined, runtime);
          if (preview.blocked) throw Error(preview.blocked);
          await handoffs.approve(preview.id, undefined, why);
        },
        changed: (chatId, moved) => push({ type: 'limits', chatId, moved }),
        told: (chatId, title, text) => notify('finished', title, [titleOf(chatId), text].join('\n'), { chatId }),
      });
      freeWatch = new FreeWatch(repository, {
        list: () => officialModels(process.env.MILO_TEST_MODELS ? async () => new Response(await readFile(process.env.MILO_TEST_MODELS!)) : (url, init) => net.fetch(String(url), init)),
        tell: (news) => notify('version', news.length === 1 ? 'A free model changed' : `${news.length} free models changed`, news.slice(0, 4).map((n) => `${n.name} (${n.service}) ${n.what === 'gone' ? 'is gone' : 'costs money now'}`).join('\n')),
      });
      keyDates = new KeyDates(repository, {
        fetch: (url, init) => fetch(url, init),
        tell: (words) => notify('version', words.length === 1 ? words[0] : `${words.length} keys need you`, words.length === 1 ? 'Open Milo to put in a new one.' : words.join('\n')),
      });
      agents.keyNews = (provider, works) => (works ? keyDates.works(provider) : keyDates.refused(provider));
      termsWatch = new TermsWatch(repository, {
        fetch: (url, init) => net.fetch(url, init),
        used: () => [...new Set([...Object.keys(repository.setting<Record<string, unknown>>('free.known', {})).map((m) => m.split('/')[0]), ...keyDates.all().map((k) => k.service)])],
        tell: (news) => notify('version', news.length === 1 ? termsWords(news[0]) : 'Free services changed their rules', news.length === 1 ? 'Open Milo to read them.' : news.map(termsWords).join('\n')),
      });
      keyDates.start();
      if (app.isPackaged && !process.env.MILO_TEST_DATA) freeWatch.start(() => termsWatch.look());
      nextMessages = new NextMessages(repository, {
        busy: (chatId) => cliRuntimes.busy(chatId) !== null || agents.busyFor(chatId) || workLimits.busy(chatId),
        send: sendWaiting,
        attachments,
        changed: (chatId, sent) => push({ type: 'next', chatId, sent }),
        failed: (chatId, why) => {
          const main = mainConversation(chatId);
          if (main) notify('asks', 'Your next message is still waiting', [titleOf(main), brief(why)].join('\n'), { chatId: main });
        },
      });
      updater = new Updater({
        version: app.getVersion(),
        folder: join(app.getPath('userData'), 'updates'),
        fetch: (url, init) => net.fetch(url, init),
        setting: { get: (key, or) => repository.setting(key, or), save: (key, value) => repository.saveSetting(key, value) },
        installs: testUpdates ? true : app.isPackaged && process.platform === 'win32' && !process.env.MILO_TEST_DATA,
        ...(testUpdates ? { api: `${testUpdates}/releases`, downloads: `${testUpdates}/download` } : {}),
        changed: () => {
          push({ type: 'update' });
          const { asks, version } = updater.view();
          if (asks) notify('version', 'A new Milo is available', `Milo ${version} is ready to download. Click to open Milo.`);
        },
      });
      // Tests and copies run from the source never look by themselves, unless a test brings its own page.
      if (testUpdates) updater.begin(0);
      else if (app.isPackaged && !process.env.MILO_TEST_DATA) updater.begin();
      dressMilo();
      background = new Background({ icon: miloIcon(), open: openMilo, updates: () => {
        openMilo();
        push({ type: 'updates' });
        void updater.look();
      }, quit: () => void quitMilo(), atWork });
      agentNews.on(agentsNews);
      background.show(repository.preferences().keepRunning !== false);
      // Files from before a.25 may hold what the user has taken out or stopped sharing since.
      if (!repository.setting('project.memory.filesChecked', false))
        await memory.revoke().then(() => repository.saveSetting('project.memory.filesChecked', true)).catch(() => {});
      memory.adopt(repository.snapshot().chats.map((c) => c.id), repository.setting<string[]>('auto.runs', []).flatMap((id) => auto.run(id) || []));
      phone = createPhone();
      void phone.start();
      sharing = createSharing();
      void sharing.start();
      pages = createPages(sharing);
      void pages.start();
      void rm(lookAt(), { force: true }).catch(() => {});
      powerMonitor.on('resume', () => {
        phone.awake();
        sharing?.retry();
        routines?.nudge();
        void vault.diary?.tick();
      });
      protocol.handle('milo', async (request) => {
        try {
          // Fonts Milo serves to its own window: bundled, downloaded/imported, and catalog previews.
          const url = new URL(request.url);
          const match = url.hostname === 'app' ? url.pathname.match(/^\/(user-fonts|bundled-fonts|font-preview)\/(.+)$/) : null;
          if (match) {
            const file = await fontLibrary.served(match[1] as 'user-fonts', decodeURIComponent(match[2]).split('/'));
            if (!file) return new Response('Not found', { status: 404 });
            const type = file.endsWith('.woff2') ? 'font/woff2' : file.endsWith('.woff') ? 'font/woff' : file.endsWith('.otf') ? 'font/otf' : 'font/ttf';
            return new Response(await readFile(file), { headers: { 'content-type': type, 'cache-control': 'max-age=86400' } });
          }
          const shown = url.hostname === 'app' ? url.pathname.match(/^\/videos\/([\w-]+)\/([\w-]+)$/) : null;
          const cut = url.hostname === 'app' ? url.pathname.match(/^\/cuts\/([\w-]+)$/) : null;
          if (cut) return await servedPart(cuts?.served(cut[1]) || null, request.headers.get('range'));
          if (shown) return await servedPart(videos?.served(shown[1], shown[2]) || null, request.headers.get('range'));
          return await net.fetch(pathToFileURL(resourcePath(request.url, rendererRoot)).href);
        } catch {
          return new Response('Not found', { status: 404 });
        }
      });
      // Milo's own window may use the microphone, only while the user is speaking a message. Everything else is refused.
      const mayListen = (contents: Electron.WebContents | null, url: string) => Boolean(voice.listening && mainWindow && contents === mainWindow.webContents && isTrustedFrame(url, devURL));
      session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) =>
        callback(permission === 'media' && details.isMainFrame && 'mediaTypes' in details && details.mediaTypes?.length === 1 && details.mediaTypes[0] === 'audio' && mayListen(contents, details.requestingUrl)),
      );
      session.defaultSession.setPermissionCheckHandler((contents, permission, _origin, details) =>
        permission === 'media' && details.mediaType === 'audio' && details.isMainFrame && mayListen(contents, details.requestingUrl || ''),
      );
      session.defaultSession.on('will-download', (event) => event.preventDefault());
      ipcMain.handle('milo:drop', async (event, chatId: unknown, given: unknown) => {
        if (
          !mainWindow ||
          event.sender.id !== mainWindow.webContents.id ||
          event.senderFrame !== event.sender.mainFrame ||
          !isTrustedFrame(event.senderFrame.url, devURL)
        )
          return { ok: false, error: 'Untrusted attachment sender.' };
        const files = droppedFiles.safeParse(given);
        if (
          typeof chatId !== 'string' ||
          !schemas['attachment.list'].safeParse({ chatId }).success ||
          !files.success
        )
          return { ok: false, error: 'Milo could not take these files. Attach them with the + button.' };
        try {
          return { ok: true, value: await attachments.take(chatId, files.data) };
        } catch (e) {
          return { ok: false, error: e instanceof Error ? e.message : 'Attachment failed.' };
        }
      });
      ipcMain.handle('milo:invoke', async (event, operation: unknown, payload: unknown) => {
        if (
          !mainWindow ||
          event.sender.id !== mainWindow.webContents.id ||
          event.senderFrame !== event.sender.mainFrame ||
          !isTrustedFrame(event.senderFrame.url, devURL)
        )
          return { ok: false, error: 'Untrusted IPC sender.' };
        if (typeof operation !== 'string' || !Object.hasOwn(schemas, operation))
          return { ok: false, error: 'Unknown operation.' };
        const parsed = schemas[operation as Operation].safeParse(payload);
        if (!parsed.success)
          return {
            ok: false,
            error: `Invalid input: ${parsed.error.issues[0]?.message || 'Request rejected.'}`,
          };
        try {
          const value = await dispatch(operation as Operation, parsed.data);
          if (changes(operation)) count('settings');
          return { ok: true, value };
        } catch (error) {
          applicationLogs.record('operation-failed', operation as string);
          return {
            ok: false,
            error:
              error instanceof Error && !/SQLITE|ENOENT|EACCES|constraint/i.test(error.message)
                ? error.message
                : 'The local operation could not be completed. Your saved data is preserved.',
          };
        }
      });
      Menu.setApplicationMenu(
        Menu.buildFromTemplate([
          {
            label: 'Milo',
            submenu: [
              { label: 'Home', accelerator: 'CmdOrCtrl+Shift+H', click: () => shortcut('home') },
              { label: 'New chat', accelerator: 'CmdOrCtrl+N', click: () => shortcut('new-chat') },
              { label: 'Search', accelerator: 'CmdOrCtrl+K', click: () => shortcut('search') },
              { label: 'Settings', accelerator: 'CmdOrCtrl+,', click: () => shortcut('settings') },
              { label: 'Side chat', accelerator: 'CmdOrCtrl+Shift+J', click: () => shortcut('side-chat') },
              { label: 'Workspace hub', accelerator: 'CmdOrCtrl+Shift+B', click: () => shortcut('workspace-hub') },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
          {
            label: 'Edit',
            submenu: [
              { role: 'undo' },
              { role: 'redo' },
              { type: 'separator' },
              { role: 'cut' },
              { role: 'copy' },
              { role: 'paste' },
              { role: 'selectAll' },
            ],
          },
          {
            label: 'View',
            submenu: [
              { label: 'Reset Zoom · Ctrl+0', click: () => changeZoom('reset') },
              { label: 'Zoom In · Ctrl+Plus', click: () => changeZoom('in') },
              { label: 'Zoom Out · Ctrl+Minus', click: () => changeZoom('out') },
              { role: 'togglefullscreen' },
            ],
          },
        ]),
      );
      createWindow();
    })
    .catch(() => {
      dialog.showErrorBox(
        'Milo could not start',
        'The local database could not be opened. Check data-directory access or install the latest Milo version. No data was deleted.',
      );
      app.quit();
    });
app.on('second-instance', () => openMilo());
app.on('window-all-closed', () => app.quit());
const SHUTDOWN_LIMIT_MS = 20_000;
app.on('before-quit', (event) => {
  if (shutdownFinished) return;
  quitting = true;
  if (mainWindow && !approvedClose && (dirtyFiles || terminals.count || agents?.running)) return;
  event.preventDefault();
  if (shutdownStarted) return;
  shutdownStarted = true;
  // The process ends at once in 'quit', so page storage is written out here.
  session.defaultSession.flushStorageData();
  // Stopping services gets a limited time, so closing always goes on.
  const limit = new Promise((resolve) => setTimeout(resolve, SHUTDOWN_LIMIT_MS, 'late'));
  const secret = repository?.incognitoId();
  const closed = secret && incognito ? incognito.close(secret).catch(() => {}) : Promise.resolve();
  void Promise.race([Promise.allSettled([closed.then(() => agents?.disconnect()), autoOpenCode?.close(), cardInUse()?.close(), antigravitySetup?.shutdown(), preview.flush()]), limit])
    .then((result) => {
      if (result === 'late') console.warn('Milo: services did not stop in time; closing anyway.');
      shutdownFinished = true;
      app.quit();
    });
});
app.on('will-quit', () => {
  background?.show(false);
  antigravity?.close();
  voice?.model.cancel();
  updater?.close();
  voice?.close();
  media?.close();
  phone?.close();
  sharing?.close();
  pages?.close();
  routines?.close();
  videos?.close();
  cuts?.close();
  guide?.close();
  auto?.close();
  cliRuntimes?.close();
  // Plugin connections Milo opened itself (tests, direct calls) end with the app.
  void plugins?.close();
  // An orderly quit: turns were saved as interrupted above, so their leases are not crash evidence.
  leases?.releaseAll();
  approvalServer.close();
  antigravityCredentials?.close();
  preview.close();
  terminals.closeAll();
  notebook?.close();
  void vault?.diary?.close();
  void vault?.close();
  obsidian?.close();
  void brain?.close();
  facts?.close();
  repository?.close();
});
app.on('quit', () => {
  // Everything is saved and closed by now. Electron's own teardown after this point sometimes crashes
  // or hangs on Windows, which left Milo running unseen, so end the process without it.
  if (shutdownFinished && installer) {
    if (testUpdates) writeFileSync(join(app.getPath('userData'), 'installer-started.json'), JSON.stringify([installer, ...INSTALLER_ARGS]));
    // When it cannot start, the next start of Milo says that the update was not installed.
    else spawn(installer, INSTALLER_ARGS, { detached: true, stdio: 'ignore', cwd: dirname(installer) }).on('error', () => {}).unref();
  }
  if (shutdownFinished) process.kill(process.pid, 'SIGKILL');
});
