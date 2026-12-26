const ICONS = {
  Discuss: ['..yy.....', '..yyy....', '...yyy...', '.yyrryy..', '.yrrrry..', '.yrwwry..', '..rwwr...', 'nn.nn.nnn', '.nnnnnn..'],
  Plan: ['nnnnnnnnn', 'nbbbbbbbn', 'nbwwwwwbn', 'nbwbbbwbn', 'nbwwwbwbn', 'nbbbbbbbn', 'nnnnnnnnn', '..n...n..', '.n.....n.'],
  Build: ['.tttttt..', '.ttttttt.', '.tttttt..', '...nn....', '...nn....', '...nn....', '...nn....', '...nn....', '...nn....'],
  Polish: ['.......rr', '......rrr', '.....rrr.', '....ttr..', '...ttt...', '..nntt...', '.nnn.....', 'nnn......', 'nn.......'],
  Test: ['..ttttt..', '...tbt...', '...tbt...', '...tbt...', '..tbbbt..', '..tqqqt..', '.tqqqqqt.', '.tqqwqqt.', '..ttttt..'],
  Ready: ['.t.......', '.tyyyy...', '.tyyyyyy.', '.tyyyyyyy', '.tyyyyyy.', '.tyyyy...', '.t.......', '.t.......', '.t.......'],
};
const INK: Record<string, string> = { y: '#f0bd4a', r: '#e0635c', w: '#ffffff', n: '#a5764c', b: '#79b7df', t: '#98a4ad', q: '#9a7be0' };

/** A small pixel sign for each stage of a project. */
export function PixelIcon({ name, size = 18 }: { name: string; size?: number }) {
  const art = ICONS[name as keyof typeof ICONS];
  if (!art) return null;
  return (
    <svg className="pixel-icon" width={size} height={size} viewBox="0 0 9 9" shapeRendering="crispEdges" aria-hidden="true">
      {art.flatMap((row, y) => [...row].map((c, x) => (c === '.' ? null : <rect key={`${x}${y}`} x={x} y={y} width="1" height="1" fill={INK[c]} />)))}
    </svg>
  );
}
