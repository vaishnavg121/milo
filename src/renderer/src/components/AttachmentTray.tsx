import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileArchive, FileImage, FileText, X } from 'lucide-react';
import type { Attachment } from '../../../shared/attachments';
import { request } from '../state';
import { Button, Dialog } from './ui';
export function attachmentsChanged() {
  window.dispatchEvent(new Event('milo:attachments'));
}
export async function dropped(chatId: string, files: File[]) {
  const result = await window.milo.dropAttachments(chatId, files);
  if (!result.ok) throw Error(result.error);
  attachmentsChanged();
}
export async function pasted(chatId: string, file: File) {
  if (file.type !== 'image/png') throw Error('Paste PNG images, or select an image using + Files.');
  if (file.size > 5 * 1024 * 1024) throw Error('Pasted image exceeds 5 MiB.');
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  await request('attachment.paste', { chatId, mime: 'image/png', base64: data });
  attachmentsChanged();
}
export function AttachmentTray({
  chatId,
  onChange,
  disabled = false,
}: {
  chatId: string;
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}) {
  const [items, setItems] = useState<Attachment[]>([]),
    [menu, setMenu] = useState(false),
    [error, setError] = useState(''),
    [preview, setPreview] = useState<{ item: Attachment; text?: string; image?: string } | null>(
      null,
    ),
    [archive, setArchive] = useState<Attachment | null>(null),
    [selected, setSelected] = useState<string[]>([]);
  const menuRoot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const root = menuRoot.current!;
    const trigger = root.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!;
    const entries = () => [...root.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    entries()[0]?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setMenu(false);
        trigger.focus();
      } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const items = entries(),
          index = items.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? items.length - 1
              : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[next]?.focus();
      } else if (event.key === 'Tab') setMenu(false);
    };
    const outside = (event: PointerEvent) => {
      if (!root.contains(event.target as Node)) setMenu(false);
    };
    document.addEventListener('keydown', key, true);
    document.addEventListener('pointerdown', outside);
    return () => {
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('pointerdown', outside);
    };
  }, [menu]);
  async function reload() {
    const items = await request('attachment.list', { chatId });
    setItems(items);
    onChange(items.map((a) => a.id));
  }
  useEffect(() => {
    void reload().catch((e) => setError(e.message));
    const changed = () => void reload().catch((e) => setError(e.message));
    window.addEventListener('milo:attachments', changed);
    return () => window.removeEventListener('milo:attachments', changed);
  }, [chatId]);
  async function pick(kind: 'files' | 'folder') {
    setMenu(false);
    setError('');
    try {
      await request('attachment.pick', { chatId, kind });
      await reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="attachment-tray">
      <div className="attachment-chips">
        {items.map((item) => (
          <div className="attachment-chip" key={item.id}>
            <button
              type="button"
              disabled={disabled}
              title={item.name}
              onClick={() => {
                if (item.kind === 'archive') {
                  setArchive(item);
                  setSelected([]);
                } else
                  void request('attachment.preview', { chatId, id: item.id })
                    .then((p) => setPreview({ item, ...p }))
                    .catch((e) => setError(e.message));
              }}
            >
              {item.kind === 'image' ? <FileImage size={16} aria-hidden="true" /> : item.kind === 'archive' ? <FileArchive size={16} aria-hidden="true" /> : <FileText size={16} aria-hidden="true" />}
              <span>{item.name}</span>
              <small>{item.size < 1024 * 1024 ? `${Math.max(1, Math.round(item.size / 1024))} KB` : `${(item.size / 1024 / 1024).toFixed(1)} MB`}</small>
            </button>
            <button
              type="button"
              aria-label={`Remove ${item.name}`}
              disabled={disabled}
              onClick={() =>
                void request('attachment.remove', { chatId, id: item.id }).then(reload)
              }
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
      <div className="attachment-menu-container" ref={menuRoot}>
        <Button
          type="button"
          aria-label="Add attachment"
          title="Attach files or a folder reference"
          disabled={disabled}
          aria-expanded={menu}
          aria-haspopup="menu"
          onClick={() => setMenu(!menu)}
        >
          +
        </Button>
        {menu && (
          <div className="attachment-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => void pick('files')}>
              Files, images or documents
            </button>
            <button type="button" role="menuitem" onClick={() => void pick('folder')}>
              Folder reference (names only)
            </button>
          </div>
        )}
        <small>Attachments stay local until you send.</small>
      </div>
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
      {preview &&
        createPortal(
          <Dialog title={preview.item.name} close={() => setPreview(null)}>
            {preview.image ? (
              <img className="attachment-preview" alt={preview.item.name} src={preview.image} />
            ) : (
              <pre className="attachment-text-preview">{preview.text}</pre>
            )}
          </Dialog>,
          document.body,
        )}
      {archive &&
        createPortal(
          <Dialog title={`Choose ZIP contents: ${archive.name}`} close={() => setArchive(null)}>
            <p>Only selected entries are attached. Nothing is extracted into your workspace.</p>
            <div className="zip-entries">
              {archive.entries?.map((entry) => (
                <label key={entry.name}>
                  <input
                    type="checkbox"
                    disabled={!entry.supported}
                    checked={selected.includes(entry.name)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, entry.name]
                          : selected.filter((n) => n !== entry.name),
                      )
                    }
                  />
                  {entry.name}
                  <small>
                    {entry.size} bytes{entry.supported ? '' : ' · unsupported'}
                  </small>
                </label>
              ))}
            </div>
            <Button
              type="button"
              disabled={!selected.length}
              onClick={() =>
                void request('attachment.extract', { chatId, id: archive.id, names: selected })
                  .then(() => {
                    setArchive(null);
                    void reload();
                  })
                  .catch((e) => setError(e.message))
              }
            >
              Attach selected contents
            </Button>
          </Dialog>,
          document.body,
        )}
    </div>
  );
}
