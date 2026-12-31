/** How much of two pictures is different, and whether one shows anything at all. */
export function difference(a: Buffer, b: Buffer) {
  let other = 0, all = 0;
  for (let i = 0; i + 2 < a.length; i += 4 * 97) {
    all++;
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) other++;
  }
  return all ? other / all : 0;
}
/** How much of the width something is drawn in, between two heights. The colour of the first point is the background. */
export function filled(a: Buffer, width: number, from: number, to: number) {
  let used = 0, all = 0;
  for (let x = 6; x < width; x += 12) {
    all++;
    let other = 0;
    for (let y = from; y < to; y += 8) {
      const i = (y * width + x) * 4, b = (from * width + 2) * 4;
      if (Math.abs(a[i] - a[b]) + Math.abs(a[i + 1] - a[b + 1]) + Math.abs(a[i + 2] - a[b + 2]) > 36) other++;
    }
    if (other > 1) used++;
  }
  return all ? used / all : 1;
}
export function plain(a: Buffer) {
  let other = 0, all = 0;
  for (let i = 0; i + 2 < a.length; i += 4 * 97) {
    all++;
    if (Math.abs(a[i] - a[0]) + Math.abs(a[i + 1] - a[1]) + Math.abs(a[i + 2] - a[2]) > 36) other++;
  }
  return !all || other / all < 0.004;
}
