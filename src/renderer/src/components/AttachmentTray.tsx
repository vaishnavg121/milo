import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { File as FileOther, FileArchive, FileImage, FileText, KeyRound, X, Plus } from 'lucide-react';
import type { Attachment } from '../../../shared/attachments';
import { onPhone } from '../device';
import { request } from '../state';
import { Button, Dialog } from './ui';
import { useMenu } from './useMenu';
/** A file's icon by what it is. */
export function FileIcon({ kind }: { kind: string }) {
  const Icon = kind === 'image' ? FileImage : kind === 'archive' ? FileArchive : kind === 'file' ? FileOther : FileText;
  return <Icon size={16} aria-hidden="true" />;
}
export const fileSize = (bytes: number) => (!bytes ? '0 KB' : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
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
/** The message box of that conversation says why a file was not taken. */
const refused = (chatId: string) => (x: Error) => void window.dispatchEvent(new CustomEvent('milo:refused', { detail: { chatId, why: x.message } }));
/** Text dragged into the message box is for the box itself. */
const isTextDrop = (e: React.DragEvent) => !e.dataTransfer.types.includes('Files') && (e.target as Element).matches('textarea, input');
/** A place where files can be dropped and pasted. */
export const takesFiles = (chatId: string) => ({
  onDragOver: (e: React.DragEvent) => {
    if (!isTextDrop(e)) e.preventDefault();
  },
  onDrop: (e: React.DragEvent) => {
    if (isTextDrop(e)) return;
    e.preventDefault();
    e.stopPropagation();
    void dropped(chatId, Array.from(e.dataTransfer.files)).catch(refused(chatId));
  },
  onPaste: (e: React.ClipboardEvent) => {
    const files = pastedFiles(e.clipboardData);
    if (!files.length) return;
    e.preventDefault();
    e.stopPropagation();
    void pasted(chatId, files).catch(refused(chatId));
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
    [secret, setSecret] = useState<Attachment | null>(null),
    [selected, setSelected] = useState<string[]>([]);
  const clearing = useRef(0);
  const menuRoot = useRef<HTMLDivElement>(null);
  useMenu(menuRoot, menu, () => setMenu(false));
  /** Says why, long enough to read it. */
  const failed = (why: string) => {
    clearTimeout(clearing.current);
    setError(why);
    clearing.current = window.setTimeout(() => setError(''), Math.max(12_000, why.length * 80));
  };
  async function reload() {
    const items = await request('attachment.list', { chatId });
    setItems(items);
    onChange(items.map((a) => a.id));
  }
  useEffect(() => {
    setError('');
    void reload().catch((e) => failed(e.message));
    const changed = () => void reload().catch((e) => failed(e.message));
    const now = () => {
      setBusy(reading > 0);
      if (reading > 0) setError('');
    };
    const no = (e: Event) => {
      const { detail } = e as CustomEvent<{ chatId: string; why: string }>;
      if (detail.chatId === chatId) failed(detail.why);
    };
    window.addEventListener('milo:refused', no);
    window.addEventListener('milo:attachments', changed);
    window.addEventListener('milo:reading', now);
    return () => {
      clearTimeout(clearing.current);
      window.removeEventListener('milo:refused', no);
      window.removeEventListener('milo:attachments', changed);
      window.removeEventListener('milo:reading', now);
    };
  }, [chatId]);
  async function pick(kind: 'files' | 'folder' | 'picture') {
    setMenu(false);
    setError('');
    try {
      await taking(() => request('attachment.pick', { chatId, kind }));
    } catch (e) {
      failed((e as Error).message);
    }
  }
  const chips = (
    <div className="attachment-chips">
      {items.map((item) => (
        <div className={`attachment-chip${item.secret === 'ask' ? ' is-secret' : ''}`} key={item.id}>
          <button
            type="button"
            disabled={disabled}
            title={[item.name, item.secret === 'ask' ? 'usually holds passwords or keys: click to say whether the agent may read it' : item.about].filter(Boolean).join(', ')}
            onClick={() => {
              if (item.secret === 'ask') setSecret(item);
              else if (item.kind === 'archive') {
                setArchive(item);
                setSelected([]);
              } else
                void request('attachment.preview', { chatId, id: item.id })
                  .then((p) => setPreview({ item, ...p }))
                  .catch((e) => failed(e.message));
            }}
          >
            {item.secret === 'ask' ? <KeyRound size={16} aria-hidden="true" /> : <FileIcon kind={item.kind} />}
            <span>{item.name}</span>
            <small>{item.secret === 'ask' ? 'Needs your yes' : fileSize(item.size)}</small>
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
          {onPhone ? 'Sending and reading your files…' : 'Reading your files…'}
        </p>
      )}
    </div>
  );
  return (
    <div className="attachment-tray">
      {slot &&
        createPortal(
          <>
            {error && (
              <p className="inline-error attachment-refused" role="alert">
                {error}
              </p>
            )}
            {chips}
          </>,
          slot,
        )}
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
          <Plus size={22} aria-hidden="true" />
        </Button>
        {menu && (
          <div className="attachment-menu" role="menu">
            {onPhone && (
              <button type="button" role="menuitem" onClick={() => void pick('picture')}>
                Photo or picture
              </button>
            )}
            <button type="button" role="menuitem" onClick={() => void pick('files')}>
              Files of any type
            </button>
            {!onPhone && (
              <button type="button" role="menuitem" onClick={() => void pick('folder')}>
                Folder reference (names only)
              </button>
            )}
          </div>
        )}
        {!onPhone && <small>Attachments stay local until you send.</small>}
      </div>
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
      {secret &&
        createPortal(
          <Dialog title={secret.name} close={() => setSecret(null)}>
            <p className="attachment-secret">This file usually holds passwords or keys. If you allow it, the agents of this conversation can read what is in it, and it goes to the companies that run them with your message.</p>
            <div className="dialog-actions">
              <Button
                type="button"
                onClick={() => void request('attachment.remove', { chatId, id: secret.id }).then(() => (setSecret(null), reload())).catch((e) => failed(e.message))}
              >
                Take it out
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => void request('attachment.allow', { chatId, id: secret.id }).then(() => (setSecret(null), reload())).catch((e) => failed(e.message))}
              >
                Let the agent read it
              </Button>
            </div>
          </Dialog>,
          document.body,
        )}
      {archive &&
        createPortal(
          <Dialog title={`Choose ZIP contents: ${archive.name}`} close={() => setArchive(null)}>
            <p>Without a choice, the agent gets the whole ZIP file and the names in it. Choose files here to give it only those, which Milo then reads for it. Nothing is unpacked into your project.</p>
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
                    {fileSize(entry.size)}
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
                  .catch((e) => failed(e.message))
              }
            >
              Attach only these
            </Button>
          </Dialog>,
          document.body,
        )}
    </div>
  );
}
