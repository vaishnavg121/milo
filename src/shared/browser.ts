export type PreviewState = {
  id: string;
  zoom: number;
  popupURL: string | null;
  url: string;
  title: string;
  loading: boolean;
  error: string;
  /** The page wanted a sign-in that only works in a real browser (Google). */
  signInBlocked?: boolean;
  /** Chrome is installed, so Milo can open the page in a Chrome window of its own. */
  chrome?: boolean;
  canBack: boolean;
  canForward: boolean;
  /** The page's own icon as a small image data URL, fetched once per page by Milo (or null). */
  favicon?: string | null;
};
export interface PreviewOperations {
  'preview.tabs': { input: undefined; output: PreviewState[] };
  'preview.new': { input: undefined; output: PreviewState };
  /** Opens the tab's page in a real browser: a Chrome window with Milo's own profile, or the normal browser. */
  'preview.outside': { input: { id: string; where: 'window' | 'browser' }; output: boolean };
  /** Clears cookies, sign-ins and everything else sites stored in Milo's browser and in its Chrome window. */
  'preview.clearData': { input: undefined; output: boolean };
  'preview.close': { input: { id: string }; output: boolean };
  'preview.action': {
    input: { action: 'open' | 'back' | 'forward' | 'reload' | 'stop' | 'hide' | 'state' | 'popup' | 'zoom-in' | 'zoom-out' | 'zoom-reset' | 'dismiss'; url?: string; id?: string };
    output: PreviewState;
  };
  'preview.bounds': {
    input: { x: number; y: number; width: number; height: number; visible: boolean; id?: string };
    output: boolean;
  };
}
