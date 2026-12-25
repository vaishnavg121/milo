/**
 * Milo as pixel art, put together from parts. Letters are colours: g body, d shade, l belly, s spikes, e eye,
 * w glint, c cheek, m mouth, y yellow, b glass, p paper, k ink, t and T metal.
 */
const PARTS: Record<string, string[]> = {
  head: ['....gggggggg..', '..ggggggggggg.', '.gggggggggggg.', '.ggggggggggggg', '.ggggggggggggg', '.ggggggggggdgg', '.ggggggggggggg', '.gggggggllllll', '..ggggglllll..'],
  headOpen: ['....gggggggg..', '..ggggggggggg.', '.gggggggggggg.', '.ggggggggggggg', '.ggggggggggggg', '.ggggggggggdgg', '.ggggggggggggg', '.ggggggmmmmmm.', '.gggggmmmmmm..', '..gggglllllll.'],
  body: ['..gggggggl.', '.ggggggglll', '.gggggggllll', 'gggggggglll.', 'gggggggglll.', 'gggggggglll.', '.dggggggll..'],
  tail: ['g......', 'gg.....', 'ggg....', '.ggggg.', '..gggggg', '...ddggg', '....dddd'],
  tailUp: ['gg.....', 'ggg....', '.ggg...', '.gggg..', '..gggggg', '...ddggg', '....dddd'],
  leg: ['dggg', 'dggg', 'dgggg'],
  legB: ['dddd', 'dddd', 'ddddd'],
  arm: ['ggg', 'ddgg'],
  armUp: ['..gg', 'gggd', 'dd..'],
  spikes: ['....ss', '...s..', '......', '.ss...', '..s...', '......', '.ss...', '..s...'],
  hat: ['....yyyy....', '..yyyyyyyy..', '.yyyyyyyyyy.', 'yyyyyyyyyyyy'],
  glass: ['.ttt..', 'tbbbt.', 'tbwbt.', 'tbbbt.', '.tttt.', '....TT', '.....T'],
  paper: ['pppppp', 'pkkkkp', 'pppppp', 'pkkkpp', 'pppppp'],
  clip: ['..kk..', 'pppppp', 'pkkkkp', 'pppppp', 'pkkkpp', 'pppppp'],
  wrench: ['t.t.', 'ttt.', '.t..', '.t..', '.t..'],
  bang: ['yy', 'yy', 'yy', '..', 'yy'],
  z: ['wwww', '..w.', '.w..', 'wwww'],
  zs: ['www', '.w.', 'www'],
  spark: ['.y.', 'yyy', '.y.'],
  sparkS: ['y'],
};
export type Move = 'idle' | 'typing' | 'think' | 'run' | 'deliver' | 'talk' | 'plan' | 'build' | 'test' | 'ask' | 'yay' | 'sleep';
/** Size of a drawing in art pixels, and frames in one loop. */
export const WIDTH = 32;
export const HEIGHT = 26;
export const FRAMES = 8;
/** The frame that says most about a move when nothing may be animated. */
export const STILL = 1;

type Grid = Record<number, Record<number, string>>;
function blit(grid: Grid, part: string[], x: number, y: number) {
  part.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] !== '.' && row[i] !== ' ') (grid[y + j] ??= {})[x + i] = row[i];
  });
}

/** One frame of a move. */
export function pose(move: Move, frame: number): Grid {
  const f = frame % FRAMES;
  const early = f % 4 < 2;
  const grid: Grid = {};
  const put = (part: string | string[], x: number, y: number) => blit(grid, typeof part === 'string' ? PARTS[part] : part, x, y);
  let bob = f < 4 ? 0 : 1;
  let lift = 0;
  let mouth = false;
  let eye: 'open' | 'up' | 'closed' | 'happy' = 'open';
  let tail = 'tail';
  let arm = 'arm';
  let legs = [[0, 0], [0, 0]];
  if (move === 'typing') bob = early ? 0 : 1;
  if (move === 'think') eye = 'up';
  if (move === 'run' || move === 'deliver') {
    bob = 0;
    lift = [0, 1, 2, 1, 0, 1, 2, 1][f];
    tail = early ? 'tail' : 'tailUp';
    legs = [
      [[2, 0], [1, 0], [-1, 0], [-2, -1], [-2, -1], [-1, 0], [1, 0], [2, 0]][f],
      [[-2, -1], [-1, 0], [1, 0], [2, 0], [2, 0], [1, 0], [-1, 0], [-2, -1]][f],
    ];
    if (move === 'deliver') arm = 'armUp';
  }
  if (move === 'talk') {
    mouth = early;
    arm = 'armUp';
  }
  if (move === 'yay') {
    lift = [0, 2, 4, 5, 4, 2, 0, 0][f];
    bob = f === 7 ? 1 : 0;
    eye = 'happy';
    mouth = true;
    arm = 'armUp';
    tail = lift ? 'tailUp' : 'tail';
  }
  if (move === 'sleep') {
    eye = 'closed';
    bob = f < 4 ? 1 : 2;
  }
  if (move === 'ask') {
    arm = 'armUp';
    tail = f < 4 ? 'tail' : 'tailUp';
  }
  if (move === 'idle' && f === 6) eye = 'closed';
  const x = 9;
  const y = 6 - lift;
  const head = y + bob;
  const chest = Math.min(bob, 1);
  put(tail, x - 6, y + 9);
  put('legB', x + 6 + legs[1][0], y + 16 + legs[1][1]);
  put('leg', x + 1 + legs[0][0], y + 16 + legs[0][1]);
  put('body', x, y + 9 + chest);
  put('spikes', x - 1, head);
  put(['ss', '.s'], x - 1, y + 10 + chest);
  put(mouth ? 'headOpen' : 'head', x + 1, head);
  put(['cc'], x + 6, head + 6);
  if (eye === 'open') put(['we', 'ee', 'ee'], x + 8, head + 3);
  if (eye === 'up') put(['we', 'ee'], x + 9, head + 2);
  if (eye === 'closed') put(['ee'], x + 8, head + 5);
  if (eye === 'happy') put(['.e.', 'e.e'], x + 7, head + 4);
  if (move !== 'sleep') put(arm, x + 9, y + 11 + chest - (arm === 'armUp' ? 1 : 0));
  if (move === 'deliver') put('paper', x + 12, y + 8 - (early ? 0 : 1));
  if (move === 'build') {
    put('hat', x + 2, head - 2);
    put('wrench', x + 12, y + (early ? 7 : 9));
  }
  if (move === 'plan') put('clip', x + 12, y + 9);
  if (move === 'test') put('glass', x + 13, y + 8 - (f < 4 ? 0 : 1));
  if (move === 'think') for (let i = 0; i < [1, 1, 2, 2, 3, 3, 3, 3][f]; i++) put(['ww', 'ww'], x + 13 + i * 3, 2);
  if (move === 'ask') put('bang', x + 17, f < 4 ? 1 : 2);
  if (move === 'sleep') {
    if (f > 1) put('zs', x + 15, 4);
    if (f > 4) put('z', x + 18, 0);
  }
  if (move === 'yay') {
    put('spark', 2, 3 + (f % 3));
    put('spark', 27, 2 + ((f + 1) % 3));
    put('sparkS', 6, 1);
    put('sparkS', 28, 8);
  }
  return grid;
}
