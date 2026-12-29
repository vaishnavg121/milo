/** How much room Milo takes on this computer, in bytes. */
export type StorageView = {
  parts: Record<'conversations' | 'files' | 'models' | 'work' | 'added' | 'temporary', number>;
  /** OpenCode's own history, which is not Milo's. */
  openCode: number;
  /** Left on the drive; null when it cannot be told. */
  free: number | null;
};
export const STORAGE_NAMES: Record<keyof StorageView['parts'], string> = {
  conversations: 'Conversations, memory and notebook',
  files: 'Files you added to conversations',
  models: 'Downloaded voices and models',
  work: 'Copies of projects that agents work in',
  added: 'Skills, plugins and fonts',
  temporary: 'Temporary files, made again when needed',
};
export const bytes = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : n > 0 ? `${Math.max(1, Math.round(n / 1e3))} KB` : 'Nothing');
