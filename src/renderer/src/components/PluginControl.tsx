import { useEffect, useRef, useState } from 'react';
import { Puzzle } from 'lucide-react';
import { request, useMilo } from '../state';
import { ComposerPopover } from './ComposerPopover';
import { stateLabel, type PluginState, type PluginTrust } from '../../../shared/plugins';

type Row = { id: string; name: string; state: PluginState; on: boolean; available: boolean; reason: string; tools: number; trust: PluginTrust };

/**
 * The composer's plugin control: which plugins this conversation's agent receives, switched per
 * conversation, with the runtime's real limits (when a change applies, whether isolation holds).
 */
export function PluginControl({ chatId, runtime, disabled }: { chatId: string; runtime: string; disabled?: boolean }) {
  const { attempt } = useMilo();
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ plugins: Row[]; applies: string; scope: string } | null>(null);
  const load = () =>
    void request('plugins.forChat', { chatId, runtime: runtime as never })
      .then(setData)
      .catch(() => setData({ plugins: [], applies: '', scope: '' }));
  useEffect(load, [chatId, runtime]);
  const active = (data?.plugins || []).filter((p) => p.available && p.on);
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className="composer-plugin-button"
        aria-label={`Plugins for this conversation: ${active.length} on`}
        aria-expanded={open}
        disabled={disabled}
        title="Plugins this agent can use in this conversation"
        onClick={() => {
          if (!open) load();
          setOpen(!open);
        }}
      >
        <Puzzle size={14} />
        {active.length ? active.length : ''}
      </button>
      {open && anchor.current && (
        <ComposerPopover anchor={anchor.current} close={() => setOpen(false)} title="Plugins" heading="Plugins in this conversation">
          <div className="composer-plugins">
            {!data ? (
              <p className="muted">Loading…</p>
            ) : !data.plugins.length ? (
              <p className="muted">No plugins installed. Add documentation, GitHub, browser and other tools on the Plugins page.</p>
            ) : (
              <ul aria-label="Plugins for this conversation">
                {data.plugins.map((p) => (
                  <li key={p.id}>
                    <input
                      type="checkbox"
                      aria-label={`Use ${p.name} in this conversation`}
                      checked={p.available && p.on}
                      disabled={!p.available}
                      onChange={(e) => {
                        const on = e.target.checked;
                        // Move at once; load() shows the saved state, also when saving fails.
                        setData({ ...data, plugins: data.plugins.map((row) => (row.id === p.id ? { ...row, on } : row)) });
                        void attempt(async () => void (await request('plugins.setForChat', { chatId, pluginId: p.id, on }).finally(load)));
                      }}
                    />
                    <span>
                      <strong>{p.name}</strong>
                      <small>
                        {p.available ? `${stateLabel[p.state]}${p.tools ? ` · ${p.tools} tools` : ''}` : p.reason}
                      </small>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {data && data.applies && (
              <p className="muted">
                {data.scope}. {data.applies}. Every tool that changes something asks you first.
              </p>
            )}
            <button
              type="button"
              className="hub-link"
              onClick={() => {
                setOpen(false);
                window.dispatchEvent(new CustomEvent('milo:open-plugins', { detail: { tab: data?.plugins.length ? 'installed' : 'discover' } }));
              }}
            >
              Manage plugins
            </button>
          </div>
        </ComposerPopover>
      )}
    </>
  );
}
