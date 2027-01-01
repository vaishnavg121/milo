import type { BrowserWindow, MessageBoxOptions, MessageBoxReturnValue } from 'electron';
import { randomUUID } from 'node:crypto';
import type { Ask } from '../shared/asks';

type Window = Pick<BrowserWindow, 'isDestroyed' | 'isVisible' | 'isMinimized' | 'restore' | 'focus'> & { webContents: Pick<BrowserWindow['webContents'], 'isDestroyed' | 'isCrashed' | 'isLoadingMainFrame'> };
type Open = { ask: Ask; seen: () => void; done: (r: MessageBoxReturnValue) => void };

/**
 * Milo's own questions, in Milo's own look. The window says that it shows one; if it does not, because it is hidden, still
 * loading or broken, a box of Windows asks instead. So no question is ever lost.
 */
export class Asks {
  private open = new Map<string, Open>();
  constructor(
    private window: () => Window | null,
    private push: (ask: Ask) => void,
    private take: (id: string) => void,
    private patience = 1500,
  ) {}
  async ask(options: MessageBoxOptions, native: () => Promise<MessageBoxReturnValue>): Promise<MessageBoxReturnValue> {
    const w = this.window();
    if (!w || w.isDestroyed() || !w.isVisible() || w.webContents.isDestroyed() || w.webContents.isCrashed() || w.webContents.isLoadingMainFrame()) return native();
    const { title = '', message, detail = '', buttons = ['OK'], defaultId = 0, cancelId = 0, type, checkboxLabel } = options;
    const ask: Ask = { id: randomUUID(), title, message, detail, buttons: buttons.length ? buttons : ['OK'], first: defaultId, cancel: cancelId, serious: type === 'warning', ...(checkboxLabel ? { checkbox: checkboxLabel } : {}) };
    if (w.isMinimized()) w.restore();
    w.focus();
    return new Promise((resolve, reject) => {
      const late = setTimeout(() => {
        if (!this.open.delete(ask.id)) return;
        this.take(ask.id);
        native().then(resolve, reject);
      }, this.patience);
      this.open.set(ask.id, { ask, seen: () => clearTimeout(late), done: (r) => (clearTimeout(late), resolve(r)) });
      this.push(ask);
    });
  }
  seen(id: string) {
    const one = this.open.get(id);
    one?.seen();
    return Boolean(one);
  }
  answer(id: string, response: number, checked: boolean) {
    const one = this.open.get(id);
    if (!one) return false;
    this.open.delete(id);
    one.done({ response: response < one.ask.buttons.length ? response : one.ask.cancel, checkboxChecked: checked });
    return true;
  }
  /** The window loads afresh or is gone: nobody can answer any more, and that is no yes. */
  drop() {
    for (const { ask, done } of this.open.values()) done({ response: ask.cancel, checkboxChecked: false });
    this.open.clear();
  }
}
