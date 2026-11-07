export type PreviewState = {
  url: string;
  title: string;
  loading: boolean;
  error: string;
  canBack: boolean;
  canForward: boolean;
};
export interface PreviewOperations {
  'preview.action': {
    input: { action: 'open' | 'back' | 'forward' | 'reload' | 'hide' | 'state'; url?: string };
    output: PreviewState;
  };
  'preview.bounds': {
    input: { x: number; y: number; width: number; height: number; visible: boolean };
    output: boolean;
  };
}
