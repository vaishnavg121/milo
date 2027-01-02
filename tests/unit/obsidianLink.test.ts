import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import Module, { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { ObsidianLink, pipeOf } from '../../src/main/brain/obsidian';

const SOURCE = path.resolve('resources/obsidian');
const until = async (what: () => unknown, ms = 12_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 20))) if (await what()) return;
  assert.fail(`waited in vain for ${what}`);
};

async function milo(t: TestContext) {
  const home = await mkdtemp(path.join(os.tmpdir(), 'milo-obsidian-'));
  const vault = path.join(home, 'Notes');
  await mkdir(path.join(vault, '.obsidian'), { recursive: true });
  await mkdir(path.join(vault, 'Topics'));
  await writeFile(path.join(vault, 'Topics', 'Bread.md'), 'x');
  await writeFile(path.join(home, 'Outside.md'), 'x');
  const settings = new Map<string, unknown>();
  const heard: string[] = [];
  let at: string | null = vault;
  const link = new ObsidianLink(
    { setting: <T>(k: string, f: T) => (settings.get(k) as T) ?? f, saveSetting: (k, v) => void settings.set(k, v) },
    {
      pipe: pipeOf(home), source: SOURCE, vault: () => at, changed: () => {},
      touched: () => void heard.push('changed'),
      show: async (rel) => void heard.push(`show ${rel}`),
      ask: async (rel) => (heard.push(`ask ${rel}`), 'No room'),
    },
  );
  link.listen();
  t.after(async () => (link.close(), await rm(home, { recursive: true, force: true, maxRetries: 5 })));
  return { home, vault, link, heard, settings, move: (to: string | null) => ((at = to), link.sync()) };
}

/** The real plugin, in an Obsidian that is only as much as it needs. */
function obsidian(t: TestContext, home: string, vault: string, answer: 'Connect' | 'Not now' = 'Connect', storage = new Map<string, unknown>()) {
  const notices: string[] = [], codes: string[] = [], events = new Map<string, () => void>(), commands = new Map<string, (only: boolean) => boolean>();
  const active = { path: 'Topics/Bread.md', extension: 'md' };
  const front: Record<string, unknown> = {};
  class FileSystemAdapter { getBasePath = () => vault; }
  class Modal {
    buttons = new Map<string, () => void>();
    contentEl = { createEl: (_: string, o: { text: string }) => void (/^\d\d \d\d$/.test(o.text) && codes.push(o.text)), empty() {}, modal: this };
    onOpen() {} onClose() {} setTitle() {}
    shut = false;
    open() { this.onOpen(); setTimeout(() => this.shut || this.buttons.get(answer)!(), 20); }
    close() { if (!this.shut) ((this.shut = true), this.onClose()); }
  }
  class Setting {
    constructor(private el: { modal: Modal }) {}
    addButton(make: (b: object) => void) {
      let name = '';
      const b = { setButtonText: (n: string) => ((name = n), b), setCta: () => b, onClick: (f: () => void) => (this.el.modal.buttons.set(name, f), b) };
      make(b);
      return this;
    }
  }
  const app = {
    vault: { adapter: new FileSystemAdapter(), getName: () => 'Notes', on: (e: string, f: () => void) => events.set(e, f) },
    workspace: { on() {}, onLayoutReady: (f: () => void) => f(), getActiveFile: () => active },
    fileManager: { processFrontMatter: async (_: unknown, f: (x: object) => void) => f(front) },
    loadLocalStorage: (k: string) => storage.get(k) ?? null, saveLocalStorage: (k: string, v: unknown) => storage.set(k, v),
  };
  class Plugin { app = app; addCommand = (c: { id: string; checkCallback: (only: boolean) => boolean }) => commands.set(c.id, c.checkCallback); registerEvent() {} }
  const fake = { FileSystemAdapter, Modal, Setting, Plugin, TFile: class {}, Notice: class { constructor(text: string) { notices.push(text); } } };
  const load = (Module as unknown as { _load: (...a: unknown[]) => unknown })._load;
  const homedir = os.homedir;
  const file = path.join(SOURCE, 'main.js');
  const require = createRequire(file);
  delete require.cache[file];
  (Module as unknown as { _load: unknown })._load = (name: string, ...rest: unknown[]) => (name === 'obsidian' ? fake : name === 'os' ? { ...os, homedir: () => home } : load(name, ...rest));
  let plugin: { onload: () => void; onunload: () => void; ready: boolean };
  try {
    plugin = new (require(file))();
  } finally {
    (Module as unknown as { _load: unknown })._load = load;
  }
  assert.equal(os.homedir, homedir);
  plugin.onload();
  t.after(() => plugin.onunload());
  return { plugin, notices, codes, storage, front, change: () => events.get('modify')!(), press: (id: string) => commands.get(id)!(false) };
}
/** Somebody else who found the pipe. */
const stranger = (home: string, lines: string[]) =>
  new Promise<string>((done) => {
    let got = '';
    const s = net.connect(pipeOf(home), () => lines.forEach((l) => s.write(`${l}\n`)));
    s.setEncoding('utf8').on('data', (d) => (got += d)).on('error', () => {}).on('close', () => done(got));
  });

