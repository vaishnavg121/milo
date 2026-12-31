/** Folders of the sidebar: they only sort conversations. The folders of projects on the disk are something else. */
export type ChatFolder = { id: string; name: string; pinned: boolean };
export const MOST_FOLDERS = 200;
export interface FolderOperations {
  /** With an id: another name. Without: a new folder, with this conversation in it when one is given. */
  'folder.save': { input: { id?: string; name: string; chatId?: string }; output: ChatFolder };
  'folder.pin': { input: { id: string; pinned: boolean }; output: boolean };
  /** Null takes the conversation out of its folder. */
  'folder.move': { input: { chatId: string; folder: string | null }; output: boolean };
  /** Its conversations stay, outside of any folder. */
  'folder.remove': { input: { id: string }; output: boolean };
}
