/**
 * Milo as pixel art, put together from parts. Letters are colours: g body, d shade, l belly, s spikes, e eye,
 * w glint, c cheek, m mouth, y yellow, b glass, B water, p paper, k ink, t and T metal, r and R red, n wood, q violet.
 */
export const PARTS: Record<string, string[]> = {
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
  glass: ['.ttt..', 'tbbbt.', 'tbwbt.', 'tbbbt.', '.tttt.', '....TT', '.....T'],
  paper: ['pppppp', 'pkkkkp', 'pppppp', 'pkkkpp', 'pppppp'],
  clip: ['..kk..', 'pppppp', 'pkkkkp', 'pppppp', 'pkkkpp', 'pppppp'],
  wrench: ['t.t.', 'ttt.', '.t..', '.t..', '.t..'],
  bang: ['yy', 'yy', 'yy', '..', 'yy'],
  z: ['wwww', '..w.', '.w..', 'wwww'],
  zs: ['www', '.w.', 'www'],
  spark: ['.y.', 'yyy', '.y.'],
  sparkS: ['y'],
  laptop: ['......tt', '.....tb.', '.....tb.', '....tb..', '....tb..', 'ttttt...'],
  pad: ['pppppp', 'pkkkkp', 'pppppp', 'pkkkpp', 'pppppp', 'pkkppp', 'pppppp'],
  pencil: ['...R', '..y.', '.y..', 'k...'],
  plane: ['p.....', 'ppp...', '.ppppp', '..ptt.', '..p...'],
  mug: ['pppp.', 'prrpp', 'pppp.', 'pppp.'],
  book: ['.rrrr.rrrr.', 'rpppprppppr', 'rpkkprpkkpr', 'rpppprppppr', 'rrrrrrrrrrr'],
  broom: ['...n', '...n', '...n', '..n.', '..n.', '.yyy', 'yyyy', 'y.yy'],
  heart: ['r.r', 'rrr', '.r.'],
  note: ['.yy', '.y.', '.y.', 'yy.'],
  what: ['yyy.', '...y', '.yy.', '....', '.y..'],
  puddle: ['.BBBBB.', 'BBwBBBB'],
};
/** What he may wear. The numbers place it from the left end and the top of his head. */
const WARDROBE = {
  cap: { x: 2, y: -2, part: ['..rrrrrr....', '.rrrrrrrr...', '.rrrrrrrrr..', '.RRRRRRRRRRR'] },
  party: { x: 4, y: -5, part: ['...y...', '...q...', '..qyq..', '..qqq..', '.yqqqy.', '.qqyqq.'] },
  headphones: { x: 1, y: -1, part: ['....kkkkkk...', '..kk......kk.', '..k..........', '.rr..........', '.rrr.........', '.rrr.........', '.rr..........'] },
  nightcap: { x: -2, y: -2, part: ['....bbbbbbb...', '..bbbbbbbbbbb.', '.bbbbbbbbbbbbb', 'bbb.pppppppppp', 'bb............', 'ww............', 'ww............'] },
  shades: { x: 5, y: 3, part: ['kkkkkkkkk', '..kwkkkw.', '..kkk.kk.'] },
  glasses: { x: 5, y: 2, part: ['...TTTT', 'TTTT..T', '..T...T', '..T...T', '...TTT.'] },
  beret: { x: 1, y: -2, part: ['.....q......', '.qqqqqqqqq..', 'qqqqqqqqqqq.', '..qqqqqqqq..'] },
  detective: { x: 1, y: -3, part: ['.....RR.....', '...nnnnnn...', '..nnRnnRnnn.', '.nnnnnnnnnn.', 'nnn.nnnn.nnn'] },
  chef: { x: 3, y: -5, part: ['.ppp.ppp.', 'ppppppppp', 'ppppppppp', '.ppppppp.', '.tpptppt.', '.ppppppp.'] },
  crown: { x: 4, y: -3, part: ['y..y..y', 'yy.y.yy', 'yyryryy', 'yyyyyyy'] },
  graduate: { x: 1, y: -3, part: ['.....kkk.....', '..kkkkkkkkk..', 'kkkkkkkkkkkkk', '...kkkkkk..y.', '...........y.'] },
  scarf: { x: 1, y: 8, part: ['.rrrrrrr', 'rrRrrRrr', '.rr.....', '.rR.....', '.rr.....'] },
  bow: { x: 7, y: 9, part: ['r..r', 'rrrr', 'r..r'] },
  flower: { x: 3, y: -1, part: ['.r.r', 'rryr', '.r.r'] },
  helmet: { x: 1, y: -2, part: ['....yyyy....', '..yyyyyyyy..', '.yyyyyyyyyy.', 'yyyyyyyyyyyy'] },
} satisfies Record<string, { x: number; y: number; part: string[] }>;
export type Look = keyof typeof WARDROBE;
export const LOOKS = Object.keys(WARDROBE) as Look[];
export const MOVES = [
  'idle', 'typing', 'think', 'run', 'deliver', 'talk', 'plan', 'build', 'test', 'ask', 'yay', 'sleep',
  'laptop', 'write', 'cry', 'dance', 'wave', 'salute', 'plane', 'coffee', 'read', 'sweep', 'love', 'sing', 'juggle', 'dizzy', 'shock', 'puzzled', 'stretch',
] as const;
export type Move = (typeof MOVES)[number];
/** Size of a drawing in art pixels, and frames in one loop. */
export const WIDTH = 32;
export const HEIGHT = 30;
export const FRAMES = 8;
/** The frame that says most about a move when nothing may be animated. */
export const STILL = 1;

