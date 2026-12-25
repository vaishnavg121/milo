import { useEffect, useState } from 'react';
import { request } from '../state';
import { Button } from './ui';
import { Puzzle } from 'lucide-react';
import { SettingsGroup, SettingsRow } from './SettingsControls';
import { pluginRuntimeLabel, type PluginRecord, type RuntimeSupport } from '../../../shared/plugins';

/** Settings → AI & Agents → Plugins: what is installed, per agent, with links to the Plugins page. */
export function PluginSettings() {
  const [data, setData] = useState<{ plugins: PluginRecord[]; support: RuntimeSupport[] } | null>(null);
  useEffect(() => {
    void request('plugins.list', undefined).then(setData).catch(() => setData({ plugins: [], support: [] }));
  }, []);
  const open = (tab: string) => window.dispatchEvent(new CustomEvent('milo:open-plugins', { detail: { tab } }));
  const ready = data?.plugins.filter((p) => p.enabled && p.health.state === 'ready').length || 0;
  return (
    <SettingsGroup icon={<Puzzle size={20} />} title="Plugins" id="plugin-management" description="MCP servers and tools you install once in Milo and allow per agent. Milo hands them to each agent through its own documented interface; your own agent configurations are never changed.">
      <SettingsRow title="Installed" description={data ? `${data.plugins.length} installed · ${ready} ready` : 'Reading…'}>
        <div className="settings-actions">
          <Button onClick={() => open('installed')}>Manage plugins</Button>
          <Button onClick={() => open('discover')}>Browse plugins</Button>
        </div>
      </SettingsRow>
      {data?.support.map((r) => (
        <SettingsRow
          key={r.runtime}
          title={pluginRuntimeLabel[r.runtime]}
          description={r.status === 'unsupported' ? 'Not connected to plugins in this release.' : `${data.plugins.filter((p) => p.enabled && p.runtimes[r.runtime]).length} plugin(s) allowed · ${r.applies}${r.status === 'experimental' ? ' · experimental' : ''}`}
        >
          <span className="muted">{r.status === 'supported' ? 'Supported' : r.status === 'experimental' ? 'Experimental' : 'Not available'}</span>
        </SettingsRow>
      ))}
      <SettingsRow title="Security" description="New plugins are off for every agent until you allow them. Each tool that changes something asks you first; Side Chat gets only tools you confirmed read-only. Keys are kept with Windows encryption and sent only to their server.">
        <Button variant="ghost" onClick={() => open('diagnostics')}>
          Diagnostics
        </Button>
      </SettingsRow>
    </SettingsGroup>
  );
}
