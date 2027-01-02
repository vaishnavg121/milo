import { useEffect, useState } from 'react';
import type { BrainFolder, FoundVault, ObsidianView } from '../../../shared/brain';
import { request } from '../state';
import { Button, Dialog } from './ui';

type Step = 'start' | 'vault' | 'folders' | 'plugin' | 'done';
const STEPS: Step[] = ['start', 'vault', 'folders', 'plugin', 'done'];
const TITLE: Record<Step, string> = { start: 'See your Obsidian in Milo', vault: 'Which vault?', folders: 'What should the picture show?', plugin: 'Milo’s plugin for Obsidian', done: 'Your second brain is ready' };
const count = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'note' : 'notes'}`;
const day = (at: string) => new Date(at).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });

/** Connects the user's Obsidian vault in a few steps. Nothing in the vault is changed by it. */
export function ConnectObsidian({ from, close }: { from: 'start' | 'folders'; close: () => void }) {
  const [step, setStep] = useState<Step>(from);
  const [vaults, setVaults] = useState<FoundVault[] | null>(null);
  const [vault, setVault] = useState('');
  const [folders, setFolders] = useState<BrainFolder[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const act = (work: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    void work().catch((e: Error) => setError(e.message)).finally(() => setBusy(false));
  };
  useEffect(() => {
    if (step === 'vault')
      act(async () => {
        const found = await request('brain.vaults', undefined);
        setVaults(found);
        setVault(found[0]?.path || '');
      });
    if (step === 'folders')
      act(async () => {
        const all = await request('brain.folders', undefined);
        // Nothing was chosen so far: then everything is offered as on, and the user takes away.
        setFolders(all.some((f) => f.on) ? all : all.map((f) => ({ ...f, on: true })));
      });
  }, [step]);
  const choose = (path?: string) =>
    act(async () => {
      const before = (await request('vault.view', undefined)).folder;
      const { folder } = await request('vault.choose', path ? { path } : undefined);
      // The window for a folder was closed again: the user stays here.
      if (folder && (path || folder !== before)) setStep('folders');
    });
  const on = folders?.filter((f) => f.on) || [];
  return (
    <Dialog title={TITLE[step]} close={close} className="connect-obsidian">
      <small className="muted">Step {STEPS.indexOf(step) + 1} of {STEPS.length}</small>
      {step === 'start' && <p>Milo reads the notes on this computer and draws them. Nothing is uploaded, and no note is changed.</p>}
      {step === 'vault' && (
        <>
          <p role="status">{!vaults ? 'Looking for your vaults…' : vaults.length ? 'Obsidian knows these on this computer.' : 'Milo found no vault by itself. Choose the folder that you open in Obsidian.'}</p>
          <div className="connect-list" role="radiogroup" aria-label="Vaults">
            {vaults?.map((v) => (
              <label key={v.path} className="connect-vault" title={v.path}>
                <input type="radio" name="vault" checked={vault === v.path} onChange={() => setVault(v.path)} />
                <span><strong>{v.name}</strong><small>{count(v.notes)}{v.changed && `, changed on ${day(v.changed)}`}</small></span>
              </label>
            ))}
          </div>
        </>
      )}
      {step === 'folders' && (
        <>
          <p>Only you see this picture. What agents may use is a separate choice in Settings, Memory, Your vault.</p>
          <div className="connect-list">
            {!folders && !error && <p role="status" className="muted">Looking at your folders…</p>}
            {folders && !folders.length && <p className="muted">There are no notes in this vault yet.</p>}
            {folders?.map((f) => (
              <label key={f.path} className="brain-switch">
                <span>{f.path || 'Notes outside of folders'}</span>
                <small>{count(f.notes)}</small>
                <input type="checkbox" role="switch" aria-label={f.path || 'Notes outside of folders'} checked={f.on} onChange={(e) => setFolders(folders.map((o) => (o === f ? { ...f, on: e.target.checked } : o)))} />
              </label>
            ))}
          </div>
        </>
      )}
      {step === 'plugin' && <PluginStep next={() => setStep('done')} fail={setError} />}
      {step === 'done' && <p>The first reading takes a moment. After that, notes you change in Obsidian come by themselves.</p>}
      {error && <p className="inline-error" role="alert">{error}</p>}
      {step !== 'plugin' && <div className="dialog-actions">
        {step === 'start' && <Button variant="primary" onClick={() => setStep('vault')}>Connect</Button>}
        {step === 'vault' && (
          <>
            <Button disabled={busy} onClick={() => choose()}>Another folder</Button>
            {vault && <Button variant="primary" disabled={busy} onClick={() => choose(vault)}>Next</Button>}
          </>
        )}
        {step === 'folders' && from === 'folders' && <Button disabled={busy} onClick={() => setStep('vault')}>Another vault</Button>}
        {step === 'folders' && <Button variant="primary" disabled={busy || !on.length} onClick={() => act(async () => (await request('brain.show', { folders: on.map((f) => f.path) }), setStep('plugin')))}>Next</Button>}
        {step === 'done' && <Button variant="primary" onClick={() => (close(), window.dispatchEvent(new CustomEvent('milo:go', { detail: { page: 'brain' } })))}>See my second brain</Button>}
      </div>}
    </Dialog>
  );
}

/** The plugin is a choice of its own. It shows by itself when Obsidian has answered. */
function PluginStep({ next, fail }: { next: () => void; fail: (why: string) => void }) {
  const [view, setView] = useState<ObsidianView | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = (what: 'look' | 'add' | 'pair' | 'remove') => request('brain.plugin', { do: what }).then(setView, (e: Error) => fail(e.message));
  const press = (what: 'add' | 'pair' | 'remove') => (setBusy(true), fail(''), void ask(what).finally(() => setBusy(false)));
  useEffect(() => {
    void ask('look');
    return window.milo?.onPush?.((p) => p.type === 'brain' && void ask('look'));
  }, []);
  if (!view) return <p role="status" className="muted">Looking at your vault…</p>;
  const old = view.added && view.added !== view.newest;
  return (
    <>
      {view.connected ? (
        <p role="status"><strong>Obsidian is connected.</strong> Right-click a note there: you can show it in your second brain, ask Milo about it, or hide it from agents.</p>
      ) : view.code ? (
        <p role="status">Obsidian asks whether to connect. Compare the code there:<strong className="connect-code">{view.code.slice(0, 2)} {view.code.slice(2)}</strong></p>
      ) : view.added ? (
        <ol className="connect-how">
          <li>In Obsidian, open Settings, then Community plugins. If it asks, turn community plugins on.</li>
          <li>Press the reload button beside “Installed plugins”, and switch on <strong>Milo</strong>.</li>
          <li>{view.waiting ? 'Obsidian then shows a code. Milo waits for it here.' : 'Press “Connect” here. Obsidian then shows a code.'}</li>
        </ol>
      ) : (
        <>
          <p>With it you can go from a note to its place in the picture, ask Milo about a note, and changes show here at once. It talks only to Milo on this computer.</p>
          <p className="muted">Milo puts two files into the folder “.obsidian/plugins/milo” of your vault and changes nothing else. You switch it on in Obsidian.</p>
        </>
      )}
      <div className="dialog-actions">
        {view.added && <Button disabled={busy} onClick={() => press('remove')}>Remove the plugin</Button>}
        {!view.connected && <Button onClick={next}>{view.added ? 'Later' : 'Skip'}</Button>}
        {(!view.added || old) && <Button variant={view.connected ? undefined : 'primary'} disabled={busy} onClick={() => press('add')}>{old ? 'Update the plugin' : 'Add to Obsidian'}</Button>}
        {view.added && !old && !view.connected && !view.waiting && <Button variant="primary" disabled={busy} onClick={() => press('pair')}>Connect</Button>}
        {view.connected && <Button variant="primary" onClick={next}>Next</Button>}
      </div>
    </>
  );
}
