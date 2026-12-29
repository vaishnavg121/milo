/**
 * Conversation projects (v0.10.6). Each conversation has its own explicit project association:
 * No Project, or one folder (linked to the Milo project with that directory when there is one).
 * Agent turns, the Workspace Hub's Git view and plugin scope follow this association, never the
 * folder that happens to be open in the shared tools or the one opened most recently.
 */
export type ConversationProject =
  | { kind: 'none'; source: 'explicit' | 'default' }
  | {
      kind: 'folder';
      /** Canonical folder path the user chose for this conversation. */
      path: string;
      name: string;
      /** The Milo project this folder belongs to, if any. */
      projectId: string | null;
      /** False when the folder is missing or unreadable now. */
      available: boolean;
      error: string;
      source: 'explicit' | 'inferred';
    };

export type ProjectTarget = { kind: 'none' } | { kind: 'project'; projectId: string } | { kind: 'path'; path: string };

export type ProjectChoice = {
  /** Milo projects that have a folder, and recent folders without a project. */
  projects: { id: string; name: string; path: string; available: boolean; recent: boolean; pinned: boolean }[];
  folders: { path: string; name: string; available: boolean }[];
  /** Milo projects without a folder (metadata only): offered with “Choose its folder”. */
  unlinked: { id: string; name: string }[];
};

export type ConversationProjectView = ConversationProject & {
  toolsPath: string | null;
  key: string;
  /** The Milo project this conversation belongs to while that project has no folder yet. */
  linked: string | null;
};

/** Longest folder name Milo creates; Windows paths are short enough as it is. */
const FOLDER_NAME = 80;
/** The folder a new project gets: its name without what Windows does not allow. Empty when nothing is left. */
export function projectFolderName(name: string) {
  const clean = name
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, FOLDER_NAME)
    .replace(/^[. ]+|[. ]+$/g, '');
  return /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(clean) ? `${clean.split('.')[0]} project` : clean;
}

export interface ConversationProjectOperations {
  'project.forChat': { input: { chatId: string }; output: ConversationProjectView };
  /** Add a note every agent gets in every conversation of this project. Returns the project's name. */
  'project.remember': { input: { chatId: string; text: string }; output: string };
  'project.choices': { input: undefined; output: ProjectChoice };
  /** Change this conversation's project (refused while its agent is working). */
  'project.setForChat': { input: { chatId: string; target: ProjectTarget }; output: ConversationProjectView };
  /** Choose a folder in the system dialog and use it for this conversation; it becomes the folder of `projectId` when given. */
  'project.chooseFolder': { input: { chatId: string; projectId?: string }; output: ConversationProjectView | null };
  /** Where new projects are created unless the user picks another place: the last one used, or Documents. */
  'project.newLocation': { input: undefined; output: string };
  /** Create a project with a new folder of its own, and use it for this conversation. */
  'project.createForChat': { input: { chatId: string; name: string; locationToken?: string }; output: ConversationProjectView };
  /** Open this conversation's folder in the shared tools (files, editor, terminals, OpenCode). */
  /** `quiet`: a folder there with unsaved files, a terminal or a working agent stays, and nobody is asked. */
  'project.showInTools': { input: { chatId: string; quiet?: boolean }; output: boolean };
  /** An image inside this conversation's folder (its project or its private folder), for display. */
  'project.image': { input: { chatId: string; path: string }; output: { path: string; mime: string; dataUrl: string; bytes: number } };
}

/** A stable key for everything project-scoped: late answers carrying another key are ignored. */
export const projectKey = (p: ConversationProject) => (p.kind === 'none' ? 'none' : `folder:${p.path.toLowerCase()}`);
