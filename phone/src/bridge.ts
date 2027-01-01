import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MAX_ATTACHMENT_BYTES } from '../../src/shared/attachments';
import type { MiloBridge, Preferences, Result, Snapshot } from '../../src/shared/contracts';
import { ATTACH_PART, base64url, fromBase64url, readInvite, type PairingInvite, type PhoneChat, type PhoneOperations } from '../../src/shared/phone';
import { POST_PLACES, xPage } from '../../src/shared/posts';
import type { RoutinesView } from '../../src/shared/routines';
import { newKeys, type Keys } from '../../src/shared/phoneChannel';
import { addressBook } from '../../src/shared/phoneFind';
import { PhoneLink, type KnownHost, type LinkState } from '../../src/shared/phoneClient';
import { MANAGED } from '../../src/shared/phoneManaged';
import { accountsMoved, manage, onAccounts } from './manage';
import { older } from './older';
import { confirmOwner, phoneName, vault } from './native';
import { askForNetwork, findComputer } from './network';
import { readPlace } from './homeScreen';
import { forgetSeen, keep, lastSeen } from './seen';

/**
 * Milo's screens ask `window.milo`, as they do on the computer. Here that is the encrypted connection to the computer,
 * which answers a short list of operations (src/main/phone/desk.ts) and refuses everything else.
 */
export type Place = { host: KnownHost | null; /** The computer took this phone off its list. */ removed: boolean; /** Not on the computer's list yet. */ adding: boolean; link: LinkState | { at: 'none' } | { at: 'starting' } };
const KEY = 'milo.key';
const HOST = 'milo.computer';
const LOOK = 'milo.look';
/** After something was changed, the computer is asked directly: the watched state may still be the one from before. */
const FRESH_MS = 2500;

let keys: Keys | null = null;
let link: PhoneLink | null = null;
let calls = 0;
let place: Place = { host: null, removed: false, adding: false, link: { at: 'starting' } };
const listeners = new Set<() => void>();
const changed = new Set<() => void>();
function set(next: Partial<Place>) {
  place = { ...place, ...next };
  for (const l of listeners) l();
}
export const usePlace = () => useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => place);

