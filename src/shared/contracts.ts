import type { CliRuntimeOperations } from './runtimes';
import type { AgentVersionOperations } from './agentVersions';
import type { AccountOperations, AccountSnapshot } from './accounts';
import type { HandoffOperations } from './handoff';
import type { JevOperations } from './jev';
import type { RecoveryOperations } from './recovery';
import type { TelemetryOperations } from './telemetry';
import type { ProjectOperations } from './projectIntel';
import type { FontOperations, Typography } from './typography';
import type { SideChatOperations } from './sideChat';
import type { AutoOperations } from './auto';
import type { TeamOperations } from './team';
import type { MemoryOperations } from './projectMemory';
import type { RoutineOperations } from './routines';
import type { CutOperations } from './cuts';
import type { GuideOperations } from './guide';
import type { VideoOperations } from './videos';
import type { PageOperations } from './page';
import type { ShareOperations } from './share';
import type { BrainOperations } from './brain';
import type { VaultOperations } from './vault';
import type { NotebookOperations, RecipeOperations, RecordOperations } from './notebook';
import type { FreeOperations } from './freeSources';
import type { SkillOperations } from './skills';
import type { MediaOperations } from './media';
import type { VoiceOperations } from './voice';
import type { UpdateOperations } from './update';
import type { HubOperations } from './hub';
import type { NextOperations } from './nextMessages';
import type { LimitOperations } from './workLimits';
import type { Push } from './push';
import type { GitHubOperations } from './github';
import type { HomeOperations, HomeWidget } from './home';
import type { FontLibraryOperations } from './fontLibrary';
import type { PluginOperations } from './plugins';
import type { ConversationProjectOperations } from './conversationProject';
import type { PhoneSettingsOperations } from './phone';
import type { ConnectionOperations } from './connections';
import type { AntigravityOperations } from './antigravity';
import type { ToolOperations } from './tools';
import type { OldStudio, PlainStudio, ThemeStudio, WorkspaceLayout } from './appearance';
import type { AttachmentOperations, Attachment } from './attachments';
import type { PreviewOperations } from './browser';
import type { WorkspaceOperations } from './workspace';
import type { AgentOperations, RunConfiguration } from './agent';
import type { AskOperations } from './asks';
import type { ChatFolder, FolderOperations } from './folders';
export type Project = {
  pinned?: boolean;
  id: string;
  name: string;
  description: string;
  directory: string | null;
  createdAt: string;
  updatedAt: string;
};
export type Chat = {
  id: string;
  title: string;
  projectId: string | null;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  agentSessionId?: string | null;
};
/** What a conversation is: Chat, Work, or a project in Milo mode. */
export type ChatKind = 'chat' | 'work' | 'milo';
export type ListedChat = Chat & { kind: ChatKind; /** The folder of the sidebar it is in. */ folder?: string | null };
export type Message = {
  execution?: RunConfiguration | null;
  id: string;
  chatId: string;
  content: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  agentId: string | null;
  modelId: string | null;
  accountId: string | null;
  state: 'complete' | 'streaming' | 'error';
  toolEvents: unknown[];
  contextRefs: unknown[];
  createdAt: string;
};
export type Preferences = {
  browserLinks?: 'internal' | 'external';
  browserRestore?: boolean;
  browserZoom?: number;
  sidebarMode?: 'expanded' | 'collapsed' | 'hover';
  layoutResetRevision?: number;
  settingsSection?: 'general' | 'appearance' | 'models' | 'accounts' | 'usage' | 'memory' | 'workspace' | 'privacy' | 'advanced' | 'phone' | 'sharing' | 'about' | 'notifications';
  antigravityFavorites?: string[];
  antigravityRecent?: { id: string; at: string }[];
  startup?: 'restore' | 'new-chat';
  defaultProjectId?: string | null;
  defaultChatMode?: 'chat' | 'work';
  automaticChatNames?: boolean;
  /** Closing the window leaves Milo running by the clock (on unless switched off). */
  keepRunning?: boolean;
  /** Windows tells the user when an agent finishes or needs them while Milo is not in front (on unless switched off). */
  notifications?: boolean;
  /** What is told where, and when it is quiet. */
  tells?: import('./tells').TellSettings;
  openCodeDefaults?: { providerId: string; modelId: string; agentId: string; variantId: string | null } | null;
  zoomFactor?: number;
  fontFamily?: 'system' | 'segoe' | 'arial';
  sidebarWidth?: number;
  dockSize?: number;
  dockLayouts?: Record<string, import('./dock').DockLayout>;
  theme: 'obsidian' | 'warm';
  motion: 'system' | 'reduced';
  sidebarCollapsed: boolean;
  sendWithEnter: boolean;
  /** v0.11.0: how often every agent stops for approval in Work mode. */
  approvalLevel?: import('./approvalLevels').ApprovalLevel;
  chatHistoryCollapsed?: boolean;
  /** The pixel landscape behind Milo mode; without a choice it is `subtle`. */
  miloScene?: 'off' | 'subtle' | 'full';
  themeStudio?: ThemeStudio | PlainStudio | OldStudio;
  workspaceLayout?: WorkspaceLayout;
  workspaceTools?: { editorFontSize: number; terminalFontSize: number; wordWrap: boolean };
  /** v0.10.4: the right-hand panel beside a conversation (Side Chat, Workspace Hub). */
  rightPanel?: { open: boolean; tab: 'side' | 'hub'; width: number };
  /** v0.11.0: widgets on the first screen of a new conversation. None until the user adds some. */
  homeWidgets?: HomeWidget[];
  /** v0.10.4: the side conversation last open for each main conversation. */
  sideChatActive?: Record<string, string>;
  /** v0.10.4: independent interface, conversation, code and terminal fonts. */
  typography?: Typography;
};
export type Activity = {
  id: number;
  kind: string;
  itemId: string;
  label: string;
  projectId: string | null;
  at: string;
};
export type SavedRoute =
  | { page: 'home' | 'chats' | 'projects' | 'workspace' | 'agents' | 'settings' | 'plugins' | 'skills' | 'routines' | 'videos' | 'brain' }
  | { page: 'chat' | 'project' | 'folder'; id: string };
