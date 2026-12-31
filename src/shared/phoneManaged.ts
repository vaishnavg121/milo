/**
 * What a phone may change at the computer besides its conversations: the settings, sign-ins, keys, connections, plugins,
 * skills, memory and videos of the user, by the computer's own operations. Not here, and so refused: the terminal, the
 * editor, the browser, Git's files, folders of Windows, the window itself, and adding or removing phones.
 */
const all = {
  accounts: ['status'],
  agent: ['audit', 'auth', 'configure', 'connect', 'connectKey', 'disconnect', 'favorite', 'oauth', 'refresh', 'state', 'test', 'test.cancel', 'verifyBatch'],
  agents: ['version'],
  auto: ['login', 'plugin', 'skill', 'start'],
  antigravity: ['detect', 'state'],
  app: ['diagnostics', 'storage', 'zoom'],
  cliRuntime: ['accounts', 'catalog', 'favorite', 'install', 'login', 'logout', 'offer', 'refreshModels', 'removeKey', 'saveKey', 'signInLink', 'state', 'status', 'terminal'],
  connections: ['add', 'current', 'list', 'remove', 'saveKey', 'update'],
  fonts: ['catalog', 'download', 'downloadPack', 'inspect', 'library', 'list', 'remove'],
  free: ['cancel', 'card', 'connect', 'download', 'keyEnds', 'later', 'look', 'notices', 'page', 'plan', 'read', 'rest', 'room', 'serve', 'service', 'services', 'signIn', 'signInCancel', 'view'],
  github: ['account', 'graph', 'signIn', 'signOut'],
  intel: ['configure', 'exclude', 'forget', 'refresh', 'state'],
  jev: ['cancel', 'configure', 'evaluate', 'journal', 'picker', 'removeKey', 'saveKey', 'status', 'test'],
  media: ['act', 'answer', 'connect', 'download', 'forget', 'listen', 'page', 'remove', 'video', 'view'],
  memory: ['configure', 'main', 'page', 'project', 'saved', 'state', 'user'],
  notebook: ['change', 'keep', 'notes', 'page'],
  plugins: ['call', 'calls', 'cancel', 'capabilities', 'catalog', 'check', 'dependencies', 'external', 'find', 'forChat', 'import', 'install', 'installDependency', 'list', 'logs', 'look', 'package', 'packages', 'preview', 'quick', 'quickWeb', 'registry', 'remove', 'renew', 'setForChat', 'signIn', 'signOut', 'test', 'update'],
  posts: ['cancel', 'connect', 'console', 'disconnect', 'money', 'set'],
  preferences: ['update'],
  preview: ['clearData'],
  project: ['create', 'pin', 'remove', 'update'],
  recipe: ['change', 'list', 'make'],
  runtime: ['get'],
  search: [''],
  skills: ['chat', 'fetch', 'find', 'keep', 'look', 'news', 'quick', 'remove', 'removeFolder', 'search', 'set', 'text', 'unuse', 'update', 'use', 'view'],
  telemetry: ['clear', 'configure', 'summary'],
  update: ['act', 'automatic', 'view'],
  vault: ['account', 'chat', 'diary', 'diaryNow', 'forget', 'read', 'suggestion', 'view', 'write'],
  videos: ['addPicture', 'back', 'create', 'file', 'forget', 'go', 'learn', 'learnPicture', 'pictures', 'remove', 'say', 'scene', 'set', 'skill', 'stop', 'view'],
  voice: ['download', 'groq', 'online', 'remove', 'view'],
  workspace: ['state'],
} as const;
export const MANAGED = new Set<string>(Object.entries(all).flatMap(([group, names]) => names.map((n) => (n ? `${group}.${n}` : group))));
