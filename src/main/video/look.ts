/** How much of two pictures is different, and whether one shows anything at all. */
export function difference(a: Buffer, b: Buffer) {
  let other = 0, all = 0;
  for (let i = 0; i + 2 < a.length; i += 4 * 97) {
    all++;
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) other++;
  }
  return all ? other / all : 0;
}
export function plain(a: Buffer) {
  let other = 0, all = 0;
  for (let i = 0; i + 2 < a.length; i += 4 * 97) {
    all++;
    if (Math.abs(a[i] - a[0]) + Math.abs(a[i + 1] - a[1]) + Math.abs(a[i + 2] - a[2]) > 36) other++;
  }
  return !all || other / all < 0.004;
}
