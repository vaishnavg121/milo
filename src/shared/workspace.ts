export type Workspace = { id: string; path: string; name: string; openedAt: string };
export type WorkspaceState = {
  recent: Workspace[];
  activeId: string | null;
  tabs: string[];
  activeFile: string | null;
};
export type FileEntry = { name: string; path: string; kind: 'directory' | 'file' | 'link' };
/** `revision`: of the file it was changed from. */
export type UnsavedText = { path: string; content: string; revision: string };
export type FileDocument = {
  path: string;
  content: string;
  revision: string;
  encoding: 'utf8' | 'utf8bom' | 'utf16le' | 'utf16be';
  eol: 'CRLF' | 'LF';
  readOnly: boolean;
};
export type GitInfo = {
  available: boolean;
  repository: boolean;
  root: string;
  branch: string;
  files: { path: string; status: string }[];
  error?: string;
};
export type TerminalInfo = { id: string; pid: number; cwd: string; /** A sign-in terminal of an added agent account. */ route?: import('./runtimes').CliRoute };
export interface WorkspaceOperations {
  'workspace.gitDiff': { input: { workspaceId: string; path: string }; output: string };
  'workspace.state': { input: undefined; output: WorkspaceState };
  'workspace.open': { input: { recentId?: string }; output: WorkspaceState | null };
  'workspace.tabs': {
    input: { workspaceId: string; tabs: string[]; activeFile: string | null };
    output: boolean;
  };
  'workspace.list': {
    input: { workspaceId: string; path: string; showIgnored: boolean };
    output: { entries: FileEntry[]; truncated: boolean };
  };
  'workspace.read': { input: { workspaceId: string; path: string }; output: FileDocument };
  /** An image inside the open folder, as a data URL (raster formats, at most 12 MiB). */
  'workspace.image': { input: { workspaceId: string; path: string }; output: { path: string; mime: string; dataUrl: string; bytes: number } };
  'workspace.inspect': {
    input: { workspaceId: string; paths: string[] };
    output: { path: string; revision: string | null; error?: string }[];
  };
  'workspace.write': {
    input: { workspaceId: string; path: string; content: string; revision: string };
    output:
      | { status: 'saved'; document: FileDocument }
      | { status: 'conflict'; document: FileDocument | null };
  };
  'workspace.saveAs': {
    input: { workspaceId: string; path: string; content: string; revision: string };
    output: FileDocument | null;
  };
  'workspace.create': {
    input: { workspaceId: string; parent: string; name: string; kind: 'file' | 'directory' };
    output: string;
  };
  'workspace.rename': {
    input: { workspaceId: string; path: string; name: string };
    output: string;
  };
  'workspace.delete': { input: { workspaceId: string; path: string }; output: boolean };
  'workspace.discard': { input: { paths: string[] }; output: boolean };
  'workspace.dirty': { input: { count: number }; output: boolean };
  /** Unsaved text that outlives a crash. With `files` it is kept, without them it is asked for. */
  'workspace.unsaved': { input: { workspaceId: string; files?: UnsavedText[] }; output: UnsavedText[] };
  'workspace.git': { input: { workspaceId: string }; output: GitInfo };
  'terminal.start': {
    input: { workspaceId: string; cwd: string; cols: number; rows: number };
    output: TerminalInfo;
  };
  'terminal.read': {
    input: { id: string; cursor: number };
    output: {
      data: string;
      cursor: number;
      truncated: boolean;
      exited: boolean;
      exitCode: number | null;
    };
  };
  'terminal.input': { input: { id: string; data: string }; output: boolean };
  'terminal.resize': { input: { id: string; cols: number; rows: number }; output: boolean };
  'terminal.close': { input: { id: string }; output: boolean };
}
