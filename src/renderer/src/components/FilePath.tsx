/** A file by its name, and where it is. When there is no room, the middle of the way there goes first. */
export function FilePath({ path }: { path: string }) {
  const parts = path.replace(/\/$/, '').split('/');
  const name = parts.pop() + (path.endsWith('/') ? '/' : '');
  const last = parts.pop();
  return (
    <span className="file-path">
      <span>{name}</span>
      {last && <small>{parts.length > 0 && <span>{parts.join('/')}</span>}<span>{parts.length > 0 && '/'}{last}</span></small>}
    </span>
  );
}
