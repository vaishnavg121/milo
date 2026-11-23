import { useEffect, useState } from 'react';
import type { AntigravityDetection, AntigravityOperations } from '../../../shared/antigravity';
import { request } from '../state';
import { useAgent } from '../agentState';
import { Button } from './ui';
import { SettingsGroup } from './SettingsControls';
export function AntigravitySettings({ profileId }: { profileId?: string }) {
  const { workspace } = useAgent();
  const [detection, setDetection] = useState<AntigravityDetection | null>(null);
  const [inspection, setInspection] = useState<AntigravityOperations['antigravity.inspect']['output'] | null>(null);
  const [credentials, setCredentials] = useState<AntigravityOperations['antigravity.credentials']['output'] | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function refresh() { const [d,c] = await Promise.all([request('antigravity.detect', undefined), request('antigravity.credentials', profileId?{profileId}:undefined)]); setDetection({...d,apiKeyPresent:c.keyPresent}); setCredentials(c); }
  async function run(work: () => Promise<void>) { setBusy(true); setError(''); try { await work(); } catch(e) { setError((e as Error).message); } finally { setBusy(false); } }
  useEffect(() => { void run(refresh); }, [profileId]);
  async function workspaceId() { return workspace?.id || (await request('workspace.open', {}))?.activeId; }
  const connect = () => run(async () => { const id = await workspaceId(); if (id) { setInspection(await request('antigravity.inspect', {workspaceId:id,profileId})); await refresh(); } });
  const setup = (action: 'terminal' | 'key') => run(async () => { const id = await workspaceId(); if (id) await request('antigravity.setup', {workspaceId:id,action,profileId}); });
  const status = !detection ? 'Checking…' : !detection.installed ? 'Not installed' : !detection.compatible ? 'Unsupported version' : inspection?.error ? 'Error' : inspection?.authentication === 'acknowledged' ? 'Ready for model discovery' : !detection.apiKeyPresent ? 'Authentication required' : 'Installed';
  return <SettingsGroup title="Antigravity runtime" id="antigravity-management" description="Installation, runtime availability, and advanced setup tools.">
    <p role="status">{status}{detection?.version ? ` · ${detection.version}` : ''}</p>
    {detection?.path && <p style={{overflowWrap:'anywhere'}}>Executable: {detection.path}</p>}
    <p>{credentials?.keyPresent ? 'API key available to the native CLI.' : 'Configure an approved API key using the hidden prompt in Milo’s terminal.'} {credentials?.phase==='waiting' ? 'A secure terminal prompt is waiting.' : ''}</p>
    <p>Connection tests initialize ACP and read models without inference. An acknowledged key is not proof of a successful model response. Native coding remains disabled pending workspace and tool verification.</p>
    <div className="settings-actions">
      <Button disabled={busy} onClick={()=>void connect()}>Connect Antigravity</Button>
      <Button disabled={busy} onClick={()=>void setup('key')}>Configure API key in Terminal</Button>
      {credentials?.phase==='waiting' && <Button onClick={()=>void run(async()=>{await request('antigravity.setupCancel',undefined);await refresh();})}>Cancel key setup</Button>}
      <Button disabled={busy} onClick={()=>void setup('terminal')}>Open Setup Terminal</Button>
      <Button disabled={busy} onClick={()=>void connect()}>Test Connection</Button>
      <Button disabled={busy} onClick={()=>void connect()}>Refresh Models</Button>
      <Button disabled={busy} onClick={()=>void run(refresh)}>Refresh Antigravity status</Button>
      <Button disabled={busy} onClick={()=>void run(async()=>{setDetection(await request('antigravity.executable',{action:'choose'}));setInspection(null);})}>Browse for Executable</Button>
      {detection?.configuredPath && <Button disabled={busy} onClick={()=>void run(async()=>{
        await request('antigravity.executable',{action:'automatic'});setInspection(null);await refresh();
      })}>Use automatic CLI discovery</Button>}
    </div>
    {error && <p role="alert" className="inline-error">{error}</p>}
    {inspection?.error && <p role="alert">{inspection.error}</p>}
    {credentials?.phase==='error' && <p role="alert">{credentials.storageError ? 'The saved key could not be decrypted on this Windows account. Its encrypted file is preserved. Configure this connection again; no other key is substituted.' : 'The secure prompt did not complete. Start it again to retry; the previous credential is preserved.'}</p>}
    {inspection?.options.map(o=><details key={o.id}><summary>{o.name} · {o.values.length} choices</summary><ul>{o.values.map(v=><li key={v.value}>{v.name} <code>{v.value}</code></li>)}</ul></details>)}
    <details><summary>Troubleshooting details</summary><p>Use the composer’s single model button to choose the native model, mode and thinking level. Model discovery does not verify access or price for every entry. Google OAuth requires the system browser; consumer Antigravity login is not offered in Milo.</p><pre>{detection?.checks.map(c=>`${c.success?'OK':'Failed'} ${c.command}`).join('\n')}</pre><Button onClick={()=>void request('link.open',{url:'https://antigravity.google/docs/install?tab=cli'})}>Antigravity setup documentation</Button></details>
  </SettingsGroup>;
}
