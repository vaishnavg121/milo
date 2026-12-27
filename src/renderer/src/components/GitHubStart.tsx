import { useGitHubAccount, GitHubSignIn } from './GitHubSignIn';

export type GitHubChoice = 'off' | 'private' | 'public';

/** The question about GitHub when a project is set up. Milo pushes once the project is finished. */
export function GitHubStart({ value, git, set }: { value: GitHubChoice; /** Steps are saved in Git; without that there is nothing to push. */ git: boolean; set: (value: GitHubChoice) => void }) {
  const account = useGitHubAccount();
  const chosen = git ? value : 'off';
  return (
    <>
      <label className="start-row">
        <span>
          Put it on GitHub
          <small>
            {!git ? 'Needs “Save each step in Git”.' : chosen === 'off' ? 'You can also do this later in the Git tool.' : `When it is finished, I push it to a new ${chosen} repository${account?.signedIn ? ` of ${account.login}` : ''}, or to the one it already has.`}
            {chosen === 'public' ? ' Everyone on the internet can see it.' : ''}
          </small>
        </span>
        <select aria-label="Put it on GitHub" value={chosen} disabled={!git} onChange={(e) => set(e.target.value as GitHubChoice)}>
          <option value="off">Not now</option>
          <option value="private">Private repository</option>
          <option value="public">Public repository</option>
        </select>
      </label>
      {chosen !== 'off' && account && !account.signedIn && <GitHubSignIn note={account.note} />}
    </>
  );
}
