/** Milo's own newer version, from the public downloads page. */
export type UpdateView = {
  /** none: this is the newest one. found: a newer one can be downloaded. ready: it is here and checked. closing: Milo ends to install it. */
  state: 'none' | 'found' | 'downloading' | 'checking' | 'ready' | 'closing';
  /** The newer version, or empty. */
  version: string;
  done: number;
  total: number;
  /** When Milo last got an answer from the downloads page. */
  lookedAt: string | null;
  looking: boolean;
  /** Milo looks by itself, at the start and every few hours. */
  automatic: boolean;
  /** Only the installed Windows app can replace itself. */
  installs: boolean;
  error: string | null;
};

export interface UpdateOperations {
  'update.view': { input: undefined; output: UpdateView };
  /** `install` closes Milo, after asking about work that would be stopped. `page` opens the downloads page in the browser. */
  'update.act': { input: { action: 'look' | 'download' | 'pause' | 'install' | 'page' }; output: UpdateView };
  'update.automatic': { input: { on: boolean }; output: UpdateView };
}
