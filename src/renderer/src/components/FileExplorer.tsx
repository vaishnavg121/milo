import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileCode,
  FileJson,
  FilePlus,
  FileText,
  Folder,
  FolderPlus,
  Link2,
  Pencil,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { FileEntry } from '../../../shared/workspace';
import { request } from '../state';
import { Button, Dialog, IconButton } from './ui';

function FileIcon({ entry }: { entry: FileEntry }) {
  if (entry.kind === 'directory') return <Folder size={14} />;
  if (entry.kind === 'link') return <Link2 size={14} />;
  if (/\.json$/i.test(entry.name)) return <FileJson size={14} />;
  return /\.(tsx?|jsx?|py|c|cpp|h|java|css|html|ps1|sh)$/i.test(entry.name) ? (
    <FileCode size={14} />
  ) : (
    <FileText size={14} />
  );
}
function Directory({
  workspaceId,
  path,
  refresh,
  showIgnored,
  selected,
  select,
  open,
  depth = 0,
}: {
  workspaceId: string;
  path: string;
  refresh: number;
  showIgnored: boolean;
  selected: string;
  select: (entry: FileEntry) => void;
  open: (path: string) => void;
  depth?: number;
}) {
  const [listing, setListing] = useState<{ entries: FileEntry[]; truncated: boolean } | null>(null),
    [error, setError] = useState('');
  const [expanded, setExpanded] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    setError('');
    request('workspace.list', { workspaceId, path, showIgnored })
      .then((result) => {
        if (live) setListing(result);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [workspaceId, path, refresh, showIgnored]);
  if (error)
    return (
      <p className="explorer-error" role="alert">
        {error}
      </p>
    );
  if (!listing) return <p className="panel-help">Loading folder…</p>;
  return (
    <div
      role={depth === 0 ? 'tree' : 'group'}
      aria-label={depth === 0 ? 'Workspace files' : undefined}
    >
      {listing.entries.map((entry) => (
        <div key={entry.path}>
          <button
            role="treeitem"
            aria-selected={selected === entry.path}
            aria-expanded={entry.kind === 'directory' ? expanded.includes(entry.path) : undefined}
            className={`file-tree-row ${selected === entry.path ? 'selected' : ''}`}
            style={{ paddingLeft: 10 + depth * 12 }}
            title={
              entry.kind === 'link'
                ? 'Link/junction: open its target explicitly as a workspace'
                : entry.path
            }
            onClick={() => {
              select(entry);
              if (entry.kind === 'directory')
                setExpanded((value) =>
                  value.includes(entry.path)
                    ? value.filter((p) => p !== entry.path)
                    : [...value, entry.path],
                );
              else if (entry.kind === 'file') open(entry.path);
            }}
          >
            {entry.kind === 'directory' ? (
              expanded.includes(entry.path) ? (
                <ChevronDown size={11} />
              ) : (
                <ChevronRight size={11} />
              )
            ) : (
              <span className="tree-indent" />
            )}
            <FileIcon entry={entry} />
            <span>{entry.name}</span>
            {entry.kind === 'link' && <small>link</small>}
          </button>
          {entry.kind === 'directory' && expanded.includes(entry.path) && (
            <Directory
              workspaceId={workspaceId}
              path={entry.path}
              refresh={refresh}
              showIgnored={showIgnored}
              selected={selected}
              select={select}
              open={open}
              depth={depth + 1}
            />
          )}
        </div>
      ))}
      {listing.entries.length === 0 && <p className="panel-help">Empty folder</p>}
      {listing.truncated && (
        <p className="explorer-error">
          First 1,000 entries shown. Use a smaller workspace for this folder.
        </p>
      )}
    </div>
  );
}
export function FileExplorer({
  workspaceId,
  externalRevision = 0,
  openFile,
  mutate,
  report,
}: {
  workspaceId: string;
  openFile: (path: string) => void;
  mutate: (path: string, action: () => Promise<string | boolean>) => Promise<void>;
  externalRevision?: number;
  report: (work: () => Promise<void>) => Promise<void>;
}) {
  const [refresh, setRefresh] = useState(0),
    [showIgnored, setShowIgnored] = useState(false);
  const [selected, setSelected] = useState<FileEntry | null>(null);
  const [dialog, setDialog] = useState<'file' | 'directory' | 'rename' | null>(null),
    [name, setName] = useState(''),
    [dialogError, setDialogError] = useState('');
  const [busy, setBusy] = useState(false);
  const parent =
    selected?.kind === 'directory'
      ? selected.path
      : selected?.path.slice(0, selected.path.lastIndexOf('/') + 1).replace(/\/$/, '') || '';
  async function submit() {
    setBusy(true);
    setDialogError('');
    try {
      if (dialog === 'rename' && selected)
        await mutate(selected.path, () =>
          request('workspace.rename', { workspaceId, path: selected.path, name }),
        );
      else if (dialog === 'file' || dialog === 'directory') {
        const created = await request('workspace.create', {
          workspaceId,
          parent,
          name,
          kind: dialog,
        });
        if (dialog === 'file') openFile(created);
      }
      setRefresh((r) => r + 1);
      setDialog(null);
      setSelected(null);
    } catch (e) {
      setDialogError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="explorer-actions">
        <IconButton
          label="New file"
          onClick={() => {
            setName('');
            setDialogError('');
            setDialog('file');
          }}
        >
          <FilePlus size={13} />
        </IconButton>
        <IconButton
          label="New folder"
          onClick={() => {
            setName('');
            setDialogError('');
            setDialog('directory');
          }}
        >
          <FolderPlus size={13} />
        </IconButton>
        <IconButton
          label="Rename selected"
          disabled={!selected || selected.kind === 'link'}
          onClick={() => {
            setName(selected!.name);
            setDialogError('');
            setDialog('rename');
          }}
        >
          <Pencil size={13} />
        </IconButton>
        <IconButton
          label="Delete selected"
          disabled={!selected || selected.kind === 'link'}
          onClick={() =>
            void report(async () => {
              await mutate(selected!.path, () =>
                request('workspace.delete', { workspaceId, path: selected!.path }),
              );
              setRefresh((r) => r + 1);
              setSelected(null);
            })
          }
        >
          <Trash2 size={13} />
        </IconButton>
        <IconButton label="Refresh explorer" onClick={() => setRefresh((r) => r + 1)}>
          <RefreshCw size={13} />
        </IconButton>
      </div>
      <label className="ignored-toggle">
        <input
          type="checkbox"
          checked={showIgnored}
          onChange={(e) => setShowIgnored(e.target.checked)}
        />{' '}
        Show generated / Git folders
      </label>
      <div className="file-tree-scroll">
        <Directory
          workspaceId={workspaceId}
          path=""
          refresh={refresh + externalRevision}
          showIgnored={showIgnored}
          selected={selected?.path || ''}
          select={setSelected}
          open={openFile}
        />
      </div>
      <div className="explorer-location" title={parent || 'Workspace root'}>
        Create in: {parent || 'workspace root'}
      </div>
      {dialog && (
        <Dialog
          title={dialog === 'rename' ? 'Rename item' : `New ${dialog}`}
          close={() => {
            if (!busy) setDialog(null);
          }}
        >
          <form
            className="dialog-form"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <label>
              Name
              <input
                autoFocus
                aria-label="File or folder name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={255}
                required
              />
            </label>
            <p className="studio-help">
              {dialog === 'rename' ? selected?.path : `Inside ${parent || 'workspace root'}`}
            </p>
            {dialogError && (
              <p className="inline-error" role="alert">
                {dialogError}
              </p>
            )}
            <div className="dialog-actions">
              <Button type="button" disabled={busy} onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button variant="primary" disabled={busy || !name.trim()}>
                {dialog === 'rename' ? 'Rename' : 'Create'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
