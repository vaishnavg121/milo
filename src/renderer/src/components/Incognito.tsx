import { request, useMilo } from '../state';

/** Milo with a hat and dark glasses, in one colour like his sign in the lists. */
const LOOK = [
  '.....ggggg......',
  '....ggggggg.....',
  '....ggggggg.....',
  '.ggggggggggggg..',
  '................',
  '..ggggggggggggg.',
  'g.g...........g.',
  '.gg....gg....gg.',
  'ggg....gg....gg.',
  '.gg....gg....ggg',
  '.gggggggggggggg.',
  '..ggggggggg.....',
  '..gggggggggggg..',
];
const PATH = LOOK.flatMap((row, y) => [...row.matchAll(/g+/g)].map((run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`)).join('');
export function IncognitoIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 -1.5 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <path d={PATH} />
    </svg>
  );
}

/** Opens the incognito chat, or goes back to the one that is open. An older Milo on the computer has none. */
export function useIncognito(show: (id: string) => void) {
  const { data, attempt, refresh } = useMilo();
  if (data.incognito === undefined) return null;
  return {
    id: data.incognito?.id || null,
    open: () =>
      void attempt(async () => {
        const { id } = await request('incognito.open', undefined);
        await refresh();
        show(id);
      }),
  };
}

export function IncognitoButton({ incognito, here, size }: { incognito: NonNullable<ReturnType<typeof useIncognito>>; here: boolean; size: number }) {
  const label = incognito.id ? 'Back to your incognito chat' : 'New incognito chat';
  return (
    <button type="button" className={`incognito-button${incognito.id ? ' is-on' : ''}`} aria-label={label} aria-current={here ? 'page' : undefined} title={`${label} · Ctrl+Shift+N`} onClick={incognito.open}>
      <IncognitoIcon size={size} />
    </button>
  );
}

export function IncognitoNote() {
  return (
    <aside className="incognito-note" aria-label="About this chat">
      <p>It is not in your chats, search, Milo’s memory or your Obsidian diary. Closing it, or closing Milo, deletes it from this computer.</p>
      <p>The AI service still gets your messages under its own rules. Files that an agent changes stay changed.</p>
    </aside>
  );
}
