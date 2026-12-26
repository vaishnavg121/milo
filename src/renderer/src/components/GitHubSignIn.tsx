import { useCallback, useEffect, useState } from 'react';
import { request } from '../state';
import type { GitHubAccount } from '../../../shared/github';
import { Button } from './ui';

const CHANGED = 'milo:github-account';
const NOBODY: GitHubAccount = { signedIn: false, login: '', how: null, note: '' };

/** Who is signed in to GitHub, the same everywhere in the window. Null while Milo looks. */
export function useGitHubAccount(): GitHubAccount | null {
  const [account, setAccount] = useState<GitHubAccount | null>(null);
  useEffect(() => {
    let live = true;
    void request('github.account', {}).then((a) => live && setAccount(a), (e: Error) => live && setAccount({ ...NOBODY, note: e.message }));
    const changed = (e: Event) => setAccount((e as CustomEvent<GitHubAccount>).detail);
    window.addEventListener(CHANGED, changed);
    return () => {
      live = false;
      window.removeEventListener(CHANGED, changed);
    };
  }, []);
  return account;
}
const tell = (account: GitHubAccount) => window.dispatchEvent(new CustomEvent(CHANGED, { detail: account }));
export const signOutOfGitHub = () => request('github.signOut', {}).then(tell);

/** The way in: Git's own sign-in on this computer, or an access token. */
export function GitHubSignIn({ note = '', children }: { note?: string; children?: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [token, setToken] = useState('');
  const enter = useCallback(async (given?: string) => {
    setBusy(true);
    setError('');
    try {
      const account = await request('github.signIn', given ? { token: given } : {});
      setToken('');
      tell(account);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);
  return (
    <div className="github-signin">
      {children}
      {(error || note) && <p className="inline-error" role="alert">{error || note}</p>}
      <Button type="button" variant="primary" disabled={busy} onClick={() => void enter()}>{busy ? 'Signing in…' : 'Sign in to GitHub'}</Button>
      <p className="muted">{busy ? 'If a window or your browser opens, finish the sign-in there.' : 'Milo uses the sign-in that Git on this computer has. If it has none, GitHub’s own page opens.'}</p>
      <details>
        <summary>Use an access token instead</summary>
        <div className="github-token">
          <input type="password" aria-label="Access token" autoComplete="off" placeholder="Paste the token here" value={token} onChange={(e) => setToken(e.target.value)} />
          <Button type="button" disabled={busy || !token.trim()} onClick={() => void enter(token)}>Use it</Button>
        </div>
        <p className="muted">
          It is kept encrypted on this computer.{' '}
          <button type="button" className="hub-link" onClick={() => void request('link.open', { url: 'https://github.com/settings/tokens/new?scopes=repo&description=Milo', external: true })}>Make a token on GitHub</button>
        </p>
      </details>
    </div>
  );
}