export type Snapshot = {
  route?: SavedRoute;
  lastConversationId?: string | null;
  projects: Project[];
  chats: ListedChat[];
  /** An older Milo has none. */
  folders?: ChatFolder[];
  /** The open incognito conversation, which is in none of the lists. An older Milo has none. */
  incognito?: Pick<ListedChat, 'id' | 'updatedAt' | 'agentSessionId' | 'messageCount' | 'kind'> | null;
  activity: Activity[];
  preferences: Preferences;
};
export type SearchResult = {
  kind: 'chat' | 'message' | 'project';
  id: string;
  title: string;
  excerpt: string;
  chatId?: string;
  projectId?: string;
};
export type AppInfo = {
  logsDirectory?: string;
  version: string;
  electron: string;
  chromium: string;
  node: string;
  dataDirectory: string;
  packaged: boolean;
  /** In a test: nothing starts by itself. */
  calm?: boolean;
};
export type ChatDetail = {
  runtime?: import('./antigravity').CodingRuntime;
  antigravitySessionId?: string | null;
  pendingAgent?: boolean;
  pendingConfiguration?: Pick<
    RunConfiguration,
    'providerId' | 'modelId' | 'agentId' | 'variantId'
  > | null;
  chat: Chat;
  messages: Message[];
  draft?: string;
  interfaceMode?: 'chat' | 'work';
};
export interface Operations
  extends AskOperations, FolderOperations, RoutineOperations, VideoOperations, CutOperations, GuideOperations, PageOperations, ShareOperations, VaultOperations, BrainOperations, MediaOperations, RecoveryOperations, NextOperations, LimitOperations, GitHubOperations, HomeOperations, ConnectionOperations, WorkspaceOperations, AgentOperations, AntigravityOperations, AttachmentOperations, PreviewOperations, ToolOperations, CliRuntimeOperations, AgentVersionOperations, AccountOperations, HandoffOperations, JevOperations, TelemetryOperations, ProjectOperations, FontOperations, FontLibraryOperations, SideChatOperations, AutoOperations, TeamOperations, MemoryOperations, NotebookOperations, RecordOperations, RecipeOperations, FreeOperations, SkillOperations, VoiceOperations, UpdateOperations, HubOperations, PluginOperations, ConversationProjectOperations, PhoneSettingsOperations {
  'ui.route': { input: SavedRoute; output: boolean };
  'project.pin': { input: { id: string; pinned: boolean }; output: boolean };
  snapshot: { input: undefined; output: Snapshot };
  'project.create': {
    input: { name: string; description: string; directoryToken?: string };
    output: Project;
  };
  'project.update': {
    input: { id: string; name: string; description: string; directoryToken?: string };
    output: Project;
  };
  'project.remove': { input: { id: string }; output: boolean };
  'directory.choose': { input: undefined; output: { token: string; path: string } | null };
  'chat.mode': { input: { id: string; mode: 'chat' | 'work' }; output: boolean };
  'chat.draft': { input: { id: string; text: string }; output: boolean };
  'chat.export': { input: { id: string; format: 'markdown' | 'json' }; output: boolean };
  'chat.create': {
    /** `folder`: it belongs to this folder of the sidebar from the start. */
    input: { title?: string; projectId?: string | null; draft?: boolean; fresh?: boolean; folder?: string };
    output: Chat;
  };
  'chat.update': {
    input: { id: string; title?: string; pinned?: boolean; projectId?: string | null };
    output: Chat;
  };
  'chat.remove': { input: { id: string }; output: boolean };
  /** The incognito conversation, a new one if none is open. */
  'incognito.open': { input: undefined; output: Chat };
  /** Closing it deletes it. */
  'incognito.close': { input: { id: string }; output: boolean };
  'chat.get': { input: { id: string }; output: ChatDetail };
  'message.save': {
    input: { chatId: string; content: string; attachments?: string[] };
    output: Message;
  };
  search: { input: { query: string }; output: SearchResult[] };
  'preferences.update': { input: Partial<Preferences>; output: Preferences };
  'app.info': { input: undefined; output: AppInfo };
  'app.storage': { input: undefined; output: import('./storage').StorageView };
  'app.backup.state': { input: undefined; output: import('./backup').BackupState };
  /** Asks where, and writes a copy of everything in Milo. Null: nothing was chosen. */
  'app.backup.make': { input: { password: string }; output: import('./backup').BackupAbout | null };
  'app.backup.choose': { input: undefined; output: import('./backup').BackupAbout | null };
  /** Looks at the chosen copy in full, asks, and starts Milo again with it. False: the user said no. */
  'app.backup.restore': { input: { password: string }; output: boolean };
  'app.backup.undo': { input: undefined; output: boolean };
  'app.openFolder': { input: { target: 'data' | 'logs' }; output: boolean };
  'app.diagnostics': {
    input: undefined;
    output: {
      events: { at: string; code: 'startup' | 'operation-failed'; operation: string }[];
      security: { sandbox: true; contextIsolation: true; nodeIntegration: false };
    };
  };
  'app.zoom': { input: { action: 'in' | 'out' | 'reset' }; output: number };
  'window.control': { input: { action: 'minimize' | 'maximize' | 'close' }; output: boolean };
  'window.state': {
    input: undefined;
    output: { maximized: boolean; minimized: boolean; visible: boolean; focused: boolean };
  };
  'link.open': { input: { url: string; external?: boolean }; output: boolean };
  'clipboard.write': { input: { text: string }; output: boolean };
}
export type Operation = keyof Operations;
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
export interface MiloBridge {
  /** Set in the phone app, which reaches Milo on the computer through the same operations. */
  phone?: true;
  invoke<K extends Operation>(
    operation: K,
    input: Operations[K]['input'],
  ): Promise<Result<Operations[K]['output']>>;
  dropAttachments(chatId: string, files: File[]): Promise<Result<Attachment[]>>;
  onShortcut(
    listener: (action: 'search' | 'new-chat' | 'home' | 'settings' | 'preferences' | 'side-chat' | 'workspace-hub') => void,
  ): () => void;
  /** Account status pushed by main whenever it changes. */
  onAccounts(listener: (snapshot: AccountSnapshot) => void): () => void;
  /** Conversations changed from a phone, not from this window. */
  onChanged(listener: () => void): () => void;
  /** Everything else main tells the window by itself. */
  onPush(listener: (push: Push) => void): () => void;
}
declare global {
  interface Window {
    milo: MiloBridge;
  }
}
