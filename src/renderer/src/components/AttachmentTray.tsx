import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileArchive, FileImage, FileText, X } from 'lucide-react';
import type { Attachment } from '../../../shared/attachments';
import { request } from '../state';
import { Button, Dialog } from './ui';
import { useMenu } from './useMenu';
/** A file's icon by what it is. */
export function FileIcon({ kind }: { kind: string }) {
  const Icon = kind === 'image' ? FileImage : kind === 'archive' ? FileArchive : FileText;
  return <Icon size={16} aria-hidden="true" />;
}
export const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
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
  slot,
}: {
  chatId: string;
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  /** Where the files are shown: above the text of this message box. The + button stays with the tray. */
  slot: HTMLElement | null;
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
  useMenu(menuRoot, menu, () => setMenu(false));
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
  const chips = (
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
            <FileIcon kind={item.kind} />
            <span>{item.name}</span>
            <small>{fileSize(item.size)}</small>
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
  );
  return (
    <div className="attachment-tray">
      {slot && createPortal(chips, slot)}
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
