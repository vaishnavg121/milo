import { GIT_LOGIN } from './share';
import { TELLS, type TellKind } from './tells';
import { REPO } from './github';
import { WIDGETS } from './home';
import { LANGUAGES, MEDIA_PARTS, MOODS, VOICES } from './media';
import { SPREADS, THEME_IDS, type SpreadName } from './appearance';
import { WAY_NAMES } from './ways';
import { zoomSteps } from './zoom';
import type { DockNode } from './dock';
import { z } from 'zod';
import { isAccountRoute } from './runtimes';
import { APPROVAL_LEVELS } from './approvalLevels';
import { MAX_ATTACHMENTS, type DroppedFile } from './attachments';
import { MAX_HANDOFF_CHARS } from './handoff';
import { ABOUT_MOST } from './projectMemory';
import { PLACES } from './posts';
import { ROUTINE_LIMITS, routineRulesSchema, routineStepSchema, routineTimeSchema } from './routines';
import { cutChangeSchema } from './cuts';
import { VIDEO_KINDS, VIDEO_SHAPES, videoTuneSchema, videoTurnSchema, videoClipsSchema, videoStyleSchema, videoMixSchema, videoVoiceSchema, type VideoKind, type VideoShape } from './videos';
import { TEAM_RUNTIMES } from './team';
import { LIMIT_HELPERS } from './workLimits';
const id = z.uuid();
const shareBox = z.string().regex(/^[0-9a-f]{40}$/);
const gitLogin = z.string().regex(GIT_LOGIN);
const shareKey = z.string().regex(/^[\w-]{43}$/);
const githubRepo = z.string().regex(REPO);
const githubPage = z.number().int().min(1).max(1000);
const githubTarget = { chatId: id.optional(), workspaceId: id.optional() };
const memoryId = z.string().min(1).max(40);
/** A skill's name as a folder. */
const skill = z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/);
// ---------------------------------------------------------------- plugins (v0.10.5)
const pluginId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/);
const postPlace = z.enum(PLACES as [string, ...string[]]) as unknown as z.ZodType<import('./posts').PostPlace>;
const routineModels = z.strictObject({ team: z.enum(['free', 'helped', 'paid']), share: z.boolean(), budget: z.number().int().min(1).max(100) });
const pluginRuntime = z.enum(['claude-code', 'codex', 'cursor', 'opencode', 'antigravity']);
const settingName = z.string().regex(/^[A-Za-z_][A-Za-z0-9_-]{0,63}$/);
const pluginSetting = z.strictObject({ name: settingName, secret: z.boolean(), value: z.string().max(4096).optional() });
const pluginCapability = z.enum(['read-files', 'modify-files', 'execute-commands', 'network', 'read-repositories', 'modify-repositories', 'read-databases', 'modify-databases', 'send-messages', 'browser', 'deploy', 'documentation', 'design']);
const pluginScope = z.union([z.strictObject({ kind: z.literal('global') }), z.strictObject({ kind: z.literal('project'), workspaceId: id, name: z.string().max(200) })]);
const pluginRuntimes = z.strictObject({ 'claude-code': z.boolean().optional(), codex: z.boolean().optional(), cursor: z.boolean().optional(), opencode: z.boolean().optional(), antigravity: z.boolean().optional() });
/** A reviewed plugin, or one of the open list (registry:…) or of a package (package:…). */
const catalogId = z.string().regex(/^(?:[a-z0-9-]{1,40}|(?:registry|package):[\w.@/-]{1,240})$/i);
const pluginDraft = z.strictObject({
  name: z.string().min(1).max(60),
  transport: z.enum(['stdio', 'http', 'milo']),
  command: z.string().max(1024).nullable().optional(),
  args: z.array(z.string().max(1000)).max(40).optional(),
  cwd: z.string().max(1024).nullable().optional(),
  url: z.string().max(2048).nullable().optional(),
  env: z.array(pluginSetting).max(40).optional(),
  headers: z.array(pluginSetting).max(40).optional(),
  scope: pluginScope.optional(),
  runtimes: pluginRuntimes.optional(),
  capabilities: z.array(pluginCapability).max(20).optional(),
  catalogId: catalogId.nullable().optional(),
  description: z.string().max(400).optional(),
});
const pluginSecretsInput = z.record(z.string().regex(/^(env|header):[A-Za-z_][A-Za-z0-9_-]{0,63}$/), z.string().max(8192));
const toolNames = z.array(z.string().max(120)).max(200);
const pluginSchemas = {
  'plugins.list': z.strictObject({ workspaceId: id.optional() }).optional(),
  'plugins.catalog': z.undefined(),
  'plugins.preview': z.strictObject({ draft: pluginDraft }),
  'plugins.install': z.strictObject({ draft: pluginDraft, secrets: pluginSecretsInput.optional() }),
  'plugins.update': z.strictObject({
    id: pluginId,
    change: z.strictObject({ name: z.string().min(2).max(60).optional(), runtimes: pluginRuntimes.optional(), sideChat: z.boolean().optional(), enabled: z.boolean().optional(), capabilities: z.array(pluginCapability).max(20).optional(), disabledTools: toolNames.optional(), readOnlyTools: toolNames.optional(), scope: pluginScope.optional(), args: z.array(z.string().max(1000)).max(40).optional(), cwd: z.string().max(1024).nullable().optional(), url: z.string().max(2048).optional() }),
    secrets: pluginSecretsInput.optional(),
  }),
  'plugins.remove': z.strictObject({ id: pluginId }),
  'plugins.test': z.strictObject({ id: pluginId }),
  'plugins.call': z.strictObject({ id: pluginId, tool: z.string().min(1).max(120), args: z.record(z.string(), z.unknown()), confirmWrite: z.boolean().optional() }),
  'plugins.cancel': z.strictObject({ id: pluginId }),
  'plugins.signIn': z.strictObject({ id: pluginId }),
  'plugins.signOut': z.strictObject({ id: pluginId }),
  'plugins.logs': z.strictObject({ id: pluginId.optional() }),
  'plugins.calls': z.strictObject({ chatId: id.optional(), pluginId: pluginId.optional() }).optional(),
  'plugins.external': z.strictObject({ workspaceId: id.optional() }).optional(),
  'plugins.import': z.strictObject({ runtime: pluginRuntime, file: z.string().min(1).max(1024), name: z.string().min(1).max(80) }),
  'plugins.forChat': z.strictObject({ chatId: id, runtime: pluginRuntime.optional() }),
  'plugins.setForChat': z.strictObject({ chatId: id, pluginId, on: z.boolean() }),
  'plugins.quick': z.strictObject({ id: pluginId, on: z.boolean() }),
  'plugins.quickWeb': z.strictObject({ on: z.boolean().optional() }),
  'plugins.capabilities': z.undefined(),
};
/** A font family name safe inside a quoted CSS value (see shared/typography SAFE_FAMILY). */
const fontFamilyName = z.string().regex(/^[\p{L}\p{N} .,&'()+_-]{1,80}$/u);
const name = z
  .string()
  .trim()
  .min(1, 'A name is required.')
  .max(100)
  .refine((s) => !/[\x00-\x1f]/.test(s), 'Control characters are not allowed.');
const description = z.string().trim().max(4000);
const empty = z.undefined();
/** `project-`: the tab for a page that agents built. */
const previewId = z.string().max(60).regex(/^browser(?::(?:project-)?[a-f0-9-]{36})?$/);
const projectId = id.nullable();
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const tellSwitches = z.partialRecord(z.enum(TELLS.map((t) => t.id) as [TellKind, ...TellKind[]]), z.boolean());
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const plainStudio = {
  base: z.enum(['dark', 'light', 'black', 'system']),
  palette: z.enum(THEME_IDS as [string, ...string[]]),
  accentMode: z.enum(['single', 'dual', 'triple']),
  colors: z.tuple([colour, colour, colour]),
  glass: z.enum(['off', 'subtle', 'frosted']),
};
export const themeStudioSchema = z.strictObject({
  version: z.literal(5),
  ...plainStudio,
  night: z.enum(['dark', 'black']),
  moving: z.strictObject({
    on: z.boolean(),
    way: z.enum(WAY_NAMES as [string, ...string[]]),
    strength: z.enum(['calm', 'full']),
    dots: z.enum(['fine', 'finer']),
    speed: z.enum(['slow', 'normal']),
  }),
  change: z.strictObject({
    spread: z.enum(SPREADS.map(([name]) => name) as [SpreadName, ...SpreadName[]]),
    time: z.enum(['quick', 'slow', 'very-slow']),
  }),
});
const workspaceLayoutSchema = z.strictObject({
  explorer: z.number().min(15).max(32),
  agent: z.number().min(20).max(38),
  terminal: z.number().min(18).max(48),
  focus: z.boolean(),
  preview: z.boolean(),
  projectId: id.nullable(),
  explorerHidden: z.boolean().optional(),
  assistantHidden: z.boolean().optional(),
  terminalHidden: z.boolean().optional(),
});
export const relativePath = z
  .string()
  .max(1024)
  .refine(
    (p) =>
      p === '' ||
      (!/[\\:\x00-\x1f]/.test(p) &&
        !p.startsWith('/') &&
        p
          .split('/')
          .every(
            (part) =>
              part !== '' &&
              part !== '.' &&
              part !== '..' &&
              !/[. ]$/.test(part) &&
              !/[<>"|?*]/.test(part) &&
              !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part),
          )),
    'Invalid workspace-relative path.',
  );
const filePath = relativePath.refine((p) => p.length > 0, 'Choose a file.');
const filename = filePath.refine((p) => !p.includes('/'), 'Use a single name.');
const scope = { workspaceId: id };
const terminalSize = {
  cols: z.number().int().min(2).max(500),
  rows: z.number().int().min(1).max(200),
};
export const workspaceSchemas = {
  'workspace.state': empty,
  'workspace.open': z.strictObject({ recentId: id.optional() }),
  'workspace.tabs': z.strictObject({
    ...scope,
    tabs: z.array(filePath).max(20),
    activeFile: filePath.nullable(),
  }),
  'workspace.list': z.strictObject({ ...scope, path: relativePath, showIgnored: z.boolean() }),
  'workspace.read': z.strictObject({ ...scope, path: filePath }),
  'workspace.image': z.strictObject({ ...scope, path: z.string().min(1).max(2048) }),
  'workspace.inspect': z.strictObject({ ...scope, paths: z.array(filePath).max(20) }),
  'workspace.write': z.strictObject({
    ...scope,
    path: filePath,
    content: z.string().max(2097152),
    revision: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  'workspace.saveAs': z.strictObject({
    ...scope,
    path: filePath,
    content: z.string().max(2097152),
    revision: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  'workspace.create': z.strictObject({
    ...scope,
    parent: relativePath,
    name: filename,
    kind: z.enum(['file', 'directory']),
  }),
  'workspace.rename': z.strictObject({ ...scope, path: filePath, name: filename }),
  'workspace.delete': z.strictObject({ ...scope, path: filePath }),
  'workspace.discard': z.strictObject({ paths: z.array(filePath).max(20) }),
  'workspace.unsaved': z.strictObject({ ...scope, files: z.array(z.strictObject({ path: filePath, content: z.string().max(2097152), revision: z.string().regex(/^[a-f0-9]{64}$/) })).max(20).optional() }),
  'workspace.dirty': z.strictObject({ count: z.number().int().min(0).max(20) }),
  'workspace.gitDiff': z.strictObject({ workspaceId: id, path: relativePath }),
  'workspace.git': z.strictObject(scope),
  'terminal.start': z.strictObject({ ...scope, cwd: relativePath, ...terminalSize }),
  'terminal.read': z.strictObject({ id, cursor: z.number().int().min(0) }),
  'terminal.input': z.strictObject({ id, data: z.string().max(65536) }),
  'terminal.resize': z.strictObject({ id, ...terminalSize }),
  'terminal.close': z.strictObject({ id }),
} as const;
const dockLeaf = z.strictObject({ type: z.literal('pane'), id: z.string().min(1).max(1200) });
const dockBranch = <T extends z.ZodType>(child: T) =>
  z.strictObject({
    type: z.literal('split'),
    id: z.string().min(1).max(1300),
    direction: z.enum(['horizontal', 'vertical']),
    ratio: z.number().min(20).max(80),
    first: child,
    second: child,
  });
const dockLevel1 = z.union([dockLeaf, dockBranch(dockLeaf)]);
const dockLevel2 = z.union([dockLeaf, dockBranch(dockLevel1)]);
const dockNodeSchema = z.union([dockLeaf, dockBranch(dockLevel2)]);
const acpSession = { workspaceId: id, chatId: id };
const acpValue = z.string().min(1).max(300).refine(s => !/[\x00-\x1f]/.test(s));
const cliRuntime = z.enum(['codex', 'claude-code', 'cursor']);
/** A runtime's exact model id; Cursor's carry its own parameters, e.g. `gpt-5.5[context=272k,reasoning=medium]`. */
const cliModelId = z.string().trim().min(1).max(200).regex(/^[\w.:/-]+(\[[\w.=,-]*\])?$/);
const cliRoute = z.union([z.enum(['subscription', 'api-key']), z.string().regex(/^account-[0-9a-f]{8}$/)]);
/** The CLI's own account or a further one; never the API key. */
export const planRoute = z.union([z.literal('subscription'), z.string().regex(/^account-[0-9a-f]{8}$/)]);
const accountsRuntime = z.enum(['codex', 'claude-code']);
const accountName = z.string().trim().min(1).max(40);
const cliChat = { runtime: cliRuntime, chatId: id, workspaceId: id.optional() };
const droppedName = z.string().min(1).max(1000);
export const droppedFiles: z.ZodType<DroppedFile[]> = z.array(z.union([
  z.strictObject({ path: z.string().min(1).max(32768) }),
  z.strictObject({ name: droppedName, data: z.instanceof(Uint8Array) }),
  z.strictObject({ name: droppedName, why: z.string().max(300) }),
])).min(1).max(5000);
export const schemas = {
  'recovery.prepare':z.strictObject({workspaceId:id,chatId:id}),
  'recovery.accept':z.strictObject({id,runtime:z.enum(['opencode','antigravity','codex','claude-code','cursor']),profileId:id.optional(),approved:z.boolean()}),
  'antigravity.install':z.strictObject({action:z.enum(['start','cancel','state'])}),
  'antigravity.cliAccount': z.union([
    z.strictObject({ action: z.enum(['sign-in', 'sign-out', 'switch-account', 'state']) }),
    z.strictObject({ action: z.enum(['cancel', 'open-browser', 'dismiss']), id }),
  ]),
  'connections.list': empty,
  'connections.add': z.strictObject({name, authentication: z.enum(['gemini-api-key', 'oauth-business']).optional()}),
  'connections.saveKey': z.strictObject({
    id,
    key: z.string().trim().min(1).max(4096).refine(value => !/[\r\n\0]/.test(value)),
  }),
  'connections.update': z.strictObject({id,name:name.optional(),makeDefault:z.boolean().optional(),defaults:z.record(acpValue,acpValue).refine(v=>Object.keys(v).length<=8).optional()}),
  'connections.remove': z.strictObject({id}),
  'connections.bind': z.strictObject({chatId:id,profileId:id}),
  'connections.current': z.strictObject({chatId:id}),
  'tools.take': empty,
  'antigravity.credentials': z.strictObject({profileId:id}).optional(),
  'antigravity.setupCancel': empty,
  // No command, path, arguments or working directory can be supplied by the renderer.
  'antigravity.terminal': z.union([
    z.strictObject({
      kind: z.literal('interactive'),
      workspaceId: id,
      tabId: z.string().regex(/^terminal:agy:[0-9a-f-]{36}$/).optional(),
    }),
    z.strictObject({ kind: z.literal('signin') }),
  ]),
  'antigravity.inspect': z.strictObject({ workspaceId: id, profileId:id.optional() }),
  'antigravity.setup': z.strictObject({ workspaceId: id, action: z.enum(['terminal', 'key']), profileId:id.optional() }),
  'runtime.get': z.strictObject({ chatId: id }),
  'runtime.select': z.strictObject({ chatId: id, runtime: z.enum(['opencode', 'antigravity', 'codex', 'claude-code', 'cursor']) }),
  // CLI runtimes: the renderer names only a runtime, a chat and a choice; never a path or command.
  'cliRuntime.status': z.strictObject({ runtime: cliRuntime, refresh: z.boolean().optional(), route: cliRoute.optional() }),
  'cliRuntime.refreshModels': z.strictObject({ runtime: cliRuntime }),
  'cliRuntime.install': z.strictObject({ runtime: cliRuntime }),
  'handoff.prepare': z.strictObject({
    chatId: id,
    workspaceId: id.optional(),
    runtime: z.enum(['opencode', 'antigravity', 'codex', 'claude-code', 'cursor']),
    options: z
      .strictObject({
        strategy: z.enum(['maximum', 'notebook', 'smart', 'incremental', 'custom']).optional(),
        layers: z.array(z.enum(['objective', 'history', 'checkpoint', 'project', 'evidence', 'attachments', 'sync'])).max(7).optional(),
        budgetTokens: z.number().int().min(2000).max(2_000_000).optional(),
        messageIds: z.array(id).max(5000).optional(),
        record: z.boolean().optional(),
        note: z.string().max(2000).optional(),
        model: z.string().min(1).max(300).optional(),
      })
      .optional(),
  }),
  'handoff.approve': z.strictObject({ id, text: z.string().min(1).max(MAX_HANDOFF_CHARS).optional() }),
  'handoff.cancel': z.strictObject({ id }),
  'jev.status': z.undefined(),
  'jev.configure': z.strictObject({ provider: z.enum(['typesafe', 'vercel-gateway']), model: z.string().regex(/^[\w./-]{1,80}$/) }),
  'jev.saveKey': z.strictObject({ key: z.string().trim().min(16).max(512) }),
  'jev.removeKey': z.undefined(),
  'jev.picker': z.strictObject({ picker: z.enum(['jev', 'milo']) }),
  'jev.test': z.undefined(),
  'jev.evaluate': z.strictObject({
    requestId: id,
    state: z.string().min(1).max(200_000),
    questions: z.record(
      z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
      z.discriminatedUnion('type', [
        z.strictObject({ type: z.literal('noul'), instructions: z.string().min(1).max(20_000), criteria: z.strictObject({ true: z.string().max(4000), false: z.string().max(4000) }).optional() }),
        z.strictObject({ type: z.literal('choice'), instructions: z.string().max(20_000).optional(), criteria: z.record(z.string().min(1).max(200), z.string().max(4000)) }),
        z.strictObject({ type: z.literal('score'), instructions: z.string().max(20_000).optional(), criteria: z.array(z.string().min(1).max(4000)).min(2).max(10) }),
      ]),
    ),
    decisionType: z.string().max(64).optional(),
    templateId: z.string().max(64).optional(),
    templateVersion: z.number().int().min(0).max(1000).optional(),
    saveState: z.boolean().optional(),
  }),
  'jev.cancel': z.strictObject({ requestId: id }),
  'telemetry.summary': z.strictObject({ workspaceId: id.optional(), runtime: z.enum(['opencode', 'antigravity', 'codex', 'claude-code', 'cursor']).optional(), outcome: z.enum(['complete', 'stopped', 'stop-unconfirmed', 'error', 'refused', 'interrupted']).optional(), sinceDays: z.union([z.literal(1), z.literal(7), z.literal(30), z.literal(90), z.literal(365)]).optional() }),
  'telemetry.configure': z.strictObject({ enabled: z.boolean().optional(), retentionDays: z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(365)]).optional() }),
  'telemetry.clear': z.union([z.undefined(), z.strictObject({ before: z.iso.datetime().optional() })]),
  'telemetry.export': z.undefined(),
  'intel.state': z.strictObject({ workspaceId: id }),
  'intel.refresh': z.strictObject({ workspaceId: id }),
  'intel.forget': z.strictObject({ workspaceId: id }),
  'intel.configure': z.strictObject({ enabled: z.boolean() }),
  'intel.note': z.union([z.strictObject({ workspaceId: id, action: z.literal('add'), text: z.string().trim().min(1).max(500) }), z.strictObject({ workspaceId: id, action: z.literal('remove'), id: z.string().regex(/^[0-9a-f]{12}$/) })]),
  'intel.exclude': z.strictObject({ workspaceId: id, factId: z.string().min(1).max(400), excluded: z.boolean() }),
  'jev.journal': z.union([z.strictObject({ action: z.literal('list') }), z.strictObject({ action: z.literal('delete'), id }), z.strictObject({ action: z.literal('clear') })]),
  'cliRuntime.favorite': z.strictObject({ runtime: cliRuntime, model: cliModelId, favorite: z.boolean() }),
  'cliRuntime.catalog': z.undefined(),
  'cliRuntime.offer': z.strictObject({ runtime: cliRuntime, route: cliRoute }),
  'accounts.status': z.strictObject({ refresh: z.enum(['antigravity', 'codex', 'claude-code', 'cursor']).optional(), route: cliRoute.optional() }).optional(),
  'cliRuntime.state': z.strictObject(cliChat),
  'cliRuntime.configure': z.strictObject({ ...cliChat, model: cliModelId.optional(), effort: z.string().trim().min(1).max(40).regex(/^[\w-]+$/).optional(), route: cliRoute.optional() }),
  'cliRuntime.send': z.strictObject({ ...cliChat, text: z.string().trim().min(1).max(60000), attachments: z.array(id).max(MAX_ATTACHMENTS).optional() }),
  'cliRuntime.stop': z.strictObject(cliChat),
  'cliRuntime.answer': z.strictObject({
    runtime: z.enum(['codex', 'claude-code', 'cursor']),
    chatId: id,
    workspaceId: id.optional(),
    questionId: id,
    answers: z.record(z.string().max(200), z.array(z.string().max(4000)).max(20)).nullable(),
  }),
  'cliRuntime.approve': z.strictObject({ ...cliChat, approvalId: id, decision: z.enum(['accept', 'acceptForSession', 'decline']) }),
  'cliRuntime.login': z.strictObject({ runtime: cliRuntime, workspaceId: id.optional(), route: planRoute.optional(), cancel: z.literal(true).optional(), linkOnly: z.literal(true).optional() }),
  'cliRuntime.signInLink': z.strictObject({ runtime: z.enum(['codex', 'claude-code', 'cursor']), route: planRoute.optional() }),
  'cliRuntime.accounts': z.discriminatedUnion('action', [
    z.strictObject({ action: z.literal('list'), runtime: accountsRuntime }),
    z.strictObject({ action: z.literal('add'), runtime: accountsRuntime, name: accountName }),
    z.strictObject({ action: z.literal('rename'), runtime: accountsRuntime, route: planRoute, name: accountName }),
    z.strictObject({ action: z.literal('default'), runtime: accountsRuntime, route: planRoute }),
    z.strictObject({ action: z.literal('remove'), runtime: accountsRuntime, route: planRoute }),
  ]),
  'cliRuntime.logout': z.strictObject({ runtime: cliRuntime, intent: z.enum(['sign-out', 'change-account']).optional(), route: planRoute.optional() }),
  'cliRuntime.saveKey': z.strictObject({ runtime: cliRuntime, key: z.string().trim().min(20).max(400) }),
  'cliRuntime.removeKey': z.strictObject({ runtime: cliRuntime }),
  'agents.version': z.strictObject({ agent: z.enum(['codex', 'claude-code', 'cursor', 'opencode']), action: z.enum(['look', 'again', 'allow']) }),
  'cliRuntime.executable': z.strictObject({ runtime: cliRuntime, action: z.enum(['choose', 'automatic']) }),
  'cliRuntime.terminal': z.strictObject({ runtime: cliRuntime, purpose: z.enum(['interactive', 'login']), route: planRoute.optional(), workspaceId: id.optional(), tabId: z.string().regex(/^terminal:cli:[0-9a-f-]{36}$/).optional() }),
  'antigravity.detect': empty,
  'antigravity.executable': z.strictObject({ action: z.enum(['choose', 'automatic']) }),
  'antigravity.state': z.strictObject(acpSession),
  'antigravity.connect': z.strictObject(acpSession),
  'antigravity.authenticate': z.strictObject({ ...acpSession, methodId: acpValue }),
  'antigravity.configure': z.strictObject({ ...acpSession, values: z.record(acpValue, acpValue).refine(v => Object.keys(v).length > 0 && Object.keys(v).length <= 8) }),
  'antigravity.prompt': z.strictObject({ ...acpSession, text: z.string().trim().min(1).max(60000) }),
  'antigravity.cancel': z.strictObject(acpSession),
  'antigravity.permission': z.strictObject({ ...acpSession, requestId: id, optionId: acpValue.nullable() }),
  'antigravity.disconnect': z.strictObject(acpSession),
  'agent.detect': empty,
  'agent.place': z.strictObject({ chatId: id, quiet: z.boolean().optional(), first: z.string().max(400_000).optional() }),
  'agent.connect': z.strictObject({ workspaceId: id }),
  'agent.disconnect': empty,
  'agent.state': z.strictObject({
    workspaceId: id,
    afterRevision: z.number().int().min(-1).optional(),
  }),
  'agent.interfaceMode': z.strictObject({ workspaceId: id, id, mode: z.enum(['chat', 'work']) }),
  'agent.audit': z.strictObject({ workspaceId: id }),
  'agent.verifyBatch': z.strictObject({
    workspaceId: id,
    models: z
      .array(
        z.strictObject({
          providerId: z.string().min(1).max(200),
          modelId: z.string().min(1).max(200),
        }),
      )
      .min(1)
      .max(51),
    timeoutMs: z.number().int().min(1000).max(90000),
    budgetMs: z.number().int().min(1000).max(600000),
    acknowledgeUsage: z.literal(true),
  }),
  'agent.test.cancel': z.strictObject({ workspaceId: id }),
  'agent.models': z.strictObject({
    workspaceId: id,
    query: z.string().max(200),
    providerId: z.string().max(200),
    filter: z.enum(['all', 'ready', 'setup', 'favorites', 'recent', 'project', 'connected', 'free']),
    offset: z.number().int().min(0).max(20000),
  }),
  'agent.favorite': z.strictObject({
    workspaceId: id,
    providerId: z.string().min(1).max(200),
    modelId: z.string().min(1).max(200),
    favorite: z.boolean(),
  }),
  'agent.refresh': z.strictObject({
    workspaceId: id,
    broader: z.boolean().optional(),
    requested: z
      .strictObject({ providerId: z.string().min(1).max(200), modelId: z.string().min(1).max(200) })
      .optional(),
  }),
  'agent.configure': z.strictObject({
    workspaceId: id,
    id,
    providerId: z.string().min(1).max(200),
    modelId: z.string().min(1).max(200),
    agentId: z.string().min(1).max(200),
    variantId: z.string().min(1).max(100).nullable(),
  }),
  'agent.connectKey': z.strictObject({ workspaceId: id, providerId: z.string().min(1).max(200), key: z.string().trim().min(8).max(4096), fields: z.record(z.string().max(100), z.string().trim().min(1).max(500)).optional() }),
  'agent.oauth': z.union([
    z.strictObject({ workspaceId: id, providerId: z.string().min(1).max(200), action: z.literal('start'), methodId: z.string().min(1).max(200) }),
    z.strictObject({ workspaceId: id, providerId: z.string().min(1).max(200), action: z.enum(['status', 'cancel']), attemptId: z.string().min(1).max(200) }),
    z.strictObject({ workspaceId: id, providerId: z.string().min(1).max(200), action: z.literal('complete'), attemptId: z.string().min(1).max(200), code: z.string().trim().max(4096).optional() }),
  ]),
  'agent.auth': z.strictObject({
    workspaceId: id,
    providerId: z.string().min(1).max(200),
    action: z.enum(['login', 'profiles']),
  }),
  'agent.test': z.strictObject({
    workspaceId: id,
    providerId: z.string().min(1).max(200),
    modelId: z.string().min(1).max(200),
    variantId: z.string().min(1).max(100).nullable(),
    acknowledgeUsage: z.literal(true),
  }),
  'agent.create': z.strictObject({
    workspaceId: id,
    projectId: id.nullable(),
    providerId: z.string().min(1).max(200),
    modelId: z.string().min(1).max(200),
    agentId: z.string().min(1).max(200),
    title: name,
    variantId: z.string().min(1).max(100).nullable().optional(),
    interfaceMode: z.enum(['chat', 'work']).optional(),
    chatId: id.optional(),
    firstPrompt: z.string().trim().min(1).max(30000).optional(),
  }),
  'agent.resume': z.strictObject({ workspaceId: id, id }),
  'agent.prompt': z.strictObject({
    workspaceId: id,
    id,
    text: z.string().trim().min(1).max(30000),
    attachments: z.array(id).max(MAX_ATTACHMENTS).optional(),
    configuration: z.strictObject({
      providerId: z.string().min(1).max(200),
      modelId: z.string().min(1).max(200),
      agentId: z.string().min(1).max(200),
      variantId: z.string().min(1).max(100).nullable(),
    }),
  }),
  'agent.stop': z.strictObject({ workspaceId: id, id }),
  'agent.permission': z.strictObject({
    workspaceId: id,
    id,
    requestId: z.string().min(1).max(200),
    decision: z.enum(['once', 'always', 'reject']),
  }),
  ...workspaceSchemas,
  snapshot: empty,
  'ui.route': z.union([
    z.strictObject({
      page: z.enum(['home', 'chats', 'projects', 'workspace', 'agents', 'settings', 'plugins', 'skills', 'routines', 'videos', 'brain']),
    }),
    z.strictObject({ page: z.enum(['chat', 'project', 'folder']), id }),
  ]),
  'project.pin': z.strictObject({ id, pinned: z.boolean() }),
  'project.create': z.strictObject({ name, description, directoryToken: id.optional() }),
  'project.update': z.strictObject({ id, name, description, directoryToken: id.optional() }),
  'project.remove': z.strictObject({ id }),
  'directory.choose': empty,
  'preview.action': z.strictObject({
    action: z.enum(['open', 'back', 'forward', 'reload', 'stop', 'hide', 'state', 'popup', 'zoom-in', 'zoom-out', 'zoom-reset', 'dismiss']),
    id: previewId.optional(),
    url: z.string().max(2048).optional(),
  }),
  'preview.picture': z.strictObject({ id: previewId }),
  'preview.bounds': z.strictObject({
    id: previewId.optional(),
    x: z.number().finite().min(-10000).max(10000),
    y: z.number().finite().min(-10000).max(10000),
    width: z.number().finite().min(0).max(10000),
    height: z.number().finite().min(0).max(10000),
    visible: z.boolean(),
  }),
  'attachment.paste': z.strictObject({
    chatId: id,
    mime: z.literal('image/png'),
    base64: z
      .string()
      .min(1)
      .max(28 * 1024 * 1024)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  }),
  'attachment.excerpt': z.strictObject({
    chatId: id,
    from: z.enum(['main', 'side']),
    source: z.string().trim().min(1).max(100),
    text: z.string().trim().min(1).max(200000),
  }),
  'attachment.pick': z.strictObject({ chatId: id, kind: z.enum(['files', 'folder', 'picture']) }),
  'attachment.allow': z.strictObject({ chatId: id, id }),
  'attachment.list': z.strictObject({ chatId: id }),
  'attachment.remove': z.strictObject({ chatId: id, id }),
  'attachment.preview': z.strictObject({ chatId: id, id }),
  'attachment.extract': z.strictObject({
    chatId: id,
    id,
    names: z.array(z.string().min(1).max(500)).min(1).max(MAX_ATTACHMENTS),
  }),
  'chat.mode': z.strictObject({ id, mode: z.enum(['chat', 'work']) }),
  'chat.draft': z.strictObject({ id, text: z.string().max(100000) }),
  'chat.export': z.strictObject({ id, format: z.enum(['markdown', 'json']) }),
  'incognito.open': empty,
  'incognito.close': z.strictObject({ id }),
  'chat.create': z.strictObject({
    title: name.optional(),
    projectId: projectId.optional(),
    draft: z.boolean().optional(),
    fresh: z.boolean().optional(),
    folder: id.optional(),
  }),
  'chat.update': z.strictObject({
    id,
    title: name.optional(),
    pinned: z.boolean().optional(),
    projectId: projectId.optional(),
  }),
  'ask.seen': z.strictObject({ id }),
  'ask.answer': z.strictObject({ id, response: z.number().int().min(0).max(9), checked: z.boolean() }),
  'folder.save': z.strictObject({ id: id.optional(), name: z.string().trim().min(1).max(60), chatId: id.optional() }),
  'folder.pin': z.strictObject({ id, pinned: z.boolean() }),
  'folder.move': z.strictObject({ chatId: id, folder: id.nullable() }),
  'folder.remove': z.strictObject({ id }),
  'chat.remove': z.strictObject({ id }),
  'chat.get': z.strictObject({ id }),
  'message.save': z.strictObject({
    chatId: id,
    content: z.string().trim().min(1).max(100000),
    attachments: z.array(id).max(MAX_ATTACHMENTS).optional(),
  }),
  search: z.strictObject({ query: z.string().trim().max(200) }),
  'preferences.update': z.strictObject({
    browserLinks: z.enum(['internal', 'external']).optional(),
    browserRestore: z.boolean().optional(),
    browserZoom: z.number().min(.5).max(2.5).optional(),
    layoutResetRevision: z.number().int().min(0).max(2147483647).optional(),
    settingsSection: z
      .enum(['general', 'appearance', 'models', 'accounts', 'usage', 'memory', 'workspace', 'privacy', 'advanced', 'phone', 'sharing', 'about', 'notifications'])
      .optional(),
    antigravityFavorites: z.array(acpValue).max(100).optional(),
    startup: z.enum(['restore', 'new-chat']).optional(),
    defaultProjectId: id.nullable().optional(),
    defaultChatMode: z.enum(['chat', 'work']).optional(),
    automaticChatNames: z.boolean().optional(),
    keepRunning: z.boolean().optional(),
    notifications: z.boolean().optional(),
    tells: z.strictObject({
      computer: tellSwitches.optional(), phone: tellSwitches.optional(),
      quiet: z.strictObject({ from: clockTime, to: clockTime }).nullable().optional(), sound: z.boolean().optional(),
    }).optional(),
    openCodeDefaults: z.strictObject({
      providerId: acpValue, modelId: acpValue, agentId: acpValue, variantId: acpValue.nullable(),
    }).nullable().optional(),
    zoomFactor: z
      .literal([...zoomSteps])
      .optional(),
    fontFamily: z.enum(['system', 'segoe', 'arial']).optional(),
    sidebarWidth: z.number().int().min(170).max(320).optional(),
    homeWidgets: z.array(z.strictObject({ kind: z.enum(WIDGETS), wide: z.boolean() })).max(WIDGETS.length).refine((all) => new Set(all.map((w) => w.kind)).size === all.length, 'Each widget is there once.').optional(),
    rightPanel: z.strictObject({ open: z.boolean(), tab: z.enum(['side', 'hub']), width: z.number().int().min(300).max(900) }).optional(),
    sideChatActive: z.record(id, id).optional(),
    dockSize: z.number().min(30).max(70).optional(),
    dockLayouts: z
      .record(
        z.string().max(100),
        z
          .strictObject({
            version: z.literal(1),
            tree: dockNodeSchema.optional(),
            direction: z.enum(['horizontal', 'vertical']),
            ratio: z.number().min(20).max(80),
            tabs: z
              .array(
                z.strictObject({
                  id: z.string().min(1).max(1100),
                  kind: z.enum(['files', 'editor', 'terminal', 'browser', 'git', 'github']),
                  title: z.string().max(100).optional(),
                  path: relativePath.optional(),
                  profile: z.enum(['antigravity-cli', 'antigravity-signin', 'codex-cli', 'claude-code-cli', 'claude-code-login', 'cursor-cli', 'cursor-login', 'cli-install']).optional(),
                }),
              )
              .max(30),
            panes: z
              .array(
                z.strictObject({
                  id: z.string().min(1).max(1200).optional(),
                  tabs: z.array(z.string().max(1100)).max(30),
                  active: z.string().max(1100).nullable(),
                }),
              )
              .max(4),
            closed: z
              .array(
                z.strictObject({
                  id: z.string().min(1).max(1100),
                  kind: z.enum(['files', 'editor', 'terminal', 'browser', 'git', 'github']),
                  title: z.string().max(100).optional(),
                  path: relativePath.optional(),
                  profile: z.enum(['antigravity-cli', 'antigravity-signin', 'codex-cli', 'claude-code-cli', 'claude-code-login', 'cursor-cli', 'cursor-login', 'cli-install']).optional(),
                }),
              )
              .max(10),
          })
          .refine((v) => {
            if (!v.tree) return true;
            const nodes: string[] = [],
              leaves: string[] = [];
            function visit(n: DockNode) {
              nodes.push(n.id);
              if (n.type === 'pane') leaves.push(n.id);
              else {
                visit(n.first);
                visit(n.second);
              }
            }
            visit(v.tree);
            return (
              new Set(nodes).size === nodes.length &&
              leaves.length === v.panes.length &&
              new Set(v.panes.map((p) => p.id)).size === v.panes.length &&
              v.panes.every((p) => p.id && leaves.includes(p.id))
            );
          }, 'Invalid dock tree.'),
      )
      .refine((v) => Object.keys(v).length <= 50)
      .optional(),
    theme: z.enum(['obsidian', 'warm']).optional(),
    motion: z.enum(['system', 'reduced']).optional(),
    sidebarCollapsed: z.boolean().optional(),
    sidebarMode: z.enum(['expanded', 'collapsed', 'hover']).optional(),
    sendWithEnter: z.boolean().optional(),
    approvalLevel: z.enum(APPROVAL_LEVELS).optional(),
    chatHistoryCollapsed: z.boolean().optional(),
    miloScene: z.enum(['off', 'subtle', 'full']).optional(),
    // Version 4 comes from a phone app that is older than this Milo.
    themeStudio: z.union([themeStudioSchema, z.strictObject({ version: z.literal(4), ...plainStudio })]).optional(),
    workspaceLayout: workspaceLayoutSchema.optional(),
    workspaceTools: z
      .strictObject({
        editorFontSize: z.number().int().min(11).max(22),
        terminalFontSize: z.number().int().min(10).max(22),
        wordWrap: z.boolean(),
      })
      .optional(),
    typography: z
      .strictObject({
        ui: fontFamilyName.nullable(),
        uiWeight: z.number().int().min(300).max(700).optional(),
        chat: fontFamilyName.nullable(),
        chatSize: z.number().int().min(12).max(22),
        chatLineHeight: z.number().min(1.2).max(2),
        chatWeight: z.number().int().min(300).max(700).optional(),
        sideChat: fontFamilyName.nullable().optional(),
        sideChatSize: z.number().int().min(12).max(22).nullable().optional(),
        code: fontFamilyName.nullable(),
        codeLineHeight: z.number().min(1.2).max(2),
        codeLigatures: z.boolean().optional(),
        editor: fontFamilyName.nullable().optional(),
        terminal: fontFamilyName.nullable(),
        terminalLineHeight: z.number().min(1).max(1.6),
        favorites: z.array(fontFamilyName).max(40).optional(),
        recent: z.array(fontFamilyName).max(8).optional(),
      })
      .optional(),
  }),
  'fonts.list': z.undefined(),
  'fonts.library': z.undefined(),
  'fonts.catalog': z.strictObject({ refresh: z.boolean().optional() }).optional(),
  'fonts.download': z.strictObject({ id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/) }),
  'fonts.downloadPack': z.undefined(),
  'fonts.remove': z.strictObject({ id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/) }),
  'fonts.import': z.undefined(),
  'fonts.inspect': z.strictObject({ family: fontFamilyName }),
  ...pluginSchemas,
  'sidechat.list': z.strictObject({ parentId: id }),
  'sidechat.create': z.strictObject({ parentId: id, runtime: z.enum(['codex', 'claude-code', 'cursor']) }),
  'sidechat.configure': z.strictObject({
    id,
    mode: z.enum(['follow', 'snapshot', 'custom', 'independent']).optional(),
    strategy: z.enum(['maximum', 'smart']).optional(),
    custom: z.strictObject({ messageIds: z.array(id).max(500), layers: z.array(z.enum(['objective', 'history', 'checkpoint', 'project', 'evidence', 'attachments', 'sync'])).max(7) }).optional(),
    workspaceId: id.optional(),
  }),
  'sidechat.inspect': z.strictObject({ id, workspaceId: id.optional() }),
  'sidechat.prepare': z.strictObject({ id, workspaceId: id.optional() }),
  'sidechat.promote': z.strictObject({ id }),
  'auto.state': z.strictObject({ chatId: id }),
  'auto.open': z.strictObject({ chatId: id, open: z.boolean() }),
  'auto.start': z.strictObject({ chatId: id, statement: z.string().trim().min(1).max(100_000), options: z.strictObject({ installs: z.boolean(), openCode: z.boolean().optional(), discuss: z.boolean().optional(), free: z.boolean().optional(), git: z.boolean().optional(), github: z.enum(['private', 'public']).optional(), budget: z.number().int().min(0).max(100).optional(), agents: z.number().int().min(1).max(4).optional(), findSkills: z.boolean().optional(), share: z.boolean().optional(), picker: z.enum(['jev', 'milo']).optional() }), attachments: z.array(id).max(50).optional() }),
  'auto.next': z.strictObject({ chatId: id }),
  'auto.plugin': z.strictObject({ chatId: id, id: pluginId, on: z.boolean().optional(), tool: z.strictObject({ name: z.string().min(1).max(120), on: z.boolean() }).optional(), add: z.boolean().optional(), get: z.strictObject({ tool: z.string().min(1).max(120), yes: z.boolean() }).optional(), connect: z.strictObject({ key: z.string().trim().min(4).max(2000).optional(), stop: z.boolean().optional() }).optional() }),
  'auto.click': z.strictObject({ chatId: id, id, allow: z.boolean() }),
  'auto.skill': z.strictObject({ chatId: id, id: skill, on: z.boolean().optional(), scripts: z.boolean().optional() }),
  'update.view': empty,
  'update.act': z.strictObject({ action: z.enum(['look', 'download', 'pause', 'install', 'page', 'later']) }),
  'update.automatic': z.strictObject({ on: z.boolean() }),
  'voice.view': empty,
  'voice.online': z.strictObject({ use: z.enum(['cloudflare', 'groq']).nullable(), language: z.string().max(5).optional() }),
  'voice.groq': z.strictObject({ key: z.string().trim().min(10).max(400).regex(/^[\x21-\x7e]+$/, 'This is not a key.').nullable() }),
  'voice.download': z.strictObject({ action: z.enum(['start', 'cancel']) }),
  'voice.remove': empty,
  'voice.warm': empty,
  'voice.start': empty,
  'voice.audio': z.strictObject({ id, pcm: z.instanceof(Uint8Array).refine((d) => d.byteLength <= 2_000_000 && d.byteLength % 2 === 0, 'This is not sound.'), cut: z.number().int().min(0) }),
  'voice.stop': z.strictObject({ id }),
  'skills.view': z.strictObject({}),
  'skills.find': z.strictObject({ words: z.string().trim().min(2).max(60) }),
  'skills.open': z.strictObject({ id: skill }),
  'skills.keep': z.strictObject({ id: skill, hash: z.string().regex(/^[0-9a-f]{64}$/) }),
  'skills.look': z.strictObject({ now: z.boolean() }),
  'skills.news': z.strictObject({ id: skill }),
  'skills.update': z.strictObject({ id: skill, hash: z.string().regex(/^[0-9a-f]{64}$/) }),
  'skills.chat': z.strictObject({ chatId: id, draft: z.string().max(4000) }),
  'skills.search': z.strictObject({ chatId: id, words: z.string().trim().min(2).max(60) }),
  'skills.fetch': z.strictObject({ chatId: id, id: skill }),
  'skills.use': z.strictObject({ chatId: id, id: skill, hash: z.string().regex(/^[0-9a-f]{64}$/).nullable(), scripts: z.boolean() }),
  'skills.unuse': z.strictObject({ chatId: id, id: skill }),
  'skills.addFolder': z.strictObject({}),
  'skills.removeFolder': z.strictObject({ path: z.string().min(1).max(1000) }),
  'skills.set': z.strictObject({ id: skill, on: z.boolean() }),
  'skills.quick': z.strictObject({ on: z.boolean() }),
  'skills.remove': z.strictObject({ id: skill }),
  'skills.text': z.strictObject({ id: skill, chatId: id.nullable() }),
  'auto.preview': z.strictObject({ chatId: id }),
  'auto.looks': z.strictObject({ chatId: id }),
  'auto.say': z.strictObject({ chatId: id, text: z.string().trim().min(1).max(100_000), attachments: z.array(id).max(50).optional() }),
  'auto.pause': z.strictObject({ chatId: id }),
  'auto.resume': z.strictObject({ chatId: id }),
  'media.view': empty,
  'media.connect': z.strictObject({ service: z.enum(['cloudflare', 'nvidia']), key: z.string().trim().min(10).max(400).regex(/^[\x21-\x7e]+$/, 'This is not a key.'), account: z.string().trim().max(40).optional() }),
  'media.eleven': z.strictObject({ key: z.string().trim().min(10).max(400).regex(/^[\x21-\x7e]+$/, 'This is not a key.').nullable() }),
  'media.forget': z.strictObject({ service: z.enum(['cloudflare', 'nvidia']) }),
  'media.video': z.strictObject({ key: z.string().trim().min(10).max(400).regex(/^[\x21-\x7e]+$/, 'This is not a key.').nullable() }),
  'media.page': z.strictObject({ page: z.enum(['cloudflare', 'nvidia', 'agnes', 'elevenlabs', 'ffmpeg', 'music-licence', 'voices-licence', 'anime-licence']) }),
  'media.download': z.strictObject({ part: z.enum(MEDIA_PARTS), action: z.enum(['start', 'cancel']) }),
  'media.answer': z.strictObject({ part: z.enum(MEDIA_PARTS), yes: z.boolean() }),
  'media.remove': z.strictObject({ part: z.enum(MEDIA_PARTS) }),
  'media.act': z.strictObject({ who: z.enum(['man', 'woman']), mood: z.enum(MOODS.map((m) => m.id)) }),
  'media.listen': z.strictObject({ voice: z.enum(VOICES.map((v) => v.id)), language: z.enum(LANGUAGES.map((l) => l.id)).optional() }),
  'free.services': z.strictObject({}),
  'free.view': z.strictObject({}),
  'free.plan': z.strictObject({ provider: z.string().max(100), on: z.boolean() }),
  'free.service': z.strictObject({ provider: z.string().max(100), on: z.boolean() }),
  'free.look': z.strictObject({}),
  'free.read': z.strictObject({}),
  'free.download': z.strictObject({ model: z.string().min(1).max(200) }),
  'free.cancel': z.strictObject({}),
  'free.room': z.strictObject({ model: z.string().min(1).max(200) }),
  'free.rest': z.strictObject({ rest: z.enum(['now', 'five', 'keep']) }),
  'free.card': z.strictObject({}),
  'free.serve': z.strictObject({ on: z.boolean() }),
  'free.connect': z.strictObject({ workspaceId: id, service: z.string().min(1).max(100), key: z.string().trim().min(8).max(4096), account: z.string().regex(/^[0-9a-f]{32}$/).optional() }),
  'free.signIn': z.strictObject({ workspaceId: id }),
  'free.signInCancel': z.strictObject({}),
  'free.page': z.strictObject({ source: z.string().max(100), terms: z.string().max(300).optional() }),
  'free.notices': z.strictObject({}),
  'free.later': z.strictObject({ service: z.string().max(100) }),
  'free.keyEnds': z.strictObject({ service: z.string().max(100), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional() }),
  'guide.begin': empty,
  'guide.ask': z.strictObject({ id: z.uuid(), question: z.string().trim().min(3).max(2000), cards: z.boolean().optional() }),
  'cuts.view': z.undefined(),
  'cuts.create': z.strictObject({ wish: z.string().trim().min(3).max(4000), models: routineModels, key: z.uuid().optional() }),
  'cuts.bring': z.strictObject({ key: z.uuid(), name: z.string().trim().min(1).max(200), at: z.number().int().min(0), base64: z.string().max(12_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/) }),
  'cuts.go': z.strictObject({ id }),
  'cuts.say': z.strictObject({ id, text: z.string().trim().min(1).max(4000) }),
  'cuts.set': z.strictObject({ id, change: cutChangeSchema.optional(), models: routineModels.optional(), part: z.strictObject({ n: z.number().int().min(1), on: z.boolean() }).optional() }),
  'cuts.back': z.strictObject({ id }),
  'cuts.file': z.strictObject({ id, at: z.number().int().min(0) }),
  'cuts.stop': z.strictObject({ id }),
  'cuts.open': z.strictObject({ id }),
  'cuts.remove': z.strictObject({ id }),
  'videos.view': z.undefined(),
  'videos.create': z.strictObject({ idea: z.string().trim().min(3).max(8000), shape: z.enum(Object.keys(VIDEO_SHAPES) as [VideoShape, ...VideoShape[]]), length: z.number().int().min(10).max(90), models: routineModels, kind: z.enum(Object.keys(VIDEO_KINDS) as [VideoKind, ...VideoKind[]]).optional(), style: videoStyleSchema.optional(), look: id.optional(), blender: z.boolean().optional() }),
  'videos.go': z.strictObject({ id }),
  'videos.say': z.strictObject({ id, text: z.string().trim().min(1).max(4000), scene: id.optional() }),
  'videos.set': z.strictObject({ id, name: z.string().trim().min(1).max(60).optional(), voice: videoVoiceSchema.optional(), music: videoTuneSchema.optional(), turn: videoTurnSchema.optional(), style: videoStyleSchema.optional(), look: id.optional(), mix: videoMixSchema.optional(), clips: videoClipsSchema.optional(), blender: z.boolean().optional(), captions: z.boolean().optional(), sounds: z.boolean().optional(), models: routineModels.optional(), skill: z.strictObject({ id: skill, on: z.boolean() }).optional() }),
  'videos.skill': z.strictObject({ id, skill }),
  'videos.scene': z.strictObject({ id, scene: id, say: z.string().trim().max(700).optional(), show: z.string().trim().min(1).max(2500).optional(), move: z.union([z.literal(-1), z.literal(1)]).optional(), remove: z.boolean().optional() }),
  'videos.addPicture': z.strictObject({ id, name: z.string().trim().min(1).max(200), base64: z.string().max(28_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/) }),
  'videos.file': z.strictObject({ id, scene: id.optional(), at: z.number().int().min(0) }),
  'videos.pictures': z.strictObject({ id, remove: z.string().min(1).max(80).optional() }),
  'videos.learn': z.strictObject({ from: z.enum(['file', 'web', 'words']), text: z.string().trim().max(2000).optional(), models: routineModels }),
  'videos.learnPicture': z.strictObject({ name: z.string().trim().min(1).max(200), base64: z.string().max(28_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/), models: routineModels }),
  'videos.forget': z.strictObject({ look: id }),
  'videos.back': z.strictObject({ id }),
  'videos.stop': z.strictObject({ id }),
  'videos.open': z.strictObject({ id }),
  'videos.remove': z.strictObject({ id }),
  'routines.view': z.undefined(),
  'routines.create': z.strictObject({ wish: z.string().trim().min(3).max(8000), models: routineModels.optional() }),
  'routines.say': z.strictObject({ id, text: z.string().trim().min(1).max(8000) }),
  'routines.answer': z.strictObject({ id, answers: z.array(z.strictObject({ id: z.string().min(1).max(60), text: z.string().max(2000) })).max(20), rest: z.boolean().optional() }),
  'routines.set': z.strictObject({ id, name: z.string().trim().min(1).max(60).optional(), time: routineTimeSchema.optional(), rules: routineRulesSchema.optional(), models: routineModels.optional(), style: z.string().max(6000).optional(), steps: z.array(routineStepSchema).min(1).max(ROUTINE_LIMITS.steps).optional(), plugin: z.strictObject({ id: pluginId, on: z.boolean() }).optional(), skill: z.strictObject({ id: skill, on: z.boolean().optional(), scripts: z.boolean().optional() }).optional() }),
  'routines.source': z.strictObject({ id, remove: z.string().min(1).max(1000).optional() }),
  'routines.deliver': z.strictObject({ id, on: z.boolean() }),
  'routines.approve': z.strictObject({ id, change: z.enum(['yes', 'no']).optional() }),
  'routines.switch': z.strictObject({ id, on: z.boolean() }),
  'routines.run': z.strictObject({ id, trial: z.boolean().optional() }),
  'routines.again': z.strictObject({ id }),
  'routines.stop': z.strictObject({ id }),
  'routines.decide': z.strictObject({ ask: id, value: z.string().min(1).max(20), text: z.string().max(4000).optional() }),
  'routines.open': z.strictObject({ id, run: id.optional(), file: z.string().min(1).max(400).optional() }),
  'routines.skill': z.strictObject({ id, skill }),
  'routines.read': z.strictObject({ id, run: id, file: z.string().min(1).max(400) }),
  'routines.remove': z.strictObject({ id }),
  'routines.windows': z.strictObject({ on: z.boolean() }),
  'posts.save': z.strictObject({ id, text: z.string().max(20_000) }),
  'posts.send': z.strictObject({ id, text: z.string().max(20_000).optional() }),
  'posts.set': z.strictObject({ id, to: z.enum(['hold', 'drop', 'done', 'missing', 'look', 'bare']) }),
  'posts.picture': z.strictObject({ id }),
  'posts.page': z.strictObject({ id }),
  'posts.connect': z.strictObject({ place: postPlace, app: z.strictObject({ id: z.string().trim().regex(/^[\x21-\x7e]{6,200}$/), secret: z.string().trim().regex(/^[\x21-\x7e]{6,300}$/).optional() }).optional() }),
  'posts.cancel': z.undefined(),
  'posts.disconnect': z.strictObject({ place: postPlace }),
  'posts.money': z.strictObject({ most: z.number().min(0).max(500) }),
  'posts.console': z.strictObject({ place: postPlace }),
  'brain.view': z.undefined(),
  'brain.vaults': z.undefined(),
  'brain.folders': z.undefined(),
  'brain.plugin': z.strictObject({ do: z.enum(['look', 'add', 'pair', 'remove']) }),
  'brain.facts': z.union([z.strictObject({ do: z.enum(['look', 'on', 'off']) }), z.strictObject({ do: z.enum(['yes', 'no']), id: z.string().regex(/^[0-9a-f-]{12}$/) })]),
  'brain.show': z.strictObject({ folders: z.array(z.string().max(400)).max(200) }),
  'brain.find': z.strictObject({ words: z.string().max(80), notes: z.number().int().min(0) }),
  'brain.open': z.strictObject({ id: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER) }),
  'vault.view': z.undefined(),
  'vault.choose': z.strictObject({ path: z.string().min(1).max(1000) }).optional(),
  'vault.forget': z.undefined(),
  'vault.read': z.strictObject({ path: z.string().min(1).max(400), on: z.boolean() }),
  'vault.write': z.strictObject({ projects: z.boolean().optional(), chats: z.boolean().optional() }),
  'vault.diary': z.strictObject({ on: z.boolean().optional(), time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional(), writer: z.enum(['free', 'here']).optional(), there: z.boolean().optional() }),
  'vault.diaryNow': z.undefined(),
  'vault.account': z.strictObject({ key: z.string().regex(/^(?:claude-code|codex|opencode):[\w.:-]{1,80}$/), answer: z.enum(['ask', 'yes', 'no']), chatId: id.optional() }),
  'vault.suggestion': z.strictObject({ id }),
  'vault.chat': z.strictObject({ chatId: id }),
  'vault.open': z.strictObject({ id: z.string().min(1).max(80) }),
  'memory.state': z.strictObject({ chatId: id }),
  'memory.page': z.undefined(),
  'memory.configure': z.strictObject({ enabled: z.boolean() }),
  'memory.user': z.discriminatedUnion('action', [
    z.strictObject({ action: z.literal('about'), text: z.string().max(ABOUT_MOST) }),
    z.strictObject({ action: z.literal('add'), text: z.string().trim().min(1).max(400) }),
    z.strictObject({ action: z.literal('edit'), id: memoryId, text: z.string().trim().min(1).max(400) }),
    z.strictObject({ action: z.literal('remove'), id: memoryId }),
    z.strictObject({ action: z.literal('enable'), enabled: z.boolean() }),
    z.strictObject({ action: z.literal('answer'), id: memoryId, yes: z.boolean() }),
  ]),
  'memory.main': z.discriminatedUnion('action', [
    z.strictObject({ action: z.literal('add'), text: z.string().trim().min(1).max(400) }),
    z.strictObject({ action: z.literal('edit'), id: memoryId, text: z.string().trim().min(1).max(400) }),
    z.strictObject({ action: z.literal('pin'), id: memoryId, pinned: z.boolean() }),
    z.strictObject({ action: z.literal('remove'), id: memoryId }),
    z.strictObject({ action: z.literal('restore'), id: memoryId }),
    z.strictObject({ action: z.literal('drop'), id: memoryId }),
  ]),
  'memory.project': z.strictObject({
    project: memoryId,
    change: z.discriminatedUnion('action', [
      z.strictObject({ action: z.literal('edit'), id: memoryId, text: z.string().trim().min(1).max(400) }),
      z.strictObject({ action: z.literal('pin'), id: memoryId, pinned: z.boolean() }),
      z.strictObject({ action: z.literal('remove'), id: memoryId }),
      z.strictObject({ action: z.literal('clear') }),
      z.strictObject({ action: z.literal('restore'), id: memoryId }),
      z.strictObject({ action: z.literal('drop'), id: memoryId }),
      z.strictObject({ action: z.literal('share'), shared: z.boolean() }),
      z.strictObject({ action: z.literal('rule-add'), text: z.string().trim().min(1).max(500) }),
      z.strictObject({ action: z.literal('rule-remove'), id: memoryId }),
      z.strictObject({ action: z.literal('answer'), id: memoryId, yes: z.boolean() }),
    ]),
  }),
  'memory.answer': z.strictObject({ chatId: id, id: z.string().min(1).max(40), yes: z.boolean() }),
  'notebook.page': z.strictObject({ project: memoryId, search: z.string().max(400).optional() }),
  'notebook.notes': z.strictObject({ chatId: id }),
  'notebook.change': z.strictObject({
    chatId: id,
    change: z.discriminatedUnion('action', [
      z.strictObject({ action: z.literal('edit'), id, text: z.string().trim().min(1).max(700) }),
      z.strictObject({ action: z.literal('reset'), id }),
      z.strictObject({ action: z.literal('pin'), id, pinned: z.boolean() }),
    ]),
  }),
  'recipe.make': z.strictObject({ chatId: id }),
  'recipe.list': z.undefined(),
  'recipe.change': z.discriminatedUnion('action', [
    z.strictObject({ action: z.literal('edit'), id: memoryId, title: z.string().trim().min(1).max(80), text: z.string().trim().min(1).max(4000) }),
    z.strictObject({ action: z.literal('remove'), id: memoryId }),
  ]),
  'record.points': z.strictObject({ chatId: id }),
  'record.change': z.strictObject({
    chatId: id,
    change: z.discriminatedUnion('action', [
      z.strictObject({ action: z.literal('add'), kind: z.enum(['decided', 'corrected', 'rejected', 'open']), text: z.string().trim().min(1).max(400) }),
      z.strictObject({ action: z.literal('edit'), id: memoryId, text: z.string().trim().min(1).max(400) }),
      z.strictObject({ action: z.literal('state'), id: memoryId, state: z.enum(['holds', 'done', 'outdated']) }),
      z.strictObject({ action: z.literal('remove'), id: memoryId }),
    ]),
  }),
  'record.unfinished': z.strictObject({ chatId: id }),
  'record.close': z.strictObject({ chatId: id, last: id }),
  'notebook.keep': z.strictObject({ chatId: id, out: z.boolean() }),
  'memory.saved': z.strictObject({ chatId: id, action: z.enum(['undo', 'close']) }),
  'team.view': z.strictObject({ chatId: id }),
  'team.agents': z.strictObject({ chatId: id, runtimes: z.array(z.enum(TEAM_RUNTIMES)).max(TEAM_RUNTIMES.length).optional() }),
  'team.start': z.strictObject({
    chatId: id,
    tasks: z.array(z.strictObject({ runtime: z.enum(TEAM_RUNTIMES), text: z.string().trim().min(1).max(100_000), route: z.string().max(40).refine((r) => r === 'subscription' || isAccountRoute(r), 'Unknown account.').optional(), model: z.string().min(1).max(200).optional(), effort: z.string().max(40).nullable().optional() })).min(1).max(4),
    message: z.string().max(100_000).optional(),
    attachments: z.array(id).max(MAX_ATTACHMENTS).optional(),
  }),
  'team.tell': z.strictObject({ chatId: id, helper: id, text: z.string().trim().min(1).max(20_000) }),
  'team.stop': z.strictObject({ chatId: id, helper: id }),
  'team.add': z.strictObject({ chatId: id, helper: id, sort: z.boolean().optional() }),
  'team.diff': z.strictObject({ chatId: id, helper: id }),
  'team.dismiss': z.strictObject({ chatId: id, helper: id }),
  'limits.view': z.strictObject({ chatId: id.nullable() }),
  'limits.set': z.strictObject({ chatId: id.nullable(), setting: z.strictObject({ choice: z.enum(['ask', 'free', 'agents']), helpers: z.array(z.enum(LIMIT_HELPERS)).max(LIMIT_HELPERS.length) }).nullable() }),
  'limits.share': z.strictObject({ chatId: id, share: z.boolean() }),
  'limits.go': z.strictObject({ chatId: id }),
  'limits.cancel': z.strictObject({ chatId: id }),
  'limits.back': z.strictObject({ chatId: id, stay: z.boolean() }),
  'next.view': z.strictObject({ chatId: id }),
  'next.add': z.strictObject({ chatId: id, text: z.string().trim().min(1).max(60_000), workspaceId: id.optional(), attachments: z.array(id).max(MAX_ATTACHMENTS).optional() }),
  'next.take': z.strictObject({ chatId: id, id, edit: z.boolean() }),
  'next.send': z.strictObject({ chatId: id }),
  'auto.news': z.strictObject({ after: z.string().max(40) }),
  'auto.guide': z.strictObject({ chatId: id, agent: id, text: z.string().trim().min(1).max(20_000) }),
  'auto.step': z.strictObject({ chatId: id, stepId: id, action: z.enum(['hold', 'go', 'take', 'back']) }),
  'auto.models': z.strictObject({ chatId: id, stepId: id.nullable() }),
  'auto.model': z.strictObject({ chatId: id, stepId: id.nullable(), runtime: z.enum(['codex', 'claude-code', 'opencode']), route: z.string().max(40).refine((r) => r === 'subscription' || isAccountRoute(r), 'Unknown account.'), model: z.string().min(1).max(200), effort: z.string().max(40).nullable() }),
  'auto.login': z.strictObject({ chatId: id, loginId: id, action: z.enum(['open', 'done', 'skip']), values: z.record(z.string().regex(/^[A-Z][A-Z0-9_]{1,60}$/), z.string().max(4000)).optional() }),
  'auto.choices': z.strictObject({ chatId: id, team: z.enum(['free', 'helped', 'paid']).optional(), share: z.boolean().optional(), freeLead: z.boolean().optional() }),
  'auto.picker': z.strictObject({ chatId: id, picker: z.enum(['jev', 'milo']) }),
  'auto.budget': z.strictObject({ chatId: id, budget: z.union([z.number().int().min(0).max(100), z.literal('free')]) }),
  'auto.stop': z.strictObject({ chatId: id }),
  'auto.account': z.strictObject({ chatId: id, runtime: z.enum(['codex', 'claude-code']), route: z.string().max(40).refine((r) => r === 'subscription' || isAccountRoute(r), 'Unknown account.').nullable() }),
  'home.agents': empty,
  'home.usage': empty,
  'usage.view': empty,
  'github.graph': z.strictObject({}),
  'github.account': z.strictObject({}),
  'github.signIn': z.strictObject({ token: z.string().max(400).optional() }),
  'github.signOut': z.strictObject({}),
  'github.repos': z.strictObject({ page: githubPage }),
  'github.repo': z.strictObject({ repo: githubRepo }),
  'github.list': z.strictObject({ repo: githubRepo, part: z.enum(['commits', 'branches', 'pulls', 'issues']), page: githubPage, branch: z.string().min(1).max(250).optional(), closed: z.boolean().optional() }),
  'github.item': z.discriminatedUnion('part', [
    z.strictObject({ repo: githubRepo, part: z.literal('commits'), id: z.string().regex(/^[0-9a-f]{7,64}$/) }),
    z.strictObject({ repo: githubRepo, part: z.enum(['pulls', 'issues']), id: z.string().regex(/^[1-9]\d{0,9}$/) }),
  ]),
  'github.project': z.strictObject(githubTarget),
  'github.save': z.strictObject({ ...githubTarget, message: z.string().trim().min(1).max(2000) }),
  'github.publish': z.strictObject({ ...githubTarget, name: z.string().trim().min(1).max(100), about: z.string().trim().max(350), visibility: z.enum(['private', 'public']), include: z.boolean(), anyway: z.boolean().optional() }),
  'github.push': z.strictObject({ ...githubTarget, anyway: z.boolean().optional() }),
  'hub.state': z.strictObject({ chatId: id.optional(), git: z.boolean().optional() }),
  'project.forChat': z.strictObject({ chatId: id }),
  'project.remember': z.strictObject({ chatId: id, text: z.string().trim().min(1).max(500) }),
  'project.choices': empty,
  'project.setForChat': z.strictObject({
    chatId: id,
    target: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('none') }),
      z.strictObject({ kind: z.literal('project'), projectId: id }),
      z.strictObject({ kind: z.literal('path'), path: z.string().min(1).max(1024) }),
    ]),
  }),
  'project.chooseFolder': z.strictObject({ chatId: id, projectId: id.optional() }),
  'project.newLocation': empty,
  'project.createForChat': z.strictObject({ chatId: id, name, locationToken: id.optional() }),
  'project.showInTools': z.strictObject({ chatId: id, quiet: z.boolean().optional() }),
  'project.image': z.strictObject({ chatId: id, path: z.string().min(1).max(1024) }),
  'hub.switchBranch': z.strictObject({ chatId: id.optional(), branch: z.string().min(1).max(200).regex(/^[A-Za-z0-9._/@+-]+$/), remote: z.boolean().optional() }),
  'hub.openWorktree': z.strictObject({ chatId: id.optional(), path: z.string().min(1).max(1024) }),
  'hub.diff': z.strictObject({ chatId: id, path: z.string().min(1).max(1024) }),
  'plugins.registry': z.strictObject({ query: z.string().max(100), cursor: z.string().max(300).nullable().optional() }),
  'plugins.packages': z.strictObject({}),
  'plugins.package': z.strictObject({ link: z.string().trim().min(3).max(500) }),
  'plugins.look': z.strictObject({ now: z.boolean() }),
  'plugins.renew': z.strictObject({ id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/), to: z.string().regex(/^\d[\w.+-]{0,60}$/) }),
  'plugins.find': z.strictObject({ words: z.string().trim().min(2).max(160), online: z.boolean() }),
  'plugins.check': z.strictObject({ id: catalogId }),
  'plugins.dependencies': empty,
  'plugins.installDependency': z.strictObject({ id: z.enum(['node', 'uv', 'ffmpeg']) }),
  'page.view': empty,
  'page.start': z.strictObject({ chatId: id, files: z.boolean() }),
  'page.update': z.strictObject({ page: shareBox, files: z.boolean().optional() }),
  'page.stop': z.strictObject({ page: shareBox, anyway: z.literal(true).optional() }),
  'page.file': z.strictObject({ chatId: id, files: z.boolean() }),
  'page.look': z.strictObject({ chatId: id, files: z.boolean() }),
  'share.view': empty,
  'share.set': z.strictObject({ name: z.string().max(80).optional(), address: z.string().trim().max(200).optional() }),
  'share.preview': z.strictObject({ chatId: id, group: z.enum(['folder', 'project']).optional() }),
  'share.start': z.strictObject({ chatId: id, files: z.boolean(), way: z.enum(['cloud', 'own', 'github']), login: gitLogin.optional(), group: z.enum(['folder', 'project']).optional(), out: z.array(id).max(1000).optional() }),
  'share.room': z.strictObject({ box: shareBox, chatId: id, on: z.boolean() }),
  'share.files': z.strictObject({ chatId: id, on: z.boolean() }),
  'share.picture': z.strictObject({ box: shareBox, place: z.string().max(220), file: z.string().max(80) }),
  'share.save': z.strictObject({ box: shareBox, place: z.string().max(220), file: z.string().max(80) }),
  'share.invite': z.strictObject({ box: shareBox, login: gitLogin.optional() }),
  'share.left': z.strictObject({ url: z.string().max(200) }),
  'share.uninvite': z.strictObject({ box: shareBox, token: shareKey }),
  'share.decide': z.strictObject({ box: shareBox, token: shareKey, yes: z.boolean() }),
  'share.remove': z.strictObject({ box: shareBox, key: shareKey }),
  'share.stop': z.strictObject({ box: shareBox, anyway: z.literal(true).optional() }),
  'share.join': z.strictObject({ link: z.string().max(4000) }),
  'share.read': z.strictObject({ box: shareBox }),
  'share.leave': z.strictObject({ box: shareBox }),
  'share.branch': z.strictObject({ box: shareBox, after: z.string().max(220).nullable(), back: z.boolean() }),
  'share.unbranch': z.strictObject({ chatId: id }),
  'phone.view': empty,
  'phone.deploy': empty,
  'phone.configure': z.strictObject({ on: z.boolean().optional(), manages: z.boolean().optional(), relay: z.string().trim().max(200).optional(), reconnect: z.literal(true).optional() }),
  'phone.invite': z.strictObject({ cancel: z.boolean().optional() }).optional(),
  'phone.confirm': z.strictObject({ id: z.string().regex(/^[0-9a-f]{64}$/), yes: z.boolean() }),
  'phone.windows': z.strictObject({ page: z.enum(['network', 'firewall']) }),
  'phone.remove': z.strictObject({ id: z.string().regex(/^[0-9a-f]{64}$/) }),
  'app.info': empty,
  'app.storage': z.undefined(),
  'app.backup.state': z.undefined(),
  'app.backup.make': z.strictObject({ password: z.string().max(200).refine((p) => !p || p.length >= 8, 'Use at least 8 characters.') }),
  'app.backup.choose': z.undefined(),
  'app.backup.restore': z.strictObject({ password: z.string().max(200) }),
  'app.backup.undo': z.undefined(),
  'app.openFolder': z.strictObject({ target: z.enum(['data', 'logs']) }),
  'app.diagnostics': empty,
  'app.zoom': z.strictObject({ action: z.enum(['in', 'out', 'reset']) }),
  'window.control': z.strictObject({ action: z.enum(['minimize', 'maximize', 'close']) }),
  'window.state': empty,
  'link.open': z.strictObject({ url: z.string().max(2048).url(), external: z.boolean().optional() }),
  'preview.new': empty,
  'preview.tabs': empty,
  'preview.clearData': empty,
  'preview.close': z.strictObject({ id: previewId }),
  'clipboard.write': z.strictObject({ text: z.string().max(100000) }),
} as const;
