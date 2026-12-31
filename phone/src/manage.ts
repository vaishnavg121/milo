import { useSyncExternalStore } from 'react';
import type { AccountSnapshot } from '../../src/shared/accounts';
import type { PhoneQuestion } from '../../src/shared/phone';
import { runtimeLabel, type CliRoute, type CliRuntimeId } from '../../src/shared/runtimes';
import { ask } from './bridge';
import { canLock, itsYou } from './native';
import { older } from './older';

/**
 * The computer's own settings from here: its operations, with its questions asked on this phone and its pages opened here.
 */
export type SignIn = { runtime: CliRuntimeId; route: CliRoute; url: string; /** To type on the page. */ code?: string; /** The page shows a code that is wanted here. */ paste: boolean };
type Asked = { question: PhoneQuestion & { answer: (n: number) => void } | null; signIn: (SignIn & { stop: () => void }) | null };
let asked: Asked = { question: null, signIn: null };
const listeners = new Set<() => void>();
const set = (next: Partial<Asked>) => {
  asked = { ...asked, ...next };
  listeners.forEach((l) => l());
};
export const useAsked = () => useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => asked);

/** What only the owner of the phone may do. Asked once in five minutes, where the phone has a lock. */
const SERIOUS: [RegExp, string][] = [
  [/^(cliRuntime\.(login|logout|saveKey|removeKey|install)|agent\.(connect|connectKey|disconnect|oauth)|connections\.(add|remove|saveKey|update)|free\.(connect|signIn)|github\.sign(In|Out)|jev\.(saveKey|removeKey)|media\.(connect|forget)|posts\.(connect|disconnect|money)|voice\.online)$/, 'Change accounts and keys on your computer'],
  [/^(plugins\.(import|install|installDependency|package|quick|quickWeb|remove|signIn|signOut|update|call)|skills\.(fetch|keep|quick|remove|removeFolder|update)|update\.act|project\.remove|preview\.clearData|telemetry\.clear)$/, 'Change what is on your computer'],
];
const TRUST_MS = 5 * 60_000;
let trusted = 0;
async function owner(op: string, input: any) {
  const why = SERIOUS.find(([ops]) => ops.test(op))?.[1] || (op === 'preferences.update' && 'approvalLevel' in input ? 'Change what agents may do' : op === 'cliRuntime.accounts' && input.action !== 'list' ? 'Change accounts on your computer' : op === 'skills.set' && input.scripts !== undefined ? 'Change what a skill may do' : '');
  if (!why || Date.now() - trusted < TRUST_MS || !(await canLock().catch(() => false))) return;
  await itsYou(why);
  trusted = Date.now();
}

const question = (q: PhoneQuestion) =>
  new Promise<number>((done) =>
    set({ question: { ...q, answer: (n) => (set({ question: null }), done(n)) } }),
  );
const fromWords = (value: any) => (value && typeof value === 'object' && typeof value.$bytes === 'string' ? Uint8Array.from(atob(value.$bytes), (c) => c.charCodeAt(0)) : value);
/** `pages`: instead of opening what the computer would have opened. */
async function run(op: string, input: unknown, pages?: (urls: string[]) => void): Promise<any> {
  const answers: number[] = [];
  for (;;) {
    const got = await ask('phone.manage', { op, input, answers }).catch((e) => Promise.reject(older(e)));
    if ('asks' in got) {
      answers.push(await question(got.asks));
      continue;
    }
    if (got.there) void question({ title: 'Finish this at your computer', message: 'The sign-in page is open in the browser there, because it returns its answer to that computer.', detail: '', buttons: ['OK'], cancel: 0, serious: false });
    if (pages) pages(got.pages);
    else for (const url of got.pages) window.open(url, '_blank', 'noopener');
    return fromWords(got.value);
  }
}

const accounts = (): Promise<AccountSnapshot> => run('accounts.status', undefined);
const stateOf = async (runtime: CliRuntimeId, route: CliRoute) => (await accounts()).accounts.find((a) => a.runtime === runtime && a.route === route);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A sign-in happens on this phone's browser; the program on the computer waits for it. */
async function signIn(runtime: CliRuntimeId, route: CliRoute) {
  let stopped = false;
  const stop = () => {
    stopped = true;
    if (runtime === 'codex') void run('cliRuntime.login', { runtime, route, cancel: true }).catch(() => {});
    set({ signIn: null });
  };
  let page: { url: string; code?: string } | null = null;
  if (runtime === 'codex') page = await ask('phone.codex', { route, begin: true }).catch((e) => Promise.reject(older(e)));
  else {
    await run('cliRuntime.terminal', { runtime, purpose: 'login', route }, () => {});
    await run('cliRuntime.signInLink', { runtime, route }, ([url]) => (page = url ? { url } : null));
  }
  if (!page) throw new Error(`${runtimeLabel[runtime]} gave no sign-in page. Try again in a moment.`);
  set({ signIn: { runtime, route, ...page, paste: runtime === 'claude-code', stop } });
  try {
    const until = Date.now() + 10 * 60_000;
    while (!stopped && Date.now() < until) {
      await pause(2500);
      if (runtime === 'cursor' || runtime === 'claude-code') await run('accounts.status', { refresh: runtime, route }).catch(() => {});
      if ((await stateOf(runtime, route).catch(() => undefined))?.state === 'signed-in') return;
      if (runtime === 'codex' && !(await ask('phone.codex', { route }).catch(() => ({ url: '', code: '' })))) {
        // Over there it ended. The account may be read a moment later.
        await pause(1500);
        return;
      }
    }
  } finally {
    set({ signIn: null });
  }
}
export const sendCode = (route: CliRoute, code: string) => ask('phone.code', { route, code: code.trim() });

export async function manage(op: string, input: any): Promise<unknown> {
  await owner(op, input);
  if (op === 'cliRuntime.login' && !input.cancel) {
    await signIn('codex', input.route || 'subscription');
    return run('cliRuntime.status', { runtime: 'codex', route: input.route }).then((s) => s.account ?? s);
  }
  if (op === 'cliRuntime.terminal') {
    if (input.purpose !== 'login') throw new Error('The terminal stays on your computer.');
    await owner('cliRuntime.login', input);
    await signIn(input.runtime, input.route || 'subscription');
    return { status: 'opened' };
  }
  return run(op, input);
}

/** The accounts as the computer's window hears of them. */
const heard = new Set<(s: AccountSnapshot) => void>();
export const onAccounts = (l: (s: AccountSnapshot) => void) => (heard.add(l), () => void heard.delete(l));
export const accountsMoved = () => heard.size && void accounts().then((s) => heard.forEach((l) => l(s))).catch(() => {});
