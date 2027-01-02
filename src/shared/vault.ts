/** The user's Obsidian vault: Milo reads the folders they pick, and writes only in its own folder "Milo". */

/** The folder inside the vault that is Milo's. */
export const VAULT_OWN = 'Milo';
/** The only layout of notes that Milo reads (`ctv-format`). Another one is told, never guessed. */
export const VAULT_FORMAT = 1;

export type VaultAnswer = 'ask' | 'yes' | 'no';
export type VaultFolder = {
  /** Inside the vault, with "/". */
  path: string;
  depth: number;
  on: boolean;
  /** Read because a folder above it is chosen. */
  within: boolean;
};
export type VaultSuggestion = { id: string; title: string; text: string; by: string; at: string };
export type VaultView = {
  folder: string | null;
  /** Why it cannot be used right now. */
  problem: string;
  folders: VaultFolder[];
  /** Notes in the chosen folders. `other`: in another layout than Milo knows. */
  notes: { ready: number; private: number; other: number; unreadable: number };
  reading: boolean;
  write: { projects: boolean; chats: boolean };
  /** When Milo last wrote something there. */
  written: string | null;
  accounts: { key: string; name: string; answer: VaultAnswer }[];
  suggestions: VaultSuggestion[];
  diary: DiaryView | null;
};
/** `free`: free services that say they neither train on chats nor keep them for that, and models on this computer. `here`: only the latter. */
export type DiaryWriter = 'free' | 'here';
export type DiaryDay = { date: string; /** `part`: some of it is written, the rest waits for a model. */ state: 'written' | 'part' | 'waiting'; why: string; until: string | null };
export type DiaryView = { on: boolean; /** “23:30”, in local time. */ time: string; writer: DiaryWriter; /** What it does right now. */ running: string | null; /** The last days, newest first. */ days: DiaryDay[];
  /** Notes sorted by topic that the import of old chats put at the top of the vault. `changing`: they are still in the old form. */
  imported: 'none' | 'changing' | 'ready';
  /** Milo goes on in those notes, not in its own folder. */
  there: boolean };
export type VaultUsed = { id: string; title: string; from: string; at: string };
export type VaultChat = {
  /** Notes that went along with the last message. */
  used: VaultUsed[];
  /** Facts about how the user works that went along with it. */
  facts?: string[];
  /** This account was never asked for: `notes` would have fitted, or the conversation holds some already. */
  asks: { key: string; name: string; notes: number } | null;
};

export type VaultOperations = {
  'vault.view': { input: undefined; output: VaultView };
  /** Without a path the user is asked for a folder. With one it has to be a vault that Obsidian knows. */
  'vault.choose': { input: { path: string } | undefined; output: VaultView };
  'vault.forget': { input: undefined; output: VaultView };
  'vault.read': { input: { path: string; on: boolean }; output: VaultView };
  'vault.write': { input: { projects?: boolean; chats?: boolean }; output: VaultView };
  'vault.diary': { input: { on?: boolean; time?: string; writer?: DiaryWriter; there?: boolean }; output: VaultView };
  /** Writes today's page now, with what is there until now. */
  'vault.diaryNow': { input: undefined; output: VaultView };
  'vault.account': { input: { key: string; answer: VaultAnswer; chatId?: string }; output: VaultView };
  'vault.suggestion': { input: { id: string }; output: VaultView };
  'vault.chat': { input: { chatId: string }; output: VaultChat };
  /** Opens a note in Obsidian: one that was used, or one that a suggestion is about. */
  'vault.open': { input: { id: string }; output: boolean };
};