const SEEK_MS = 5000;
/** While the computer does not answer, it may have another address by now. */
async function seek(turn: number) {
  while (turn === calls && link) {
    const at = link.state.at;
    if ((at === 'connecting' || at === 'away') && document.visibilityState === 'visible') {
      const { key, near } = link.known;
      const address = await findComputer(key, near).catch(() => null);
      if (address && turn === calls) link?.found(address);
    }
    await new Promise((r) => setTimeout(r, SEEK_MS));
  }
}
async function call(host: KnownHost, code?: string) {
  link?.close();
  forget();
  if (!keys) {
    const kept = await vault.get(KEY);
    keys = kept ? newKeys(fromBase64url(kept)) : newKeys();
    if (!kept) await vault.set(KEY, base64url(keys.secret));
  }
  set({ host, removed: false, adding: Boolean(code), link: { at: 'connecting' } });
  const turn = ++calls;
  link = new PhoneLink(keys, host, {
    name: phoneName(),
    code,
    changed: (state) => {
      // An earlier connection has nothing to say any more.
      if (turn !== calls) return;
      // Removed there: nothing of the computer stays here.
      if (state.at === 'refused' && state.why === 'unknown' && !place.adding) return void leave(true);
      set({ link: state });
      if (state.at === 'ready') for (const l of changed) l();
    },
    learned: (known) => {
      set({ host: known, adding: false });
      void vault.set(HOST, JSON.stringify(known));
    },
  });
  if (host.near.length) void askForNetwork().catch(() => {}).then(() => seek(turn));
}
let started: Promise<void> = Promise.resolve();
export function start() {
  return (started = (async () => {
    const kept = await vault.get(HOST).catch(() => null);
    if (!kept) return set({ link: { at: 'none' } });
    seen = await lastSeen<Snapshot>('snapshot');
    await call(JSON.parse(kept) as KnownHost);
    for (const l of changed) l();
  })());
}
/** null when the text is not a code from Milo. */
export function pair(text: string): PairingInvite | null {
  const invite = readInvite(text);
  if (invite && invite.key !== place.host?.key) forgetAll();
  if (invite) void call({ name: invite.host, key: invite.key, room: invite.room, relay: invite.relay, near: invite.near }, invite.code);
  return invite;
}
/** The user scanned a code although this phone has a computer. The same one only tells where it is now; nobody has to say yes again. */
export function scanAgain(text: string): boolean {
  const invite = readInvite(text);
  if (!invite) return false;
  const { host } = place;
  if (host?.key !== invite.key) return Boolean(pair(text));
  const known = { ...host, name: invite.host, relay: invite.relay, near: addressBook(invite.near, host.near) };
  void vault.set(HOST, JSON.stringify(known));
  void call(known);
  return true;
}
let linked = '';
/** A link can come from any web page: it never replaces the computer this phone already belongs to. */
export async function fromLink(url: string) {
  const to = readPlace(url);
  if (to) return void window.dispatchEvent(new CustomEvent('milo:open-place', { detail: to }));
  await started;
  // Android tells of the link that started Milo twice, and its code works once.
  if (place.adding && url === linked && place.link.at !== 'refused') return;
  linked = url;
  if (!place.host || place.adding) pair(url);
}
/** The user's conversations as they were when the computer was last here. */
let seen: Snapshot | null = null;
function forgetAll() {
  window.dispatchEvent(new Event('milo:forget'));
  seen = null;
  forgetSeen();
}
export async function leave(removed = false) {
  calls++;
  link?.close();
  link = null;
  forget();
  forgetAll();
  keys = null;
  await Promise.all([vault.remove(HOST), vault.remove(KEY)]);
  set({ host: null, removed, adding: false, link: { at: 'none' } });
  for (const l of changed) l();
}
/** For the widgets on the home screen, which connect for themselves while Milo is closed. */
export const pairing = () => (keys && link && place.link.at === 'ready' ? { keys, host: link.known, ask: (op: string) => link!.ask(op, undefined) } : null);
export const retry = () => link?.retry();
export function reconnect(testRelay = false) {
  if (!link || place.adding) return;
  link.reconnect(testRelay);
  if (testRelay) return;
  const turn = calls;
  const { key, near } = link.known;
  void findComputer(key, near).then((address) => {
    if (address && turn === calls) link?.found(address);
  }).catch(() => {});
}

export async function ask<K extends keyof PhoneOperations>(op: K, input: PhoneOperations[K]['input']): Promise<PhoneOperations[K]['output']> {
  if (!link) throw new Error('Connect to your computer first.');
  touched = Date.now();
  return link.ask(op, input).catch((e) => Promise.reject(older(e, op === 'phone.listen' || op === 'phone.hear')));
}
/** Kept from another day: what the agent did then is over, and nothing can be answered now. */
const resting = <T,>(value: T): T => {
  const chat = value as PhoneChat;
  return { ...chat, agent: { ...chat.agent, live: false, stopping: false, text: '', activity: [], approvals: [], questions: [] } } as T;
};
/** The state of something on the computer, kept up to date. The last one stays while the connection is away. */
export function useWatch<K extends keyof PhoneOperations>(op: K, input: PhoneOperations[K]['input']): { value: PhoneOperations[K]['output'] | null; error: string } {
  const key = JSON.stringify([op, input]);
  const [state, setState] = useState<{ key: string; value: PhoneOperations[K]['output'] | null; error: string }>({ key, value: null, error: '' });
  const { host } = usePlace();
  const latest = useRef(input);
  latest.current = input;
  useEffect(() => {
    if (!link) return;
    // The conversation as it was last, until the computer answers.
    const chat = op === 'phone.chat' ? `chat/${(latest.current as { chatId: string }).chatId}` : null;
    let on = true;
    if (chat) void lastSeen<PhoneOperations[K]['output']>(chat).then((value) => on && value && setState((now) => (now.key === key && now.value ? now : { key, value: resting(value), error: '' })));
    const end = link.watch(
      op, latest.current,
      (value) => {
        if (chat) keep(chat, value);
        setState({ key, value, error: '' });
      },
      (e) => setState((now) => ({ key, value: now.key === key ? now.value : null, error: e.message })),
    );
    return () => {
      on = false;
      end();
    };
  }, [key, host?.key]);
  return host && state.key === key ? state : { value: null, error: '' };
}

