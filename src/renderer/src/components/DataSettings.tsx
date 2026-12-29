import { Database, Info, Lock, Stethoscope } from 'lucide-react';
import { useEffect, useState } from 'react';
import { request, useMilo } from '../state';
import { useAgent } from '../agentState';
import { SettingsGroup, SettingsRow } from './SettingsControls';
import { Button } from './ui';
import { bytes, STORAGE_NAMES, type StorageView } from '../../../shared/storage';
export function DataPrivacySettings() {
  const { info, attempt, notify } = useMilo();
  const [room, setRoom] = useState<StorageView | null>(null);
  useEffect(() => {
    void request('app.storage', undefined).then(setRoom).catch(() => {});
  }, []);
  return (
    <>
      <SettingsGroup
        icon={<Database size={20} />}
        title="Local data"
        description="Chats, projects, drafts and preferences live in Milo's local SQLite database."
      >
        <SettingsRow
          id="data-location"
          title="Application data location"
          description="This folder belongs to the current Milo application profile."
        >
          <code className="data-directory">{info?.dataDirectory || 'Loading…'}</code>
        </SettingsRow>
        <SettingsRow title="Open data folder" description="Inspect the folder in Windows Explorer.">
          <Button
            disabled={!info}
            onClick={() =>
              void attempt(async () => {
                await request('app.openFolder', { target: 'data' });
              })
            }
          >
            Open data folder
          </Button>
          <Button
            disabled={!info}
            onClick={() =>
              void attempt(async () => {
                await request('clipboard.write', { text: info!.dataDirectory });
                notify('Data path copied.');
              })
            }
          >
            Copy path
          </Button>
        </SettingsRow>
        <SettingsRow
          id="data-room"
          title="Room on the disk"
          description={room ? `Milo takes ${bytes(Object.values(room.parts).reduce((a, b) => a + b, 0))}.${room.free === null ? '' : ` ${bytes(room.free)} are free on this drive.`} A deleted conversation takes its files along.` : 'Milo is looking.'}
        >
          {room && (
            <dl className="data-room">
              {(Object.keys(STORAGE_NAMES) as (keyof typeof STORAGE_NAMES)[]).filter((k) => room.parts[k] > 0).map((k) => (
                <div key={k}><dt>{STORAGE_NAMES[k]}</dt><dd>{bytes(room.parts[k])}</dd></div>
              ))}
              {room.openCode > 0 && <div><dt>OpenCode’s own history (not Milo’s)</dt><dd>{bytes(room.openCode)}</dd></div>}
            </dl>
          )}
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup icon={<Lock size={20} />} title="Privacy and export" description="What leaves this computer, and how to export it.">
        <SettingsRow
          title="Local-first conversations"
          description="Conversations, notes and memory are kept on this computer. What you send goes to the service of the agent you chose, with its attachments, the context of a switch, and the lines of Milo’s memory that fit. A free service that may learn from it gets nothing of the memory, unless you opened the project to such services, and then only that project’s own notes."
        >
          <span className="settings-status">Your choice</span>
        </SettingsRow>
        <SettingsRow
          title="Memory shared between projects"
          description="An agent gets notes of another project only when you name that project or speak of your projects. Under Settings, Memory you can keep a project apart, and change or delete each line."
        >
          <span className="settings-status">Only when you ask</span>
        </SettingsRow>
        <SettingsRow
          title="Conversation export"
          description="Choose Export conversation in the menu of a conversation, and Markdown or JSON as the file type."
        >
          <span className="settings-status">Available in chats</span>
        </SettingsRow>
        <SettingsRow
          title="Provider credentials"
          description="Each agent’s own program keeps its sign-in. Keys you give to Milo are encrypted by Windows and are not in its database."
        >
          <span className="settings-status">Never in the database</span>
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
export function AdvancedSettings({ active }: { active: boolean }) {
  const { info, attempt, notify } = useMilo();
  const { state } = useAgent();
  const [report, setReport] = useState<Awaited<ReturnType<typeof readDiagnostics>> | null>(null),
    [error, setError] = useState('');
  async function readDiagnostics() {
    return request('app.diagnostics', undefined);
  }
  async function load() {
    try {
      setReport(await readDiagnostics());
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    if (active) void load();
  }, [active]);
  return (
    <>
      <SettingsGroup
        icon={<Stethoscope size={20} />}
        title="Diagnostics"
        description="Structured application events only. Prompts, credentials, raw provider responses and file contents are not logged."
        id="application-diagnostics"
      >
        <SettingsRow
          title="Application logs"
          description="The latest 100 startup and failed-operation events are retained locally."
        >
          <Button onClick={() => void load()}>Refresh diagnostics</Button>
          <Button
            disabled={!info}
            onClick={() =>
              void attempt(async () => {
                await request('app.openFolder', { target: 'logs' });
              })
            }
          >
            Open logs folder
          </Button>
        </SettingsRow>
        <SettingsRow
          title="Diagnostic information"
          description="Copies build versions, security flags and structured events. Review before sharing."
        >
          <Button
            disabled={!report || !info}
            onClick={() =>
              void attempt(async () => {
                await request('clipboard.write', {
                  text: JSON.stringify(
                    {
                      version: info!.version,
                      electron: info!.electron,
                      chromium: info!.chromium,
                      node: info!.node,
                      packaged: info!.packaged,
                      runtime: {
                        name: 'OpenCode',
                        version: state?.version || 'Unknown',
                        phase: state?.phase || 'disconnected',
                      },
                      ...report,
                    },
                    null,
                    2,
                  ),
                });
                notify('Diagnostic information copied.');
              })
            }
          >
            Copy diagnostic information
          </Button>
        </SettingsRow>
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
        <details className="application-events">
          <summary>View sanitized application logs ({report?.events.length || 0})</summary>
          {report?.events.length ? (
            <ol>
              {report.events.map((e, i) => (
                <li key={i}>
                  <time>{new Date(e.at).toLocaleString()}</time>
                  <code>{e.code}</code>
                  <span>{e.operation}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p>No events available.</p>
          )}
        </details>
      </SettingsGroup>
      <SettingsGroup icon={<Info size={20} />} title="Application information" description="Versions of Milo and its parts.">
        <div className="build-facts" tabIndex={-1}>
          {[
            ['Milo', info?.version],
            ['Electron', info?.electron],
            ['Chromium', info?.chromium],
            ['Node.js', info?.node],
          ].map(([label, value]) => (
            <span key={label}>
              {label}
              <strong>{value || 'Loading…'}</strong>
            </span>
          ))}
        </div>
        <SettingsRow
          title="Build"
          description={
            info?.packaged ? 'Packaged Windows desktop application' : 'Development build'
          }
        >
          <span className="settings-status">{info?.packaged ? 'Packaged' : 'Development'}</span>
        </SettingsRow>
        <SettingsRow title="Log location">
          <code>{info?.logsDirectory || 'Loading…'}</code>
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
