import type { ConnectionView } from '../../../shared/connections';
import { useEffect, useState } from 'react';
import type {
  AcpOption,
  AntigravityDetection,
  AntigravityState,
  CodingRuntime,
} from '../../../shared/antigravity';
import { request } from '../state';
import { useAgent } from '../agentState';
export type RuntimeControl = {
  runtime: CodingRuntime;
  chatId: string;
  setup?:()=>void;
  select: (runtime: CodingRuntime) => Promise<void>;
  state?: AntigravityState | null;
};
export function AntigravityPicker({
  control,
  option,
  openOption,
  close,
}: {
  control: RuntimeControl;
  option: string | null;
  openOption: (id: string | null, name?: string) => void;
  close: () => void;
}) {
  const { workspace } = useAgent();
  const [profiles,setProfiles]=useState<ConnectionView[]>([]),[profileId,setProfileId]=useState(''),[chooseConnection,setChooseConnection]=useState(false);
  const [detection, setDetection] = useState<AntigravityDetection | null>(
    control.state?.detection || null,
  );
  const [state, setState] = useState<AntigravityState | null>(control.state || null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [query, setQuery] = useState('');
  const active = control.runtime === 'antigravity';
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  async function check() {
    const [detected,connections,currentId]=await Promise.all([request('antigravity.detect',undefined),request('connections.list',undefined),request('connections.current',{chatId:control.chatId})]);setProfiles(connections);setProfileId(currentId);
    setDetection(detected);
    if (active && workspace)
      setState(
        await request('antigravity.state', { workspaceId: workspace.id, chatId: control.chatId }),
      );
  }
  useEffect(() => {
    void run(check);
  }, [control.chatId, active, workspace?.id]);
  useEffect(() => {
    setQuery('');
  }, [option]);
  const options = state?.options || [];
  const selected = options.find((o) => o.id === option);
  const valueName = (o: AcpOption) =>
    o.values.find((v) => v.value === (values[o.id] ?? o.currentValue))?.name || 'Unavailable';
  const setup = () =>
    void request('link.open', { url: 'https://antigravity.google/docs/install?tab=cli' });
  const keys = (e: React.KeyboardEvent<HTMLElement>) => {
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    const nodes = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    if (!nodes.length) return;
    e.preventDefault();
    const i = nodes.indexOf(document.activeElement as HTMLButtonElement);
    nodes[
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? nodes.length - 1
          : (i + (e.key === 'ArrowUp' ? nodes.length - 1 : 1)) % nodes.length
    ]?.focus();
  };
  return (
    <div className="antigravity-selection">
      {error && (
        <p role="alert" className="inline-error">
          {error}
        </p>
      )}
      {chooseConnection ? <><p>This conversation keeps its connection once a native session is bound. Use a new chat or reviewed handoff to change identity.</p><div className="selection-options provider-options">{profiles.map(p=><button type="button" key={p.id} aria-pressed={p.id===profileId} onClick={()=>void run(async()=>{await request('connections.bind',{chatId:control.chatId,profileId:p.id});setProfileId(p.id);setState(null);setChooseConnection(false);await check();})}><span className="provider-title">{p.name}</span><small>{p.keyPresent?'API key available':'Key required'} · {p.verifiedAt?'Metadata checked':'Not verified'}</small></button>)}</div><button type="button" onClick={()=>setChooseConnection(false)}>Back to Antigravity</button></> : selected ? (
        <>
          <input
            className="picker-search-input"
            aria-label={`Search ${selected.name}`}
            placeholder={`Search ${selected.name.toLowerCase()}…`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) {
                e.stopPropagation();
                setQuery('');
              }
              if (e.key === 'ArrowDown' || e.key === 'Enter') {
                const next = e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
                  '.selection-options button',
                );
                if (next) {
                  e.preventDefault();
                  e.key === 'Enter' ? next.click() : next.focus();
                }
              }
            }}
            autoFocus
          />
          <div className="selection-options provider-options" onKeyDown={keys}>
            {selected.values
              .filter((v) => `${v.name} ${v.value}`.toLowerCase().includes(query.toLowerCase()))
              .map((v) => (
                <button
                  key={v.value}
                  type="button"
                  aria-pressed={(values[selected.id] ?? selected.currentValue) === v.value}
                  onClick={() => {
                    setValues((old) => ({ ...old, [selected.id]: v.value }));
                    openOption(null);
                  }}
                >
                  <span className="provider-title">{v.name}</span>
                </button>
              ))}
          </div>
        </>
      ) : (
        <>
          <p role="status">
            {!detection
              ? 'Checking installation…'
              : !detection.installed
                ? 'Not installed'
                : !detection.compatible
                  ? 'Update required'
                  : state?.phase === 'connected'
                    ? 'Connected'
                    : state?.phase === 'setup-required'
                      ? 'Setup required'
                      : 'Not connected'}
            {detection?.version ? ` · ${detection.version}` : ''}
          </p>
          {detection?.path && (
            <small style={{ display: 'block', overflowWrap: 'anywhere' }}>
              CLI: {detection.path}
            </small>
          )}
          <button type="button" onClick={()=>setChooseConnection(true)}>Connection · {profiles.find(p=>p.id===profileId)?.name||'Existing Gemini API connection'}</button>
          {control.setup&&<button type="button" onClick={()=>{close();control.setup?.();}}>Set up or manage connections</button>}
          <p>Gemini API-key access only. Consumer Google sign-in is disabled in Milo.</p>
          {detection?.apiKeyPresent === false && (
            <p>
              Start Milo with GEMINI_API_KEY available in its environment. Keep the key out of chats
              and project files.
            </p>
          )}
          {detection && (!detection.installed || !detection.compatible) && <p>{detection.error}</p>}
          {state?.error && <p role="alert">{state.error}</p>}
          {active && state?.phase === 'connected' && (
            <div className="selection-options provider-options" onKeyDown={keys}>
              {options.map((o) => (
                <button
                  type="button"
                  key={o.id}
                  disabled={busy}
                  onClick={() => openOption(o.id, o.name)}
                >
                  <span className="provider-title">{o.name}</span>
                  <small>{valueName(o)}</small>
                </button>
              ))}
              {!options.length && <p>This session exposes no model or thinking selectors.</p>}
            </div>
          )}
          <div className="selection-options" onKeyDown={keys}>
            {!active && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await control.select('antigravity');
                    close();
                  })
                }
              >
                Use Antigravity
              </button>
            )}
            {active && detection?.compatible && (
              <button
                type="button"
                disabled={
                  busy ||
                  (!profiles.find(p=>p.id===profileId)?.keyPresent && detection.apiKeyPresent===false) ||
                  detection.isolationSupported === false
                }
                onClick={() =>
                  void run(async () => {
                    let workspaceId = workspace?.id;
                    if (!workspaceId)
                      workspaceId = (await request('workspace.open', {}))?.activeId || undefined;
                    if (workspaceId)
                      setState(
                        await request('antigravity.connect', {
                          workspaceId,
                          chatId: control.chatId,
                        }),
                      );
                  })
                }
              >
                {state?.sessionId ? 'Resume Antigravity session' : 'Connect Antigravity'}
              </button>
            )}
            {active &&
              state?.phase === 'setup-required' &&
              state.authMethods
                .filter((m) => m.id === 'gemini-api-key')
                .map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    disabled={busy || !workspace}
                    onClick={() =>
                      void run(async () => {
                        setState(
                          await request('antigravity.authenticate', {
                            workspaceId: workspace!.id,
                            chatId: control.chatId,
                            methodId: m.id,
                          }),
                        );
                      })
                    }
                  >
                    {m.name}
                  </button>
                ))}
            <button type="button" disabled={busy} onClick={() => void run(check)}>
              Check installation again
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  setDetection(await request('antigravity.executable', { action: 'choose' }));
                  setState(null);
                  setValues({});
                })
              }
            >
              Choose CLI executable…
            </button>
            {detection?.configuredPath && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    setDetection(await request('antigravity.executable', { action: 'automatic' }));
                    setState(null);
                    setValues({});
                  })
                }
              >
                Use automatic CLI discovery
              </button>
            )}
            <button type="button" onClick={setup}>
              Official setup guide
            </button>
            <button
              type="button"
              onClick={() =>
                void request('link.open', { url: 'https://antigravity.google/docs/faq' })
              }
            >
              Account compatibility guidance
            </button>
            {Object.keys(values).length > 0 && (
              <button
                type="button"
                disabled={busy || !workspace}
                onClick={() =>
                  void run(async () => {
                    setState(
                      await request('antigravity.configure', {
                        workspaceId: workspace!.id,
                        chatId: control.chatId,
                        values,
                      }),
                    );
                    close();
                  })
                }
              >
                Apply selection
              </button>
            )}
          </div>
          {active && detection?.compatible && (
            <p className="muted">
              Model discovery is available. Agent execution isn’t available yet.
            </p>
          )}
        </>
      )}
    </div>
  );
}