/** States Milo's screens read again and again. One subscription each replaces that, and only changes travel. */
type Kept = { value: unknown; wanted: number; end: () => void; first: Promise<unknown> };
const kept = new Map<string, Kept>();
/** Asked as before: the computer answers these for a phone in its own way. */
const DIRECT = new Set(['auto.plugin', 'auto.skill', 'auto.start', 'skills.set', 'free.later', 'free.notices', 'posts.set', 'recipe.make', 'skills.text', 'skills.view', 'voice.view']);
/** More than a phone may do by itself: only with the computer's settings open to it. */
const wide = (op: string, input: any) =>
  op === 'auto.start' ? Boolean(input.options?.installs || input.options?.github) : op === 'auto.plugin' ? Boolean(input.add || input.connect) : op === 'auto.skill' ? input.scripts !== undefined : op === 'skills.set' && (input.scripts !== undefined || input.on === true);
const WATCHED = new Set(['snapshot', 'auto.state']);
let touched = 0;
let settle: ReturnType<typeof setTimeout> | undefined;
function forget() {
  for (const k of kept.values()) k.end();
  kept.clear();
}
function watched(op: string, input: unknown): Promise<unknown> {
  const key = JSON.stringify([op, input]);
  const now = kept.get(key);
  if (now) {
    now.wanted = Date.now();
    return now.value === undefined ? now.first : Promise.resolve(now.value);
  }
  let come: (value: unknown) => void, fail: (e: Error) => void;
  const first = new Promise<unknown>((a, b) => ([come, fail] = [a, b]));
  first.catch(() => {});
  const mine: Kept = { value: undefined, wanted: Date.now(), first, end: () => {} };
  kept.set(key, mine);
  mine.end = link!.watch(
    op, input,
    (value) => {
      mine.value = value;
      come(value);
      if (op === 'auto.state') keep(`auto/${(input as { chatId: string }).chatId}`, value);
      if (op === 'snapshot') {
        const now = new Set((value as Snapshot).chats.map((c) => c.id));
        // Deleted conversations do not stay here either.
        forgetSeen((seen?.chats || []).filter((c) => !now.has(c.id)).flatMap((c) => [`chat/${c.id}`, `auto/${c.id}`]));
        seen = value as Snapshot;
        keep('snapshot', value);
        remember((value as Snapshot).preferences);
        for (const l of changed) l();
      }
    },
    (e) => (kept.delete(key), fail(e)),
  );
  return first;
}
setInterval(() => {
  for (const [key, k] of kept)
    if (!key.startsWith('["snapshot"') && Date.now() - k.wanted > 8000) {
      k.end();
      kept.delete(key);
    }
}, 4000);

/** The colours and fonts of the computer, so that Milo looks the same here before it answers. */
function remember(preferences: Preferences) {
  localStorage.setItem(LOOK, JSON.stringify(preferences));
}
function lastLook(): Snapshot {
  let preferences: Preferences = { theme: 'obsidian', motion: 'system', sidebarCollapsed: false, sendWithEnter: false };
  try {
    preferences = { ...preferences, ...JSON.parse(localStorage.getItem(LOOK) || '{}') };
  } catch {
    /* Milo's own look. */
  }
  return { chats: seen?.chats || [], folders: seen?.folders, projects: seen?.projects || [], activity: [], preferences };
}

/** A picture from the camera or the gallery, small enough to send, as the PNG that the computer takes. */
function picture(): Promise<string | null> {
  return new Promise((done, failed) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('cancel', () => done(null));
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return done(null);
      void createImageBitmap(file)
        .then((image) => {
          const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(image.width * scale);
          canvas.height = Math.round(image.height * scale);
          canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
          done(canvas.toDataURL('image/png').split(',')[1]);
        })
        .catch(() => failed(new Error('This picture could not be read.')));
    });
    input.click();
  });
}

