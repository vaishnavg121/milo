/** A file by its name, and where it is. When there is no room, the beginning of the way there goes first. */
export function FilePath({ path }: { path: string }) {
  const at = path.replace(/\/$/, '').lastIndexOf('/');
  return (
    <span className="file-path">
      <span>{path.slice(at + 1)}</span>
      {at > 0 && <small><bdi>{path.slice(0, at)}</bdi></small>}
    </span>
  );
}