type Grid = Record<number, Record<number, string>>;
function blit(grid: Grid, part: string[], x: number, y: number) {
  part.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] !== '.' && row[i] !== ' ') (grid[y + j] ??= {})[x + i] = row[i];
  });
}

/** Room above his head for hats and jumps. */
const SKY = 4;

/** One frame of a move, in whatever he wears. */
export function pose(move: Move, frame: number, look?: Look): Grid {
  const f = frame % FRAMES;
  const early = f % 4 < 2;
  const grid: Grid = {};
  const put = (part: string | string[], x: number, y: number) => blit(grid, typeof part === 'string' ? PARTS[part] : part, x, y + SKY);
  let bob = f < 4 ? 0 : 1;
  let lift = 0;
  let mouth = false;
  let eye: 'open' | 'up' | 'down' | 'closed' | 'happy' | 'sad' | 'wide' = 'open';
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
  let side = 0;
  if (move === 'laptop') {
    bob = early ? 0 : 1;
    eye = 'down';
  }
  if (move === 'write' || move === 'read') eye = f === 6 && move === 'read' ? 'closed' : 'down';
  if (move === 'cry') {
    eye = 'sad';
    bob = early ? 1 : 2;
    mouth = f % 4 === 1;
  }
  if (move === 'dance') {
    side = f < 4 ? -1 : 1;
    bob = early ? 0 : 1;
    eye = 'happy';
    arm = f < 4 ? 'armUp' : 'arm';
    tail = f < 4 ? 'tail' : 'tailUp';
    legs = f < 4 ? [[0, 0], [1, -1]] : [[-1, -1], [0, 0]];
  }
  if (move === 'wave') {
    arm = 'armUp';
    eye = f > 5 ? 'happy' : 'open';
    mouth = f > 3;
  }
  if (move === 'plane') {
    arm = f < 3 ? 'armUp' : 'arm';
    eye = f < 3 ? 'open' : 'up';
  }
  if (move === 'coffee') eye = f > 4 ? 'closed' : 'open';
  if (move === 'sweep') side = early ? 0 : 1;
  if (move === 'love' || move === 'sing') {
    eye = 'happy';
    mouth = move === 'sing' && early;
    arm = move === 'sing' ? 'armUp' : 'arm';
  }
  if (move === 'juggle') {
    eye = 'up';
    arm = early ? 'armUp' : 'arm';
  }
  if (move === 'dizzy') {
    side = [0, 1, 1, 0, 0, -1, -1, 0][f];
    eye = 'closed';
  }
  if (move === 'shock') {
    lift = [3, 4, 2, 0, 0, 0, 0, 0][f];
    bob = 0;
    eye = 'wide';
    mouth = true;
    arm = 'armUp';
    tail = 'tailUp';
  }
  if (move === 'puzzled') {
    eye = f < 5 ? 'up' : 'open';
    bob = f < 4 ? 0 : 1;
  }
  if (move === 'stretch') {
    bob = [0, 0, -1, -1, -1, -1, 0, 1][f];
    eye = 'closed';
    mouth = f > 1 && f < 6;
    arm = f > 0 && f < 7 ? 'armUp' : 'arm';
    tail = 'tailUp';
  }
  const x = 9 + side;
  const y = 6 - lift;
  const head = y + bob;
  const chest = Math.max(0, Math.min(bob, 1));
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
  if (eye === 'down') put(['.ee', '.ew'], x + 7, head + 4);
  if (eye === 'sad') put(['.eee', 'ew..'], x + 7, head + 3);
  if (eye === 'wide') put(['www', 'wew', 'www'], x + 8, head + 2);
  if (look) {
    const worn = WARDROBE[look];
    put(worn.part, x + 1 + worn.x, head + worn.y);
  }
  if (move === 'salute') put(['ddd..', '..dd.', '...dd', '...dd', '..dd.'], x + 10, head + 2);
  else if (move === 'laptop' || move === 'coffee' || move === 'read') put(arm, x + 9, y + 11 + (move === 'laptop' && !early ? 1 : 0));
  else if (move === 'wave') put(early ? ['....gg', '...ggd', '..ggd.', 'gggd..'] : ['...gg.', '...gg.', '..ggd.', 'gggd..'], x + 12, y + 6);
  else if (move !== 'sleep') put(arm, x + 9, y + 11 + chest - (arm === 'armUp' ? 1 : 0));
  if (move === 'deliver') put('paper', x + 12, y + 8 - (early ? 0 : 1));
  if (move === 'build') {
    if (!look) put(WARDROBE.helmet.part, x + 2, head - 2);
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
  if (move === 'laptop') {
    put('laptop', 21, 11);
    put(['nnnnnnnn', 'nnnnnnnn', '.n....n.', '.n....n.', '.n....n.', '.n....n.', '.n....n.'], 21, 17);
  }
  if (move === 'write') {
    put('pad', x + 13, 10);
    put('pencil', x + 14 + (f % 4), 9 + (f < 4 ? 0 : 2));
  }
  if (move === 'cry') {
    put(['B', 'B'], x + 7, head + 5 + (f % 4));
    put(['B', 'B'], x + 11, head + 5 + ((f + 2) % 4));
    put(['B'], x + 14 + (f % 3), head + 3 + (f % 5));
    put('puddle', x + 14, 22);
  }
  if (move === 'dance' || move === 'sing') {
    put('note', 26, 4 - (f % 4));
    if (f > 2) put('note', 3, 5 - (f % 3));
  }
  if (move === 'plane') {
    if (f < 3) put('plane', x + 13, 7 - (f % 2));
    else if (f < 7) put('plane', x + 12 + (f - 2) * 2, 6 - (f - 2) * 2);
  }
  if (move === 'coffee') {
    put('mug', x + 12, f > 4 ? 9 : 11);
    if (f < 5) put([['w.', '.w', 'w.'], ['.w', 'w.', '.w']][f % 2], x + 13, 7);
  }
  if (move === 'read') put('book', x + 11, 11);
  if (move === 'sweep') {
    put('broom', x + 11, 16);
    put(['t.t', '.t.'], 27 - (f % 3), 22 - (f % 2));
  }
  if (move === 'love') {
    put('heart', 24, 6 - (f % 6));
    if (f > 1) put('heart', 28, 9 - f);
    if (f > 3) put('heart', 3, 8 - f);
  }
  if (move === 'juggle') {
    const arc = [[0, 6], [1, 3], [2, 1], [4, 0], [6, 1], [7, 3], [8, 6], [4, 8]];
    ['l', 'y', 's'].forEach((c, i) => {
      const [dx, dy] = arc[(f + i * 3) % 8];
      put([c + c, c + c], 21 + dx, 2 + dy);
    });
  }
  if (move === 'dizzy') {
    const ring = [[0, 0], [4, -1], [8, -1], [12, 0], [12, 1], [8, 2], [4, 2], [0, 1]];
    for (const i of [0, 3, 5]) {
      const [dx, dy] = ring[(f + i) % 8];
      put('spark', x + 1 + dx, head - 4 + dy);
    }
  }
  if (move === 'shock') put('bang', x + 17, 2);
  if (move === 'puzzled') put('what', x + 16, f < 4 ? 2 : 3);
  return grid;
}