/** Files of any type, sent in parts. A part that is lost makes the computer say so. */
function anyFiles(): Promise<File[]> {
  return new Promise((done) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.addEventListener('cancel', () => done([]));
    input.addEventListener('change', () => done([...(input.files || [])]));
    input.click();
  });
}
const base64Of = (part: Blob) =>
  new Promise<string>((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).split(',')[1] || '');
    reader.onerror = () => failed(new Error('This file could not be read.'));
    reader.readAsDataURL(part);
  });
/** Asks again when the connection was lost on the way: a phone changes its network often. */
async function surely<K extends keyof PhoneOperations>(op: K, input: PhoneOperations[K]['input']) {
  for (let tries = 0; ; tries++)
    try {
      return await ask(op, input);
    } catch (e) {
      if (tries >= 4 || !/connection was lost|cannot be reached/.test((e as Error).message)) throw e;
      for (let i = 0; i < 40 && link?.state.at !== 'ready'; i++) await new Promise((r) => setTimeout(r, 500));
    }
}
async function sendFiles(chatId: string, files: File[]) {
  const refused: string[] = [];
  for (const file of files)
    try {
      if (file.size > MAX_ATTACHMENT_BYTES) throw new Error('This file is larger than 100 MiB.');
      const id = crypto.randomUUID();
      for (let at = 0; at === 0 || at < file.size; at += ATTACH_PART)
        await surely('phone.attach', { chatId, file: id, name: file.name || 'File', size: file.size, at, base64: await base64Of(file.slice(at, at + ATTACH_PART)) });
    } catch (e) {
      const why = (e as Error).message;
      refused.push(why.startsWith(file.name) ? why : `${file.name}: ${why}`);
    }
  if (refused.length) throw new Error(refused.join('\n'));
}

/** What is in the message box stays there, whatever happens to the connection. */
function unheard(e: Error): never {
  throw /connection was lost|cannot be reached/.test(e.message) ? new Error('Your computer cannot be reached, and it writes down what you say. Your words so far are kept.') : e;
}

