import { useEffect, useRef, useState } from 'react';
import { FolderOpen, FileCode2, GitBranch, Github, Globe, Plus, Settings2, SquareTerminal } from 'lucide-react';
import type { ToolKind } from '../../../shared/dock';
import { request } from '../state';
import { Button } from './ui';
import { useMenu, useTopLayer } from './useMenu';

export type AgentTerminal = 'codex' | 'claude-code' | 'cursor' | 'antigravity';
const AGENTS: [AgentTerminal, string][] = [
  ['codex', 'Codex CLI'],
  ['claude-code', 'Claude Code'],
  ['cursor', 'Cursor'],
  ['antigravity', 'Antigravity CLI'],
];
const NOT_INSTALLED = 'Not installed';

/** The + after the last tab: a new browser tab, a terminal, an agent's own terminal, or a panel. */
export function WorkToolMenu({
  label = 'Open a tool',
  hasWorkspace,
  full,
  newBrowser,
  newTerminal,
  agentTerminal,
  open,
}: {
  label?: string;
  hasWorkspace: boolean;
  /** No more tabs fit; panels that are already open can still be shown. */
  full: boolean;
  newBrowser: () => void;
  newTerminal: () => void;
  agentTerminal: (agent: AgentTerminal) => void;
  open: (kind: ToolKind) => void;
}) {
  const [shown, setShown] = useState(false);
  // Why an agent's terminal can't be opened; empty when it can, missing while Milo is checking.
  const [blocked, setBlocked] = useState<Partial<Record<AgentTerminal, string>>>({});
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useMenu(root, shown, () => setShown(false));
  // The row of tabs scrolls and would cut it off.
  useTopLayer(root, list, shown, () => setShown(false));
  useEffect(() => {
    if (!shown) return;
    let live = true;
    const set = (next: typeof blocked) => live && setBlocked((old) => ({ ...old, ...next }));
    // Installation only (runs `--version`); no app-server or sign-in check starts.
    void request('accounts.status', undefined)
      .then(({ accounts }) => {
        const reason = (runtime: AgentTerminal) => (accounts.find((a) => a.runtime === runtime)?.installed ? '' : NOT_INSTALLED);
        set({ codex: reason('codex'), 'claude-code': reason('claude-code'), cursor: reason('cursor') });
      })
      .catch(() => set({ codex: NOT_INSTALLED, 'claude-code': NOT_INSTALLED, cursor: NOT_INSTALLED }));
    void request('antigravity.detect', undefined)
      .then((d) => set({ antigravity: !d.installed ? NOT_INSTALLED : d.compatible ? '' : 'Needs an update' }))
      .catch(() => set({ antigravity: 'Could not be checked' }));
    return () => void (live = false);
  }, [shown]);
  const choose = (action: () => void) => () => {
    setShown(false);
    action();
  };
  const terminalReason = hasWorkspace ? '' : 'Open a folder first';
  return (
    <div className="work-tool-menu dock-add" ref={root}>
      <Button aria-label={label} title="Open a browser, terminal or another tool" aria-haspopup="menu" aria-expanded={shown} onClick={() => setShown(!shown)}>
        <Plus size={16} aria-hidden="true" />
      </Button>
      {shown && (
        <div ref={list} popover="manual" className="work-tool-list" role="menu" aria-label={label}>
          <button type="button" role="menuitem" disabled={full} onClick={choose(newBrowser)}>
            <Globe size={15} aria-hidden="true" /> New browser tab
          </button>
          <button type="button" role="menuitem" disabled={full || !hasWorkspace} onClick={choose(newTerminal)}>
            <SquareTerminal size={15} aria-hidden="true" /> New terminal {terminalReason && <small>{terminalReason}</small>}
          </button>
          <div className="work-tool-group" role="group" aria-label="Agent terminals">
            <span className="work-tool-heading" aria-hidden="true">Agent terminals</span>
            {AGENTS.map(([agent, label]) => {
              const reason = terminalReason || blocked[agent];
              return (
                <button key={agent} type="button" role="menuitem" disabled={full || reason !== ''} onClick={choose(() => agentTerminal(agent))}>
                  <SquareTerminal size={15} aria-hidden="true" /> {label} <small>{reason ?? 'Checking…'}</small>
                </button>
              );
            })}
          </div>
          <div className="work-tool-group" role="group" aria-label="Panels">
            <span className="work-tool-heading" aria-hidden="true">Panels</span>
            <button type="button" role="menuitem" onClick={choose(() => open('files'))}>
              <FolderOpen size={15} aria-hidden="true" /> Files
            </button>
            <button type="button" role="menuitem" onClick={choose(() => open('editor'))}>
              <FileCode2 size={15} aria-hidden="true" /> Editor
            </button>
            <button type="button" role="menuitem" onClick={choose(() => open('git'))}>
              <GitBranch size={15} aria-hidden="true" /> Git
            </button>
            <button type="button" role="menuitem" onClick={choose(() => open('github'))}>
              <Github size={15} aria-hidden="true" /> GitHub
            </button>
          </div>
          {Object.values(blocked).some(Boolean) && (
            <button
              type="button"
              role="menuitem"
              className="work-tool-settings"
              onClick={choose(() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models' } })))}
            >
              <Settings2 size={15} aria-hidden="true" /> Set up agents
            </button>
          )}
        </div>
      )}
    </div>
  );
}
