import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { MiloBridge, Operation } from '../shared/contracts';
import { MAX_ATTACHMENT_BYTES, type DroppedFile } from '../shared/attachments';
import type { AccountSnapshot } from '../shared/accounts';
import type { Push } from '../shared/push';
const operations: Operation[] = [
  'recovery.prepare', 'recovery.accept', 'antigravity.install', 'antigravity.cliAccount',
  'connections.list', 'connections.add', 'connections.update', 'connections.remove', 'connections.bind', 'connections.current',
  'connections.saveKey',
  'tools.take',
  'antigravity.setup', 'antigravity.setupCancel', 'antigravity.terminal',
  'cliRuntime.status', 'cliRuntime.accounts', 'cliRuntime.signInLink', 'cliRuntime.refreshModels', 'cliRuntime.install',
  'handoff.prepare', 'handoff.approve', 'handoff.cancel',
  'jev.status', 'jev.configure', 'jev.saveKey', 'jev.removeKey', 'jev.picker', 'jev.test', 'jev.evaluate', 'jev.cancel', 'jev.journal',
  'telemetry.summary', 'telemetry.configure', 'telemetry.clear', 'telemetry.export',
  'intel.state', 'intel.refresh', 'intel.forget', 'intel.configure', 'intel.note', 'intel.exclude',
  'fonts.list',
  'plugins.list', 'plugins.quick', 'plugins.quickWeb', 'plugins.catalog', 'plugins.preview', 'plugins.install', 'plugins.update', 'plugins.remove', 'plugins.test', 'plugins.call', 'plugins.cancel', 'plugins.signIn', 'plugins.signOut', 'plugins.logs', 'plugins.calls', 'plugins.external', 'plugins.import', 'plugins.forChat', 'plugins.setForChat', 'plugins.capabilities', 'plugins.registry', 'plugins.check', 'plugins.find', 'plugins.look', 'plugins.renew', 'plugins.packages', 'plugins.package', 'plugins.dependencies', 'plugins.installDependency',
  'fonts.library', 'fonts.catalog', 'fonts.download', 'fonts.downloadPack', 'fonts.remove', 'fonts.import', 'fonts.inspect',
  'sidechat.list', 'sidechat.create', 'sidechat.configure', 'sidechat.inspect', 'sidechat.prepare', 'sidechat.promote',
  'auto.state', 'auto.open', 'auto.start', 'auto.say', 'auto.next', 'auto.skill', 'auto.plugin', 'auto.click', 'auto.preview', 'auto.looks', 'auto.pause', 'auto.resume', 'auto.stop', 'auto.budget', 'auto.choices', 'auto.picker', 'auto.news', 'auto.guide', 'auto.step', 'auto.models', 'auto.model', 'auto.login', 'auto.account',
  'hub.state',
  'project.forChat', 'project.remember', 'project.choices', 'project.setForChat', 'project.chooseFolder', 'project.showInTools', 'project.image',
  'home.agents', 'home.usage', 'usage.view', 'github.graph',
  'github.account', 'github.signIn', 'github.signOut', 'github.repos', 'github.repo', 'github.list', 'github.item', 'github.project', 'github.save', 'github.publish', 'github.push',
  'hub.switchBranch', 'hub.openWorktree', 'hub.diff',
  'cliRuntime.favorite', 'cliRuntime.catalog', 'cliRuntime.offer',
  'accounts.status',
  'cliRuntime.state', 'cliRuntime.configure', 'cliRuntime.send', 'cliRuntime.stop', 'cliRuntime.approve', 'cliRuntime.answer', 'cliRuntime.login', 'cliRuntime.logout', 'cliRuntime.saveKey', 'cliRuntime.removeKey', 'cliRuntime.executable', 'agents.version', 'cliRuntime.terminal',
  'antigravity.credentials', 'antigravity.inspect',
  'free.services', 'free.view', 'free.plan', 'free.service', 'free.look', 'free.connect', 'free.signIn', 'free.signInCancel', 'free.read', 'free.download', 'free.cancel', 'free.room', 'free.rest', 'free.card', 'free.serve', 'free.page', 'free.notices', 'free.later', 'free.keyEnds',
  'update.view', 'update.act', 'update.automatic',
  'media.view', 'media.connect', 'media.video', 'media.eleven', 'media.forget', 'media.page', 'media.download', 'media.answer', 'media.remove', 'media.listen', 'media.act',
  'voice.view', 'voice.online', 'voice.groq', 'voice.download', 'voice.remove', 'voice.warm', 'voice.start', 'voice.audio', 'voice.stop',
  'skills.chat', 'skills.search', 'skills.fetch', 'skills.use', 'skills.unuse', 'skills.view', 'skills.find', 'skills.open', 'skills.keep', 'skills.look', 'skills.news', 'skills.update', 'skills.quick', 'skills.addFolder', 'skills.removeFolder', 'skills.set', 'skills.remove', 'skills.text',
  'videos.view', 'videos.create', 'videos.go', 'videos.say', 'videos.set', 'videos.skill', 'videos.scene', 'videos.pictures', 'videos.back', 'videos.learn', 'videos.learnPicture', 'videos.forget', 'videos.stop', 'videos.open', 'videos.remove', 'videos.file', 'videos.addPicture',
  'guide.ask',
  'guide.begin', 'ask.seen', 'ask.answer',
  'cuts.view', 'cuts.create', 'cuts.bring', 'cuts.go', 'cuts.say', 'cuts.set', 'cuts.back', 'cuts.file', 'cuts.stop', 'cuts.open', 'cuts.remove',
  'routines.view', 'routines.create', 'routines.say', 'routines.answer', 'routines.set', 'routines.source', 'routines.deliver', 'routines.approve', 'routines.switch', 'routines.run', 'routines.again', 'routines.stop', 'routines.decide', 'routines.open', 'routines.read', 'routines.skill', 'routines.remove', 'routines.windows',
  'posts.save', 'posts.send', 'posts.set', 'posts.picture', 'posts.page', 'posts.connect', 'posts.cancel', 'posts.disconnect', 'posts.money', 'posts.console',
  'brain.view', 'brain.vaults', 'brain.folders', 'brain.show', 'brain.plugin', 'brain.facts', 'brain.find', 'brain.open', 'vault.view', 'vault.choose', 'vault.forget', 'vault.read', 'vault.write', 'vault.account', 'vault.diary', 'vault.diaryNow', 'vault.suggestion', 'vault.chat', 'vault.open',
  'memory.state', 'memory.page', 'memory.configure', 'memory.user', 'memory.main', 'memory.project', 'memory.answer', 'memory.saved',
  'notebook.page', 'notebook.notes', 'notebook.change', 'notebook.keep',
  'recipe.make', 'recipe.list', 'recipe.change',
  'record.points', 'record.change', 'record.unfinished', 'record.close',
  'next.view', 'next.add', 'next.take', 'next.send',
  'limits.view', 'limits.set', 'limits.share', 'limits.go', 'limits.cancel', 'limits.back',
  'team.view', 'team.agents', 'team.start', 'team.tell', 'team.stop', 'team.add', 'team.diff', 'team.dismiss',
  'runtime.get', 'runtime.select', 'antigravity.detect', 'antigravity.state',
  'antigravity.executable',
  'antigravity.connect', 'antigravity.authenticate', 'antigravity.configure',
  'antigravity.prompt', 'antigravity.cancel', 'antigravity.permission', 'antigravity.disconnect',
  'ui.route',
  'workspace.gitDiff',
  'preview.action',
  'preview.new', 'preview.close', 'preview.tabs', 'preview.clearData',
  'preview.bounds', 'preview.picture',
  'attachment.paste',
  'attachment.excerpt',
  'attachment.pick',
  'attachment.list',
  'attachment.remove',
  'attachment.allow',
  'attachment.preview',
  'attachment.extract',
  'chat.mode',
  'chat.draft',
  'chat.export',
  'project.pin',
  'agent.interfaceMode',
  'agent.audit',
  'agent.verifyBatch',
  'agent.models',
  'agent.favorite',
  'agent.refresh',
  'agent.configure',
  'agent.auth', 'agent.connectKey', 'agent.oauth',
  'agent.test',
  'agent.test.cancel',
  'agent.detect',
  'agent.connect',
  'agent.place',
  'agent.disconnect',
  'agent.state',
  'agent.create',
  'agent.resume',
  'agent.prompt',
  'agent.stop',
  'agent.permission',
  'workspace.state',
  'workspace.open',
  'workspace.tabs',
  'workspace.list',
  'workspace.read', 'workspace.image',
  'workspace.inspect',
  'workspace.write',
  'workspace.saveAs',
  'workspace.create',
  'workspace.rename',
  'workspace.delete',
  'workspace.discard',
  'workspace.dirty',
  'workspace.git',
  'terminal.start',
  'terminal.read',
  'terminal.input',
  'terminal.resize',
  'terminal.close',
  'snapshot',
  'project.create',
  'project.createForChat',
  'project.newLocation',
  'project.update',
  'project.remove',
  'directory.choose',
  'chat.create',
  'incognito.open',
  'incognito.close',
  'chat.update',
  'folder.save',
  'folder.pin',
  'folder.move',
  'folder.remove',
  'chat.remove',
  'chat.get',
  'message.save',
  'search',
  'preferences.update',
  'page.view', 'page.start', 'page.update', 'page.stop', 'page.file', 'page.look',
  'share.view', 'share.set', 'share.preview', 'share.start', 'share.room', 'share.invite', 'share.uninvite', 'share.decide', 'share.remove', 'share.stop', 'share.join', 'share.read', 'share.left', 'share.leave', 'share.branch', 'share.unbranch', 'share.files', 'share.picture', 'share.save',
  'phone.view', 'phone.configure', 'phone.deploy', 'phone.invite', 'phone.confirm', 'phone.remove', 'phone.windows',
  'app.info',
  'app.storage',
  'app.backup.state', 'app.backup.make', 'app.backup.choose', 'app.backup.restore', 'app.backup.undo',
  'app.openFolder',
  'app.diagnostics',
  'app.zoom',
  'window.control',
  'window.state',
  'link.open',
  'clipboard.write',
];
const bridge: MiloBridge = {
  async dropAttachments(chatId, files) {
    const given: DroppedFile[] = [];
    let read = 0;
    for (const file of files) {
      const name = file.name || 'Dropped file';
      try {
        const path = webUtils.getPathForFile(file);
        // Pictures from a web page and files from a mail or chat app are not on the disk: they come with their content.
        given.push(path ? { path } : file.size > MAX_ATTACHMENT_BYTES ? { name, why: 'This file is larger than 100 MiB.' } : (read += file.size) > 4 * MAX_ATTACHMENT_BYTES ? { name, why: 'Together these files are larger than 400 MiB.' } : { name, data: new Uint8Array(await file.arrayBuffer()) });
      } catch {
        given.push({ name, why: 'The app it came from did not hand it over. Save it to a folder first, then attach it from there.' });
      }
    }
    return ipcRenderer.invoke('milo:drop', chatId, given);
  },
  invoke(operation, input) {
    if (!operations.includes(operation))
      return Promise.resolve({ ok: false, error: 'Unknown operation.' });
    return ipcRenderer.invoke('milo:invoke', operation, input);
  },
  onShortcut(listener) {
    const handler = (
      _event: Electron.IpcRendererEvent,
      action: 'search' | 'new-chat' | 'home' | 'settings' | 'preferences' | 'side-chat' | 'workspace-hub',
    ) => listener(action);
    ipcRenderer.on('milo:shortcut', handler);
    return () => ipcRenderer.removeListener('milo:shortcut', handler);
  },
  onAccounts(listener) {
    const handler = (_event: Electron.IpcRendererEvent, snapshot: AccountSnapshot) => listener(snapshot);
    ipcRenderer.on('milo:accounts', handler);
    return () => ipcRenderer.removeListener('milo:accounts', handler);
  },
  onChanged(listener) {
    const handler = () => listener();
    ipcRenderer.on('milo:changed', handler);
    return () => ipcRenderer.removeListener('milo:changed', handler);
  },
  onPush(listener) {
    const handler = (_event: Electron.IpcRendererEvent, push: Push) => listener(push);
    ipcRenderer.on('milo:push', handler);
    return () => ipcRenderer.removeListener('milo:push', handler);
  },
};
contextBridge.exposeInMainWorld('milo', Object.freeze(bridge));