async function answer(op: string, input: any): Promise<unknown> {
  switch (op) {
    case 'window.state': return { maximized: true, minimized: false, visible: document.visibilityState === 'visible' };
    case 'fonts.library': return { local: [] };
    case 'clipboard.write': return navigator.clipboard.writeText(input.text).then(() => true);
    case 'link.open': {
      if (!/^https?:/i.test(input.url)) {
        // An agent named a file. It opens here, when it lies in a project that Milo knows.
        const open = history.state?.page === 'chat' ? (history.state.id as string) : null;
        const file = await ask('phone.find', { chatId: open, name: input.url });
        window.dispatchEvent(new CustomEvent('milo:phone-file', { detail: file }));
        return true;
      }
      window.open(input.url, '_blank', 'noopener');
      return true;
    }
    // Speech: this phone's microphone, and the computer's ears.
    // A post is public, so the owner of the phone says yes to it, not whoever holds it.
    case 'posts.send': {
      await confirmOwner('Publish this post');
      break;
    }
    case 'posts.page': {
      const post = ((await link?.ask('routines.view', undefined)) as RoutinesView | undefined)?.posts.find((p) => p.id === input.id);
      if (!post) throw new Error('This post is not there any more.');
      if (post.place !== 'x') await navigator.clipboard.writeText(post.text).catch(() => {});
      window.open(post.place === 'x' ? xPage(post.text) : POST_PLACES[post.place].home, '_blank', 'noopener');
      return true;
    }
    case 'routines.remove': {
      await confirmOwner('Remove this routine');
      break;
    }
    case 'voice.start': return ask('phone.listen', undefined).catch(unheard);
    case 'voice.audio': return ask('phone.hear', { id: input.id, base64: await base64Of(new Blob([input.pcm])), cut: input.cut }).catch(unheard);
    case 'voice.stop': return link ? link.ask(op, input).catch(unheard) : { text: '', cut: 0 };
    case 'attachment.pick': {
      if (input.kind === 'files') {
        await sendFiles(input.chatId, await anyFiles());
        return [];
      }
      const base64 = await picture();
      if (base64) await answer('attachment.paste', { chatId: input.chatId, mime: 'image/png', base64 });
      return [];
    }
  }
  if (!link) {
    if (op === 'snapshot') return lastLook();
    if (op === 'app.info') return { version: '' };
    throw new Error('Connect to your computer first.');
  }
  if (op === 'app.info' && link.state.at !== 'ready') return { version: '' };
  if (op === 'attachment.list' && link.state.at !== 'ready') return [];
  if (MANAGED.has(op) && (!DIRECT.has(op) || wide(op, input))) return manage(op, input);
  if (!WATCHED.has(op)) {
    if (!/\.(list|state|preview|choices|forChat|image|looks|models|usage|agents)$/.test(op)) touched = Date.now();
    return /^(home\.(usage|agents)|voice\.\w+)$/.test(op) ? link.ask(op, input).catch((e) => Promise.reject(older(e, op.startsWith('voice.')))) : link.ask(op, input);
  }
  if (link.state.at === 'ready' && Date.now() - touched < FRESH_MS) {
    void watched(op, input).catch(() => {});
    // What is over before the computer looks again, such as an incognito chat that is closed at once, changes nothing
    // in what is watched. So the page looks once more when that is known.
    if (op === 'snapshot') {
      clearTimeout(settle);
      settle = setTimeout(() => changed.forEach((l) => l()), FRESH_MS + 2500);
    }
    return link.ask(op, input);
  }
  if (op === 'snapshot' && !kept.get(JSON.stringify([op, input]))?.value) {
    // Milo opens with what it knows; the rest follows as soon as the computer answers.
    void watched(op, input).catch(() => {});
    return lastLook();
  }
  if (op === 'auto.state' && link.state.at !== 'ready') {
    const live = watched(op, input);
    const kept = await lastSeen(`auto/${input.chatId}`);
    return kept || live;
  }
  return watched(op, input);
}
/** An on-screen keyboard has no Shift+Enter: Enter starts a new line, and the button sends. */
const forPhone = (op: string, value: unknown) => (op === 'snapshot' ? { ...(value as Snapshot), preferences: { ...(value as Snapshot).preferences, sendWithEnter: false } } : value);

type Push = Parameters<Parameters<MiloBridge['onPush']>[0]>[0];
const pushes = new Set<(p: Push) => void>();
/** Tells Milo's screens what the computer's window learns by itself. */
export const tell = (p: Push) => pushes.forEach((l) => l(p));

/** News of the computer that these screens read again after. */
const NEWS = ['update', 'videos', 'media', 'settings', 'vault', 'share'] as const;
/** While settings of the computer are open here, the phone hears what changes there. */
export function useComputerNews() {
  const { value } = useWatch('phone.pushes', undefined);
  const before = useRef<Record<string, number> | null>(null);
  useEffect(() => {
    if (!value) return;
    const last = before.current;
    before.current = value;
    if (!last) return;
    const moved = (kind: string) => (value[kind] || 0) !== (last[kind] || 0);
    if (moved('accounts')) accountsMoved();
    for (const type of NEWS) if (moved(type)) tell({ type } as Push);
  }, [value]);
}

const bridge: MiloBridge = {
  phone: true,
  invoke: (op, input) =>
    answer(op, input).then(
      (value) => ({ ok: true, value: forPhone(op, value) }) as Result<any>,
      (e: Error) => ({ ok: false, error: e.message }) as Result<any>,
    ),
  dropAttachments: async () => ({ ok: false, error: 'Use the + button to add files.' }) as Result<any>,
  onShortcut: () => () => {},
  onAccounts,
  onPush: (l) => {
    pushes.add(l);
    return () => void pushes.delete(l);
  },
  onChanged: (l) => (changed.add(l), () => void changed.delete(l)),
};
window.milo = bridge;
