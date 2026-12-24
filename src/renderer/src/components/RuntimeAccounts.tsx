import { useEffect, useState } from 'react';
import type { CliRateLimit, CliRoute, RuntimeAccount } from '../../../shared/runtimes';
import { MAX_ACCOUNTS, runtimeLabel } from '../../../shared/runtimes';
import { accountSummary } from '../../../shared/accounts';
import { request } from '../state';
import { Button } from './ui';
import { stateClass, useAccounts } from './AccountPanel';

const limitText = (l: CliRateLimit) => `${l.label}: ${l.usedPercent === null ? 'unknown' : `${l.usedPercent}% used`}`;

/**
 * Several accounts for Codex or Claude Code. Each signs in through the CLI itself and keeps its own folder;
 * the user chooses which one a conversation uses. Milo never moves a conversation by itself.
 */
const provider = { codex: 'ChatGPT', 'claude-code': 'Claude' } as const;

export function RuntimeAccounts({ runtime, onUse, onLaunched }: { runtime: 'codex' | 'claude-code'; /** A sign-in terminal opened; a surrounding dialog may close. */ onLaunched?: () => void; /** In the Connect dialog: use this account in the conversation. */ onUse?: (route: CliRoute) => void }) {
  const { get, refresh } = useAccounts();
  const cli = runtimeLabel[runtime];
  const brand = provider[runtime];
  const [accounts, setAccounts] = useState<RuntimeAccount[]>([]);
  const [limits, setLimits] = useState<Record<string, CliRateLimit[]>>({});
  const [naming, setNaming] = useState<CliRoute | 'new' | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    void request('cliRuntime.accounts', { action: 'list', runtime }).then(setAccounts).catch((e) => setError(e.message));
  }, [runtime]);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const signIn = async (route: CliRoute, account: string, linkOnly?: true) => {
    if (runtime === 'claude-code') {
      // Milo shows this terminal instead of Settings, and checks the account again when the sign-in ends.
      await request('cliRuntime.terminal', { runtime, purpose: 'login', route });
      onLaunched?.();
      return;
    }
    setMessage(linkOnly ? '' : `Codex opened its ChatGPT sign-in in your browser. Choose the account for “${account}” there.`);
    await Promise.all([request('cliRuntime.login', { runtime: 'codex', route, linkOnly }), linkOnly && copyLink(route, account)]);
    setMessage('');
  };
  const copyLink = async (route: CliRoute, account: string) => {
    await request('cliRuntime.signInLink', { runtime, route });
    setMessage(`Sign-in link copied. Open it within 10 minutes in any browser on this computer, such as a private window, and choose the account for “${account}” there.`);
  };
  const check = (route: CliRoute) =>
    run(async () => {
      await refresh(runtime, route);
      const status = await request('cliRuntime.status', { runtime, route });
      setLimits((all) => ({ ...all, [route]: status.rateLimits }));
    });
  const save = (linkOnly?: true) =>
    run(async () => {
      if (naming === 'new') {
        const next = await request('cliRuntime.accounts', { action: 'add', runtime, name });
        setAccounts(next);
        setNaming(null);
        const added = next.at(-1)!;
        await signIn(added.route, added.name, linkOnly);
      } else if (naming) {
        setAccounts(await request('cliRuntime.accounts', { action: 'rename', runtime, route: naming, name }));
        setNaming(null);
      }
    });
  const act = (action: 'default' | 'remove', route: CliRoute) => run(async () => setAccounts(await request('cliRuntime.accounts', { action, runtime, route })));
  const form = (label: string) => (
    <form className="connect-key" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <input aria-label="Account name" placeholder="For example Personal or College" maxLength={40} autoFocus value={name} disabled={busy} onChange={(e) => setName(e.target.value)} />
      <Button type="submit" disabled={busy || !name.trim()}>{label}</Button>
      {naming === 'new' && runtime === 'codex' && <Button type="button" disabled={busy || !name.trim()} onClick={() => void save(true)}>Add and copy link</Button>}
      <Button type="button" disabled={busy} onClick={() => setNaming(null)}>Cancel</Button>
    </form>
  );
  const several = accounts.length > 1;
  // The Connect dialog already shows the main account above this list.
  const shown = onUse ? accounts.filter((a) => !a.main) : several ? accounts : [];
  return (
    <section className="runtime-accounts" aria-label={`Accounts for ${cli}`}>
      <h3>{onUse ? `Your other ${brand} accounts` : `${brand} accounts`}</h3>
      <p className="muted account-note">
        Add another {brand} account of your own and choose it for each conversation. Each one signs in through {cli} and has its own usage limits. Milo never changes account by itself.
      </p>
      <p className="muted account-note">
        The sign-in opens in your browser. If it continues with an account you already added, copy the sign-in link {runtime === 'codex' ? 'here' : 'above the sign-in terminal'} and open it in another browser or a private window.
      </p>
      {shown.length > 0 && (
        <ul>
          {shown.map((account) => {
            const status = get(runtime, account.route);
            const signedIn = status?.state === 'signed-in';
            const twin = signedIn && status?.email ? accounts.find((a) => a.route !== account.route && get(runtime, a.route)?.email === status.email) : undefined;
            const waiting = busy || Boolean(status?.busy);
            return (
              <li key={account.route} aria-label={account.name}>
                {naming === account.route ? form('Save name') : (
                  <div className="runtime-account-line">
                    <span className={stateClass(status)} aria-hidden="true" />
                    <span className="runtime-account-text">
                      <strong>{account.name}</strong>
                      {account.isDefault && several && <em>For new conversations</em>}
                      <small>{status?.busy === 'signing-in' ? 'Signing in…' : status?.busy === 'signing-out' ? 'Signing out…' : accountSummary(status)}</small>
                      {limits[account.route]?.length ? <small>{limits[account.route].map(limitText).join(' · ')}</small> : null}
                      {twin && <small className="inline-error">This is the same {brand} account as “{twin.name}”.</small>}
                    </span>
                  </div>
                )}
                {naming !== account.route && (
                  <div className="settings-actions">
                    {onUse && signedIn && <Button variant="primary" disabled={waiting} onClick={() => onUse(account.route)}>Use in this conversation</Button>}
                    {runtime === 'codex' && status?.busy === 'signing-in'
                      ? <>
                          <Button onClick={() => void copyLink(account.route, account.name).catch((e) => setError(e.message))}>Copy sign-in link</Button>
                          <Button onClick={() => void request('cliRuntime.login', { runtime, route: account.route, cancel: true }).catch((e) => setError(e.message))}>Cancel sign-in</Button>
                        </>
                      : !signedIn && <>
                          <Button disabled={waiting} onClick={() => void run(() => signIn(account.route, account.name))}>Sign in</Button>
                          {runtime === 'codex' && <Button disabled={waiting} onClick={() => void run(() => signIn(account.route, account.name, true))}>Copy sign-in link</Button>}
                        </>}
                    <Button disabled={waiting} onClick={() => void check(account.route)}>Check</Button>
                    {!onUse && !account.isDefault && <Button disabled={waiting} onClick={() => void act('default', account.route)}>Use for new conversations</Button>}
                    {!onUse && <Button disabled={waiting} onClick={() => { setName(account.name); setNaming(account.route); }}>Rename</Button>}
                    {!onUse && !account.main && signedIn && <Button disabled={waiting} onClick={() => void run(async () => void (await request('cliRuntime.logout', { runtime, route: account.route })))}>Sign out</Button>}
                    {!onUse && !account.main && <Button data-tone="destructive" disabled={waiting} onClick={() => void act('remove', account.route)}>Remove</Button>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {naming === 'new' ? form('Add and sign in') : (
        <div className="settings-actions">
          <Button disabled={busy || accounts.length >= MAX_ACCOUNTS} onClick={() => { setName(''); setNaming('new'); }}>Add another account</Button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert" className="inline-error">{error}</p>}
    </section>
  );
}
