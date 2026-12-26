import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { File as FileOther, FileArchive, FileImage, FileText, X } from 'lucide-react';
import type { Attachment } from '../../../shared/attachments';
import { request } from '../state';
import { Button, Dialog } from './ui';
import { useMenu } from './useMenu';
/** A file's icon by what it is. */
export function FileIcon({ kind }: { kind: string }) {
  const Icon = kind === 'image' ? FileImage : kind === 'archive' ? FileArchive : kind === 'file' ? FileOther : FileText;
  return <Icon size={16} aria-hidden="true" />;
}
export const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
export function attachmentsChanged() {
  window.dispatchEvent(new Event('milo:attachments'));
}
/** Files that Milo is taking in and reading right now. */
let reading = 0;
async function taking(work: () => Promise<unknown>) {
  reading++;
  window.dispatchEvent(new Event('milo:reading'));
  try {
    await work();
  } finally {
    reading--;
    window.dispatchEvent(new Event('milo:reading'));
    // Some of them can be there even when another one was refused.
    attachmentsChanged();
  }
}
export const dropped = (chatId: string, files: File[]) =>
  taking(async () => {
    if (!files.length) return;
    const result = await window.milo.dropAttachments(chatId, files);
    if (!result.ok) throw Error(result.error);
  });
/** Files in the clipboard. Text that was copied together with a picture of itself, as Excel does, is pasted as text. */
export function pastedFiles(data: DataTransfer): File[] {
  const files = Array.from(data.files);
  return files.every((f) => f.name === 'image.png') && data.getData('text/plain').trim() ? [] : files;
}
export async function pasted(chatId: string, files: File[]) {
  // A picture that was only copied, such as a screenshot, has no file on the computer.
  const copied = files.filter((f) => f.name === 'image.png' && f.type === 'image/png');
  const others = files.filter((f) => !copied.includes(f));
  if (others.length) await dropped(chatId, others);
  for (const file of copied)
    await taking(async () => {
      if (file.size > 20 * 1024 * 1024) throw Error('This picture is larger than 20 MiB. Save it as a file and attach that.');
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await request('attachment.paste', { chatId, mime: 'image/png', base64: data });
    });
}
/** A place where files can be dropped and pasted. */
export const takesFiles = (chatId: string, failed: (why: string) => void) => ({
  onDragOver: (e: React.DragEvent) => e.preventDefault(),
  onDrop: (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void dropped(chatId, Array.from(e.dataTransfer.files)).catch((x: Error) => failed(x.message));
  },
  onPaste: (e: React.ClipboardEvent) => {
    const files = pastedFiles(e.clipboardData);
    if (!files.length) return;
    e.preventDefault();
    e.stopPropagation();
    void pasted(chatId, files).catch((x: Error) => failed(x.message));
  },
});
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
    [busy, setBusy] = useState(reading > 0),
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
    const now = () => setBusy(reading > 0);
    window.addEventListener('milo:attachments', changed);
    window.addEventListener('milo:reading', now);
    return () => {
      window.removeEventListener('milo:attachments', changed);
      window.removeEventListener('milo:reading', now);
    };
  }, [chatId]);
  async function pick(kind: 'files' | 'folder') {
    setMenu(false);
    setError('');
    try {
      await taking(() => request('attachment.pick', { chatId, kind }));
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
            title={[item.name, item.about].filter(Boolean).join(', ')}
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
      {busy && (
        <p className="attachment-reading" role="status">
          Reading your files…
        </p>
      )}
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
          <Dialog title={[preview.item.name, preview.item.about].filter(Boolean).join(' · ')} close={() => setPreview(null)}>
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
