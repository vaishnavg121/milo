/** Ask the workspace to open a file in the editor (from chat code blocks). The dock opens it once mounted. */
let pending: string | null = null;
export function requestOpenFile(path: string) {
  pending = path;
  window.dispatchEvent(new CustomEvent('milo:open-file', { detail: { path } }));
}
export function takePendingFile() {
  const path = pending;
  pending = null;
  return path;
}
