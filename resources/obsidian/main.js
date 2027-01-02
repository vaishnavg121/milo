'use strict';
// Milo's plugin for Obsidian. It is small on purpose: it reads no note and sends no text. It tells Milo that something
// changed, and which note the user means when they press one of its buttons. It talks to Milo on this computer through a
// named pipe, which no website can reach, and never to the internet.
const { FileSystemAdapter, Modal, Notice, Plugin, Setting, TFile } = require('obsidian');
const { createHash } = require('crypto');
const net = require('net');
const os = require('os');
const path = require('path');

/** The same name as in Milo (src/main/brain/obsidian.ts). */
const pipeOf = (home) => {
  const name = `milo-obsidian-${createHash('sha256').update(home.toLowerCase()).digest('hex').slice(0, 16)}`;
  return process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : path.join(os.tmpdir(), `${name}.sock`);
};
const AGAIN = 8000;
const TOKEN = 'milo-token';

class Pair extends Modal {
  constructor(app, vault, code, done) {
    super(app);
    Object.assign(this, { vault, code, done, said: false });
  }
  onOpen() {
    this.setTitle('Connect this vault to Milo?');
    this.contentEl.createEl('p', { text: `Milo on this computer wants to show “${this.vault}”. This code must be the same in both apps:` });
    this.contentEl.createEl('p', { text: `${this.code.slice(0, 2)} ${this.code.slice(2)}`, cls: 'milo-code', attr: { style: 'font-size: 2em; font-weight: 600; letter-spacing: 0.08em; margin: 0.4em 0; font-variant-numeric: tabular-nums' } });
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText('Not now').onClick(() => this.close()))
      .addButton((b) => b.setButtonText('Connect').setCta().onClick(() => ((this.said = true), this.close())));
  }
  onClose() {
    this.contentEl.empty();
    this.done(this.said);
  }
}

module.exports = class Milo extends Plugin {
  onload() {
    const adapter = this.app.vault.adapter;
    if (!(adapter instanceof FileSystemAdapter)) return;
    this.base = adapter.getBasePath();
    this.ready = false;
    for (const [id, name, say] of [['show', 'Show in second brain', 'show'], ['ask', 'Ask Milo about this note', 'ask']])
      this.addCommand({ id, name, checkCallback: (only) => this.withNote((file) => only || this.send({ [say]: file.path })) });
    this.addCommand({ id: 'hide', name: 'Hide from agents', checkCallback: (only) => this.withNote((file) => only || this.hide(file)) });
    this.registerEvent(this.app.workspace.on('file-menu', (menu, file) => {
      if (!(file instanceof TFile) || file.extension !== 'md') return;
      menu.addItem((i) => i.setTitle('Show in second brain').setIcon('orbit').onClick(() => this.send({ show: file.path })));
      menu.addItem((i) => i.setTitle('Ask Milo about this note').setIcon('message-circle').onClick(() => this.send({ ask: file.path })));
      menu.addItem((i) => i.setTitle('Hide from agents').setIcon('eye-off').onClick(() => this.hide(file)));
    }));
    // While Obsidian starts it names every file as new. Only what comes after that is a change.
    this.app.workspace.onLayoutReady(() => {
      for (const event of ['create', 'modify', 'delete', 'rename']) this.registerEvent(this.app.vault.on(event, () => this.changed()));
      this.connect();
    });
  }
  onunload() {
    this.over = true;
    clearTimeout(this.again);
    clearTimeout(this.soon);
    this.modal?.close();
    this.socket?.destroy();
  }

  withNote(work) {
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== 'md') return false;
    work(file);
    return true;
  }
  /** Only the user's press does this. Milo itself never changes a note through the plugin. */
  async hide(file) {
    try {
      await this.app.fileManager.processFrontMatter(file, (top) => void (top.private = true));
      new Notice('Agents get nothing from this note any more. You still see it in Milo.');
    } catch {
      new Notice('The properties of this note could not be changed.');
    }
  }

  /** Many changes at once, as after a sync, are one message. */
  changed() {
    if (this.soon) return;
    this.soon = setTimeout(() => {
      this.soon = null;
      if (this.ready) this.write({ changed: true });
    }, 1500);
  }
  send(what) {
    if (this.ready) return this.write(what);
    new Notice('Milo is not connected. Start Milo, and connect this vault there under Second brain, Options, Choose folders.');
  }
  write(what) {
    this.socket?.write(`${JSON.stringify(what)}\n`);
  }

  connect() {
    if (this.over) return;
    const socket = (this.socket = net.connect(pipeOf(os.homedir())));
    let text = '';
    socket.setEncoding('utf8');
    socket.on('connect', () => this.write({ hello: 1, vault: this.base, token: this.app.loadLocalStorage(TOKEN) || undefined }));
    socket.on('data', (more) => {
      text += more;
      if (text.length > 16_000) return socket.destroy();
      const lines = text.split('\n');
      text = lines.pop();
      for (const line of lines) {
        try {
          this.heard(JSON.parse(line));
        } catch {
          return socket.destroy();
        }
      }
    });
    socket.on('error', () => {});
    socket.on('close', () => {
      this.ready = false;
      this.modal?.close();
      if (!this.over) this.again = setTimeout(() => this.connect(), AGAIN);
    });
  }
  heard(m) {
    if (m.ok) this.ready = true;
    // The key stays on this computer: Obsidian's local storage is not synced, a file of the plugin could be.
    if (typeof m.token === 'string') {
      this.app.saveLocalStorage(TOKEN, m.token);
      new Notice('Milo is connected.');
    }
    if (typeof m.say === 'string') new Notice(m.say.slice(0, 300));
    if (typeof m.code === 'string' && /^\d{4}$/.test(m.code) && !this.modal) {
      this.modal = new Pair(this.app, this.app.vault.getName(), m.code, (yes) => {
        this.modal = null;
        this.write(yes ? { yes: m.code } : { no: true });
      });
      this.modal.open();
    }
  }
};
