/** What a copy of Milo says about itself before anything is unpacked. */
export type BackupAbout = { at: string; version: string; conversations: number; files: number; bytes: number; locked: boolean };
export type BackupState = {
  /** The last copy made on this computer. */
  last: { at: string; file: string } | null;
  /** What was here before the last restore: it can come back. */
  before: string | null;
};
export const BACKUP_ENDING = 'milo-backup';
export const PASSWORD_LEAST = 8;
