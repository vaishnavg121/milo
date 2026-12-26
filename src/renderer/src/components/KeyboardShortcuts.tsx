import { Keyboard } from 'lucide-react';
import { useState } from 'react';
import { SettingsGroup } from './SettingsControls';
const commands = [
  ['New chat', 'Ctrl N'],
  ['Search conversations and projects', 'Ctrl K'],
  ['Settings', 'Ctrl ,'],
  ['Home', 'Ctrl Shift H'],
  ['All conversations', 'Ctrl Shift L'],
  ['Full workspace', 'Ctrl Shift W'],
  ['Zoom in', 'Ctrl +'],
  ['Zoom out', 'Ctrl −'],
  ['Reset zoom', 'Ctrl 0'],
  ['Submit message or note', 'Ctrl Enter'],
  ['New line', 'Shift Enter'],
  ['Start or stop voice typing', 'Ctrl Shift M'],
  ['Save active editor file', 'Ctrl S'],
  ['Copy terminal selection', 'Ctrl Shift C'],
  ['Paste into terminal', 'Ctrl V'],
];
export function KeyboardShortcuts() {
  const [query, setQuery] = useState('');
  const items = commands.filter((c) => c.join(' ').toLowerCase().includes(query.toLowerCase()));
  return (
    <SettingsGroup
      icon={<Keyboard size={20} />}
      title="Keyboard Shortcuts"
      description="Reference for supported commands. Key bindings are fixed."
      id="keyboard-shortcuts"
    >
      <label className="shortcut-search">
        <input
          aria-label="Search keyboard shortcuts"
          placeholder="Find a command or key…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <dl className="shortcuts-list">
        {items.map(([command, key]) => (
          <div key={command}>
            <dt>{command}</dt>
            <dd>
              <kbd>{key}</kbd>
            </dd>
          </div>
        ))}
      </dl>
      {!items.length && <p className="settings-empty">No matching shortcuts.</p>}
    </SettingsGroup>
  );
}
