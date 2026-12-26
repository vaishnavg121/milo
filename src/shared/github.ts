/** GitHub in Milo: seeing repositories, and putting a project there when the user asks for it. */
export type GitHubAccount = {
  signedIn: boolean;
  login: string;
  /** `git`: the sign-in that Git on this computer already has. `token`: an access token the user gave Milo. */
  how: 'git' | 'token' | null;
  /** Why nobody is signed in, or what this sign-in may not do. */
  note: string;
};
export type GitHubRepo = { full: string; name: string; owner: string; private: boolean; fork: boolean; archived: boolean; about: string; language: string; stars: number; branch: string; pushedAt: string | null };
export type GitHubPart = 'commits' | 'branches' | 'pulls' | 'issues';
/** One row in any of a repository's lists. `id` is a commit, a branch name, or the number of a pull request or issue. */
export type GitHubRow = { id: string; title: string; by: string; at: string | null; state: 'open' | 'closed' | 'merged' | 'draft' | null; labels: string[]; comments: number; note: string };
export type GitHubList = { rows: GitHubRow[]; /** There are more on the next page. */ more: boolean };
export type GitHubItem = {
  title: string;
  by: string;
  at: string | null;
  state: GitHubRow['state'];
  /** Markdown, except for a commit. */
  text: string;
  comments: { by: string; at: string | null; text: string }[];
  files: { path: string; added: number; removed: number; diff: string }[];
  url: string;
};
export type GitHubVisibility = 'private' | 'public';
/** How a project on this computer stands to GitHub. */
export type GitHubProject = {
  name: string;
  /** Why Milo leaves this folder's Git alone; empty when it does not. */
  problem: string;
  repository: boolean;
  branch: string;
  /** Files that are changed or new and not saved in Git yet. */
  changes: number;
  /** Commits that GitHub does not have, as far as this computer knows. Null when the branch was never pushed. */
  waiting: number | null;
  commits: number;
  /** owner/name, when the project already has a repository on GitHub. */
  full: string | null;
};
/** `check`: files that look private were found, so nothing has left the computer. The user decides. */
export type GitHubPush = { status: 'done'; full: string; url: string; branch: string } | { status: 'check'; files: string[] };
/** A conversation's own project, or the folder open in the tools. */
export type GitHubTarget = { chatId?: string; workspaceId?: string };

export const REPO = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
/** What GitHub makes of a name: letters, digits, dots, dashes and underscores. */
export const repoName = (name: string) => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|-+$/g, '').replace(/\.git$/i, '').slice(0, 100);

export type GitHubOperations = {
  'github.account': { input: Record<string, never>; output: GitHubAccount };
  /** With a token, that one is used; without, the sign-in of Git on this computer, which may open its own window. */
  'github.signIn': { input: { token?: string }; output: GitHubAccount };
  'github.signOut': { input: Record<string, never>; output: GitHubAccount };
  'github.repos': { input: { page: number }; output: { repos: GitHubRepo[]; more: boolean } };
  'github.repo': { input: { repo: string }; output: GitHubRepo & { readme: string } };
  'github.list': { input: { repo: string; part: GitHubPart; page: number; branch?: string; closed?: boolean }; output: GitHubList };
  'github.item': { input: { repo: string; part: 'commits' | 'pulls' | 'issues'; id: string }; output: GitHubItem };
  'github.project': { input: GitHubTarget; output: GitHubProject };
  /** Saves every change in Git, on this computer only. */
  'github.save': { input: GitHubTarget & { message: string }; output: GitHubProject };
  'github.publish': { input: GitHubTarget & { name: string; about: string; visibility: GitHubVisibility; include: boolean; anyway?: boolean }; output: GitHubPush };
  'github.push': { input: GitHubTarget & { anyway?: boolean }; output: GitHubPush };
};
