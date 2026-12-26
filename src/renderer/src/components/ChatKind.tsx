import { Briefcase, Layers, MessageCircle } from 'lucide-react';
import type { ChatKind, ListedChat } from '../../../shared/contracts';
import { ChoiceSelect } from './ChoiceSelect';

export type ChatFilter = 'all' | ChatKind;
export const KIND: Record<ChatKind, { name: string; none: string }> = {
  chat: { name: 'Chat', none: 'No conversations in Chat mode yet.' },
  work: { name: 'Work', none: 'No conversations in Work mode yet.' },
  milo: { name: 'Milo', none: 'No projects in Milo mode yet.' },
};
export const ofKind = (filter: ChatFilter) => (chat: ListedChat) => filter === 'all' || chat.kind === filter;

/** Milo in one colour. A list may hold hundreds, so he is one still path here and not the moving picture. */
const DINO = [
  '....ggggggg...',
  '...gggggggggg.',
  '...ggggg.gggg.',
  '...ggggg.gggg.',
  '...gggggggggg.',
  '...ggggggggg..',
  'g..gggggg.....',
  'gg.gggggggg...',
  'ggggggggg.....',
  '.gggggggg.....',
  '..ggggggg.....',
  '...gggggg.....',
  '...gg..gg.....',
  '...ggg.ggg....',
];
const DINO_PATH = DINO.flatMap((row, y) => [...row.matchAll(/g+/g)].map((run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`)).join('');

/** What a conversation is, as a small sign. The words stand beside it, in the row's title or in the dropdown. */
export function ChatKindIcon({ kind, size }: { kind: ChatKind; size: number }) {
  if (kind === 'milo')
    return (
      <svg data-kind="milo" width={size} height={size} viewBox="0 0 14 14" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
        <path d={DINO_PATH} />
      </svg>
    );
  const Icon = kind === 'work' ? Briefcase : MessageCircle;
  return <Icon data-kind={kind} size={size} aria-hidden="true" />;
}

/** Shows every conversation, or only those of one kind. */
export function ChatKindSelect({ chats, value, change }: { chats: ListedChat[]; value: ChatFilter; change: (value: ChatFilter) => void }) {
  return (
    <div className="chat-kind-select">
      <ChoiceSelect
        below
        label="Show conversations"
        value={value}
        options={[
          { id: 'all', label: 'All chats', icon: <Layers size={14} aria-hidden="true" />, note: String(chats.length) },
          ...(Object.keys(KIND) as ChatKind[]).map((kind) => ({ id: kind, label: KIND[kind].name, icon: <ChatKindIcon kind={kind} size={14} />, note: String(chats.filter(ofKind(kind)).length) })),
        ]}
        change={(id) => change(id as ChatFilter)}
      />
    </div>
  );
}
