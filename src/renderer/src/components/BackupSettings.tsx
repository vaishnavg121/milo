import { ArchiveRestore } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PASSWORD_LEAST, type BackupAbout, type BackupState } from '../../../shared/backup';
import { bytes } from '../../../shared/storage';
import { request, useMilo } from '../state';
import { SettingsGroup, SettingsRow } from './SettingsControls';
import { Button } from './ui';

const when = (at: string) => new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
/** A copy of everything in Milo in one file, and the way back from it. */
export function BackupSettings() {
  const { notify } = useMilo();
  const [state, setState] = useState<BackupState | null>(null);
  const [password, setPassword] = useState('');
  const [copy, setCopy] = useState<BackupAbout | null>(null);
  const [opens, setOpens] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const load = () => void request('app.backup.state', undefined).then(setState).catch(() => {});
  useEffect(load, []);
  const run = async (what: string, work: () => Promise<void>) => {
    setBusy(what);
    setError('');
    try { await work(); } catch (e) { setError((e as Error).message); } finally { setBusy(''); }
  };
  const short = password.length > 0 && password.length < PASSWORD_LEAST;
  return (
    <SettingsGroup icon={<ArchiveRestore size={20} />} title="Copy and restore" id="backup" description="Keep everything in Milo in one file, and bring it back here or on another computer.">
      <SettingsRow
        id="backup-make"
        title="Save a copy"
        description={`Your conversations, settings, facts, attached files and skills. Not in it: keys and sign-ins, downloaded models, and the folders of your projects.${state?.last ? ` The last copy is from ${when(state.last.at)}.` : ' There is no copy yet.'}`}
      >
        <div className="backup-form">
          <input type="password" autoComplete="new-password" spellCheck={false} aria-label="Password for the copy, if you want one" placeholder="Password, if you want one" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button disabled={Boolean(busy) || short} onClick={() => void run('make', async () => {
            const made = await request('app.backup.make', { password });
            if (!made) return;
            setPassword('');
            load();
            notify(`Your copy is ready: ${made.conversations} ${made.conversations === 1 ? 'conversation' : 'conversations'}.`);
          })}>{busy === 'make' ? 'Saving…' : 'Save a copy…'}</Button>
          <small>{short ? `Use at least ${PASSWORD_LEAST} characters.` : password ? 'Nobody can open the copy without it, not even Milo. Write it down.' : 'Without a password, anybody who has the file can read your chats.'}</small>
        </div>
      </SettingsRow>
      <SettingsRow id="backup-restore" title="Bring a copy back" description="It takes the place of everything in Milo now. What is here now is put aside first, so you can return to it.">
        <div className="backup-form">
          <Button disabled={Boolean(busy)} onClick={() => void run('choose', async () => {
            const about = await request('app.backup.choose', undefined);
            if (!about) return;
            setOpens('');
            setCopy(about);
          })}>{copy ? 'Choose another…' : 'Choose a copy…'}</Button>
          {copy && (
            <>
              <p>From {when(copy.at)}, Milo {copy.version}: {copy.conversations} {copy.conversations === 1 ? 'conversation' : 'conversations'}, {bytes(copy.bytes)}.</p>
              {copy.locked && <input type="password" autoComplete="off" spellCheck={false} aria-label="Password of the copy" placeholder="Password of the copy" value={opens} onChange={(e) => setOpens(e.target.value)} />}
              <Button disabled={Boolean(busy) || (copy.locked && !opens)} onClick={() => void run('restore', async () => {
                if (await request('app.backup.restore', { password: opens })) setBusy('');
              })}>{busy === 'restore' ? 'Checking the copy…' : 'Bring it back…'}</Button>
            </>
          )}
        </div>
      </SettingsRow>
      {state?.before && (
        <SettingsRow id="backup-before" title="Return to what was here before" description={`You brought a copy back on ${when(state.before)}. What was here until then is still there, until you bring back another one.`}>
          <Button disabled={Boolean(busy)} onClick={() => void run('undo', async () => { await request('app.backup.undo', undefined); })}>Return to it…</Button>
        </SettingsRow>
      )}
      {error && <p className="inline-error" role="alert">{error}</p>}
    </SettingsGroup>
  );
}
