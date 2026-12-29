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
};
export type VaultUsed = { id: string; title: string; from: string; at: string };
export type VaultChat = {
  /** Notes that went along with the last message. */
  used: VaultUsed[];
  /** This account was never asked for: `notes` would have fitted, or the conversation holds some already. */
  asks: { key: string; name: string; notes: number } | null;
};

export type VaultOperations = {
  'vault.view': { input: undefined; output: VaultView };
  'vault.choose': { input: undefined; output: VaultView };
  'vault.forget': { input: undefined; output: VaultView };
  'vault.read': { input: { path: string; on: boolean }; output: VaultView };
  'vault.write': { input: { projects?: boolean; chats?: boolean }; output: VaultView };
  'vault.account': { input: { key: string; answer: VaultAnswer; chatId?: string }; output: VaultView };
  'vault.suggestion': { input: { id: string }; output: VaultView };
  'vault.chat': { input: { chatId: string }; output: VaultChat };
  /** Opens a note in Obsidian: one that was used, or one that a suggestion is about. */
  'vault.open': { input: { id: string }; output: boolean };
};
