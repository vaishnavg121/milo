export type PreviewState = {
  id: string;
  zoom: number;
  popupURL: string | null;
  url: string;
  title: string;
  loading: boolean;
  error: string;
  canBack: boolean;
  canForward: boolean;
  /** The page's own icon as a small image data URL, fetched once per page by Milo (or null). */
  favicon?: string | null;
};
export interface PreviewOperations {
  'preview.tabs': { input: undefined; output: PreviewState[] };
  'preview.new': { input: undefined; output: PreviewState };
  /** Clears cookies, sign-ins and everything else sites stored in Milo's browser. */
  'preview.clearData': { input: undefined; output: boolean };
  'preview.close': { input: { id: string }; output: boolean };
  'preview.action': {
    input: { action: 'open' | 'back' | 'forward' | 'reload' | 'stop' | 'hide' | 'state' | 'popup' | 'zoom-in' | 'zoom-out' | 'zoom-reset' | 'dismiss'; url?: string; id?: string };
    output: PreviewState;
  };
  /** What the page shows now, as an image. It stands in for the page while a menu lies over it, because Windows draws the real one above everything. */
  'preview.picture': { input: { id: string }; output: string | null };
  'preview.bounds': {
    input: { x: number; y: number; width: number; height: number; visible: boolean; id?: string };
    output: boolean;
  };
}
