import { useCallback, useEffect, useRef, useState } from 'react';
import type { FileDocument, Workspace, WorkspaceState } from '../../shared/workspace';
import { request } from './state';
export type BufferFile = FileDocument & { value: string; external?: string | null; reset?: number };
export function useWorkspaceBuffers(externalWorkspace: Workspace | null = null) {
  const [state, setState] = useState<WorkspaceState>({
    recent: [],
    activeId: null,
    tabs: [],
    activeFile: null,
  });
  const [files, setFiles] = useState<BufferFile[]>([]),
    [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState(''),
    [ready, setReady] = useState(false),
    [pending, setPending] = useState(0);
  const busy = pending > 0;
  const setBusy = (on: boolean) => setPending((n) => n + (on ? 1 : -1));
  /** Files whose unsaved text Milo found again after it was ended in the middle. */
  const [broughtBack, setBroughtBack] = useState<string[]>([]);
  const saving = useRef<Promise<void>>(Promise.resolve());
  const [comparison, setComparison] = useState<{ path: string; disk: FileDocument | null } | null>(
    null,
  );
  const current = useRef({ state, files, active });
  current.current = { state, files, active };
  const operation = useCallback(async (work: () => Promise<void>) => {
    setError('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  /** Work Milo starts by itself: it reports a failure but never clears an error you have not read. */
  const background = useCallback(async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    const activeWorkspace = current.current.state.recent.find(
      (w) => w.id === current.current.state.activeId,
    );
    if (
      ready &&
      externalWorkspace?.id === activeWorkspace?.id &&
      externalWorkspace?.openedAt === activeWorkspace?.openedAt
    )
      return;
    let live = true;
    void operation(async () => {
      const restored = await request('workspace.state', undefined);
      const unsaved = restored.activeId ? await request('workspace.unsaved', { workspaceId: restored.activeId }).catch(() => []) : [];
      const opened: BufferFile[] = [],
        back: string[] = [],
        warnings: string[] = [];
      if (restored.activeId)
        for (const path of restored.tabs) {
          try {
            const file = await request('workspace.read', { workspaceId: restored.activeId, path });
            const kept = unsaved.find((u) => u.path === path && u.content !== file.content);
            if (kept) back.push(path);
            // The file may have changed since: saving then shows both, as with every change from outside.
            opened.push(kept ? { ...file, value: kept.content, revision: kept.revision } : { ...file, value: file.content });
          } catch (e) {
            warnings.push(`${path}: ${(e as Error).message}`);
          }
        }
      if (!live) return;
      setState(restored);
      setFiles(opened);
      setActive(
        opened.some((f) => f.path === restored.activeFile)
          ? restored.activeFile
          : opened[0]?.path || null,
      );
      setBroughtBack(back);
      if (warnings.length) setError(`Could not restore: ${warnings.join(' · ')}`);
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [operation, externalWorkspace?.id, externalWorkspace?.openedAt]);
  const tabSignature = JSON.stringify(files.map((f) => f.path));
  const dirtyCount = files.filter((f) => f.value !== f.content).length;
  useEffect(() => {
    if (ready)
      void request('workspace.dirty', { count: dirtyCount }).catch((e) => setError(e.message));
  }, [ready, dirtyCount]);
  // Kept a moment after the last key, so that a crash or a power cut takes no more than that.
  const keeps = useRef(false), told = useRef('');
  useEffect(() => {
    if (!ready || !state.activeId || (!dirtyCount && !keeps.current)) return;
    const workspaceId = state.activeId;
    const timer = setTimeout(() => {
      const dirty = current.current.files.filter((f) => f.value !== f.content);
      if (current.current.state.activeId !== workspaceId) return;
      const now = dirty.map((f) => `${f.path}\n${f.value}`).join('\n');
      if (keeps.current === dirty.length > 0 && now === told.current) return;
      keeps.current = dirty.length > 0;
      told.current = now;
      void request('workspace.unsaved', { workspaceId, files: dirty.map((f) => ({ path: f.path, content: f.value, revision: f.revision })) }).catch(() => {});
    }, dirtyCount ? 900 : 0);
    return () => clearTimeout(timer);
  }, [ready, state.activeId, files]);
  useEffect(() => {
    if (ready && state.activeId)
      void request('workspace.tabs', {
        workspaceId: state.activeId,
        tabs: JSON.parse(tabSignature),
        activeFile: active,
      }).catch((e) => setError(e.message));
  }, [ready, state.activeId, tabSignature, active]);
  useEffect(() => {
    let running = false,
      live = true;
    const timer = setInterval(async () => {
      const { state, files } = current.current;
      if (running || document.hidden || !state.activeId || !files.length) return;
      running = true;
      try {
        const inspected = await request('workspace.inspect', {
          workspaceId: state.activeId,
          paths: files.map((f) => f.path),
        });
        if (live && current.current.state.activeId === state.activeId)
          setFiles((existing) =>
            existing.map((f) => {
              const disk = inspected.find((p) => p.path === f.path);
              return disk && disk.revision !== f.revision
                ? { ...f, external: disk.revision }
                : f.external !== undefined
                  ? { ...f, external: undefined }
                  : f;
            }),
          );
      } catch {
      } finally {
        running = false;
      }
    }, 1800);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  async function openWorkspace(recentId?: string) {
    setBusy(true);
    try {
      const next = await request('workspace.open', recentId ? { recentId } : {});
      if (next) {
        setState(next);
        setFiles([]);
        setActive(null);
        setComparison(null);
      }
    } finally {
      setBusy(false);
    }
  }
  async function openFile(path: string) {
    if (current.current.files.some((f) => f.path === path)) {
      setActive(path);
      return;
    }
    if (current.current.files.length >= 20)
      throw new Error('Close a file tab before opening another (maximum twenty).');
    const workspaceId = current.current.state.activeId!;
    const document = await request('workspace.read', { workspaceId, path });
    if (workspaceId !== current.current.state.activeId) return;
    setFiles((existing) =>
      existing.some((f) => f.path === path)
        ? existing
        : [...existing, { ...document, value: document.content }],
    );
    setActive(path);
  }
  async function closeFiles(paths: string[], confirmed = false) {
    const dirty = current.current.files
      .filter((f) => paths.includes(f.path) && f.value !== f.content)
      .map((f) => f.path);
    if (!confirmed && dirty.length && !(await request('workspace.discard', { paths: dirty })))
      return false;
    setFiles((existing) => existing.filter((f) => !paths.includes(f.path)));
    if (paths.includes(current.current.active || ''))
      setActive(current.current.files.find((f) => !paths.includes(f.path))?.path || null);
    return true;
  }
  /** Saves run one after another. One requested during another waits for it instead of being ignored. */
  function save(copy = false, overwrite = false, targetPath?: string) {
    const path = targetPath || current.current.active;
    const workspaceId = current.current.state.activeId;
    const next = saving.current.then(() => saveNow(path, workspaceId, copy, overwrite));
    saving.current = next.catch(() => {});
    return next;
  }
  /** Updates the open files now, so a save waiting behind this one sees the new revision. */
  function applySaved(workspaceId: string, update: (existing: BufferFile[]) => BufferFile[]) {
    if (current.current.state.activeId !== workspaceId) return;
    current.current = { ...current.current, files: update(current.current.files) };
    setFiles(update);
  }
  async function saveNow(path: string | null, workspaceId: string | null, copy: boolean, overwrite: boolean) {
    const { state, files } = current.current;
    const file = files.find((f) => f.path === path);
    if (!file || !state.activeId || state.activeId !== workspaceId) return;
    setBusy(true);
    try {
      if (copy) {
        const document = await request('workspace.saveAs', {
          workspaceId: state.activeId,
          path: file.path,
          content: file.value,
          revision: file.revision,
        });
        if (document) {
          applySaved(workspaceId, (existing) =>
            existing.map((f) =>
              f.path === file.path ? { ...document, value: document.content } : f,
            ),
          );
          setActive(document.path);
        }
      } else {
        const result = await request('workspace.write', {
          workspaceId: state.activeId,
          path: file.path,
          content: file.value,
          revision: overwrite && comparison?.disk ? comparison.disk.revision : file.revision,
        });
        if (result.status === 'conflict') setComparison({ path: file.path, disk: result.document });
        else {
          applySaved(workspaceId, (existing) =>
            existing.map((f) =>
              f.path === file.path ? { ...result.document, value: f.value, reset: f.reset } : f,
            ),
          );
          setComparison(null);
        }
      }
    } finally {
      setBusy(false);
    }
  }
  async function reload(path: string) {
    const file = current.current.files.find((f) => f.path === path);
    if (
      file &&
      file.value !== file.content &&
      !(await request('workspace.discard', { paths: [path] }))
    )
      return;
    const document = await request('workspace.read', { workspaceId: state.activeId!, path });
    setFiles((existing) =>
      existing.map((f) =>
        f.path === path ? { ...document, value: document.content, reset: (f.reset || 0) + 1 } : f,
      ),
    );
    setComparison(null);
  }
  async function compare(path: string) {
    let disk: FileDocument | null;
    try {
      disk = await request('workspace.read', { workspaceId: state.activeId!, path });
    } catch {
      disk = null;
    }
    setComparison({ path, disk });
  }
  const edit = useCallback(
    (path: string, value: string) =>
      setFiles((existing) => existing.map((f) => (f.path === path ? { ...f, value } : f))),
    [],
  );
  return {
    state,
    files,
    active,
    setActive,
    error,
    setError,
    ready,
    busy,
    dirtyCount,
    broughtBack,
    setBroughtBack,
    comparison,
    setComparison,
    operation,
    background,
    openWorkspace,
    openFile,
    closeFiles,
    save,
    reload,
    compare,
    edit,
  };
}