test('the plugin goes only into its own folder, and nothing else there is touched', async (t) => {
  const { vault, link, home } = await milo(t);
  const at = path.join(vault, '.obsidian', 'plugins', 'milo');
  await writeFile(path.join(vault, '.obsidian', 'community-plugins.json'), '["other"]');
  assert.equal((await link.view()).added, null);
  const view = await link.add();
  assert.equal(view.added, view.newest);
  assert.deepEqual((await readdir(at)).sort(), ['main.js', 'manifest.json']);
  // Milo never switches it on by itself.
  assert.equal(await readFile(path.join(vault, '.obsidian', 'community-plugins.json'), 'utf8'), '["other"]');
  await writeFile(path.join(at, 'data.json'), '{}');
  await link.remove();
  assert.deepEqual(await readdir(at), ['data.json']);
  // Another plugin with this name stays as it is.
  await writeFile(path.join(at, 'manifest.json'), '{"id":"milo","author":"Somebody"}');
  await assert.rejects(link.add(), /another plugin/);
  await assert.rejects(link.remove(), /another plugin/);
  assert.equal(await readFile(path.join(at, 'manifest.json'), 'utf8'), '{"id":"milo","author":"Somebody"}');
  // A link could lead somewhere else.
  await rm(path.join(vault, '.obsidian', 'plugins'), { recursive: true });
  await mkdir(path.join(home, 'Elsewhere'));
  await symlink(path.join(home, 'Elsewhere'), path.join(vault, '.obsidian', 'plugins'), 'junction');
  await assert.rejects(link.add(), /link to another place/);
  assert.deepEqual(await readdir(path.join(home, 'Elsewhere')), []);
});

test('the real plugin is connected with one code, and then shows, asks, tells of changes and hides', async (t) => {
  const { home, vault, link, heard, settings } = await milo(t);
  await link.add();
  const o = obsidian(t, home, vault);
  await until(async () => (await link.view()).connected && o.plugin.ready);
  assert.equal(o.codes.length, 1);
  assert.deepEqual(o.notices, ['Milo is connected.']);
  // Milo keeps only a hash of the key.
  const key = o.storage.get('milo-token') as string;
  assert.match(key, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify([...settings]).includes(key));
  heard.length = 0;
  o.press('show');
  o.press('ask');
  o.change();
  o.change();
  await until(() => heard.includes('changed'));
  assert.deepEqual(heard, ['show Topics/Bread.md', 'ask Topics/Bread.md', 'changed']);
  assert.ok(o.notices.includes('No room'));
  o.press('hide');
  await until(() => o.front.private === true);
  o.plugin.onunload();
  await until(async () => !(await link.view()).connected);
  // The next start of Obsidian needs no code.
  const again = obsidian(t, home, vault, 'Connect', o.storage);
  await until(() => again.plugin.ready);
  assert.deepEqual(again.codes, []);
  // Taken back in Milo: the old key is worth nothing.
  await link.remove();
  assert.ok(!existsSync(path.join(vault, '.obsidian', 'plugins', 'milo')));
  assert.equal(await stranger(home, [JSON.stringify({ hello: 1, vault, token: key })]), '');
});

test('nobody gets in with a wrong, old, used or missing code, or from another vault', async (t) => {
  const { home, vault, link, heard, move } = await milo(t);
  const hello = JSON.stringify({ hello: 1, vault });
  assert.equal(await stranger(home, [hello]), '');
  link.pair();
  assert.equal(await stranger(home, [JSON.stringify({ hello: 1, vault: home })]), '');
  assert.equal(await stranger(home, [JSON.stringify({ changed: true })]), '');
  assert.equal(await stranger(home, ['GET / HTTP/1.1']), '');
  assert.equal(await stranger(home, ['x'.repeat(20_000)]), '');
  // A wrong code closes the door, so that nobody can go through all of them.
  const wrong = await stranger(home, [hello, JSON.stringify({ yes: 'none' })]);
  assert.match(wrong, /^\{"code":"\d{4}"\}\n$/);
  const { code } = JSON.parse(wrong) as { code: string };
  assert.equal(await stranger(home, [hello, JSON.stringify({ yes: code })]), '');
  link.pair();
  const no = obsidian(t, home, vault, 'Not now');
  await until(() => no.codes.length === 1);
  await until(async () => !(await link.view()).waiting);
  assert.equal((await link.view()).connected, false);
  no.plugin.onunload();
  assert.deepEqual(heard, []);
  // Another vault: the key of the old one is forgotten.
  link.pair();
  const yes = obsidian(t, home, vault);
  await until(() => yes.plugin.ready);
  move(null);
  await until(async () => !(await link.view()).connected);
  move(vault);
  assert.equal(await stranger(home, [JSON.stringify({ hello: 1, vault, token: yes.storage.get('milo-token') })]), '');
});

test('a connected plugin can only name notes of the vault', async (t) => {
  const { home, vault, link, heard } = await milo(t);
  link.pair();
  const o = obsidian(t, home, vault);
  await until(() => o.plugin.ready);
  heard.length = 0;
  const send = (o.plugin as unknown as { send: (m: object) => void }).send.bind(o.plugin);
  for (const show of ['../Outside.md', path.join(home, 'Outside.md'), '.obsidian/app.json', '.obsidian/x.md', 'Topics', 'Gone.md']) send({ show });
  await until(() => o.notices.filter((n) => n === 'Milo cannot find this note.').length === 6);
  assert.deepEqual(heard, []);
});
