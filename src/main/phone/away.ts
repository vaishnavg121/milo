import { AsyncLocalStorage } from 'node:async_hooks';
import type { MessageBoxOptions } from 'electron';
import type { PhoneQuestion } from '../../shared/phone';

/**
 * Work that a phone asked for. The computer's windows, questions and browser are of no use to somebody who is elsewhere:
 * a question goes to the phone, which sends the same request again with its answer, and a page opens there.
 */
type Away = { answers: number[]; asked: number; open: (url: string) => void; ended: boolean; there: boolean };
/** A sign-in page that sends its result to a program on the computer has to be opened there. */
const comesBack = (url: string) => /[?&](redirect_uri|callback_url|redirect_url)=https?(:|%3A)(\/|%2F){2}(localhost|127\.0\.0\.1|\[?::1)/i.test(url);
const now = new AsyncLocalStorage<Away>();
const here = () => {
  const away = now.getStore();
  // What goes on after the answer to the phone belongs to the computer again.
  return away && !away.ended ? away : null;
};

/** Thrown to stop at a question. Nothing after it has happened yet. */
export class AsksPhone extends Error {
  constructor(readonly question: PhoneQuestion) {
    super('This needs your answer first.');
  }
}
export type AwayAnswer<T> = { value: T; pages: string[]; /** A page opened on the computer, because it ends there. */ there?: true } | { asks: PhoneQuestion };
export async function away<T>(answers: number[], work: () => Promise<T>): Promise<AwayAnswer<T>> {
  const pages: string[] = [];
  const one: Away = { answers, asked: 0, open: (url) => pages.push(url), ended: false, there: false };
  try {
    const value = await now.run(one, work);
    return { value, pages, ...(one.there && { there: true as const }) };
  } catch (e) {
    if (e instanceof AsksPhone) return { asks: e.question };
    throw e;
  } finally {
    one.ended = true;
  }
}
export const isAway = () => Boolean(here());

/** The same thing with some of its functions replaced. What it is made of is looked up when it is used. */
const instead = <T extends object>(thing: T, own: Record<string, (...args: any[]) => unknown>): T =>
  new Proxy(thing, {
    get: (target, key) => {
      if (typeof key === 'string' && Object.hasOwn(own, key)) return own[key];
      const value = (target as any)[key];
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
type Asking = { showMessageBox: any; showOpenDialog: any; showSaveDialog: any };
/** Electron's own `dialog`, `shell` and `clipboard`, with the phone in mind. */
/** `inWindow`: where the computer itself asks. */
export function forPhone<D extends Asking, S extends { openExternal: any; openPath: any }, C extends { writeText: any }>(dialog: D, shell: S, clipboard: C, inWindow?: (options: MessageBoxOptions, native: () => Promise<any>) => Promise<any>) {
  const box = dialog.showMessageBox;
  const only = (what: 'showOpenDialog' | 'showSaveDialog') => async (...args: any[]) => {
    if (here()) throw new Error('Choose this on your computer: it is about a file or folder there.');
    return dialog[what](...args);
  };
  return {
    dialog: instead(dialog, {
      showMessageBox: async (...args: any[]) => {
        const phone = here();
        // A test that answers in place of Windows is asked as before.
        if (!phone) return inWindow && dialog.showMessageBox === box ? inWindow(args.at(-1), () => dialog.showMessageBox(...args)) : dialog.showMessageBox(...args);
        const { title = '', message = '', detail = '', buttons = ['OK'], cancelId = 0, type } = args.at(-1) as MessageBoxOptions;
        const answer = phone.answers[phone.asked++];
        if (answer === undefined) throw new AsksPhone({ title: title || message, message: title === message ? '' : message, detail, buttons, cancel: cancelId, serious: type === 'warning' });
        return { response: answer < buttons.length ? answer : cancelId, checkboxChecked: false };
      },
      showOpenDialog: only('showOpenDialog'),
      showSaveDialog: only('showSaveDialog'),
    }),
    shell: instead(shell, {
      openExternal: async (url: string, ...rest: any[]) => {
        const phone = here();
        if (phone && comesBack(url)) phone.there = true;
        return phone && !phone.there && /^https:/i.test(url) ? phone.open(url) : shell.openExternal(url, ...rest);
      },
      openPath: async (file: string) => {
        if (here()) throw new Error('This opens on your computer only.');
        return shell.openPath(file);
      },
    }),
    // A sign-in link that would be copied there is opened here.
    clipboard: instead(clipboard, {
      writeText: (text: string, ...rest: any[]) => {
        const phone = here();
        return phone && /^https:/i.test(text) ? phone.open(text) : clipboard.writeText(text, ...rest);
      },
    }),
  };
}
