import type { GuideGo, GuidePage } from '../../shared/guide';
import { request } from './state';
import { showAround } from './tour/start';

/** The words that “Ask Milo” hands to a page. The page takes them once. */
let videos: { what: 'make' | 'edit'; words: string } | null = null;
export const forVideos = () => videos;
export const takenByVideos = () => void (videos = null);

/** The same for a project in Milo mode: it has its own box, which comes after the setup. */
let project = { chatId: '', words: '' };
export const forProject = (chatId: string) => (project.chatId === chatId ? project.words : '');
export const takenByProject = () => void (project = { chatId: '', words: '' });

export type AskTo = { chat: (id: string, words: string) => void; page: (page: GuidePage) => void; settings: (section: string, target?: string) => void; incognito: () => void };
/** Opens the way that was chosen, with the user's words filled in. Nothing starts: that stays with the user. */
export async function follow(go: GuideGo, words: string, to: AskTo) {
  if ('page' in go) return to.page(go.page);
  if ('settings' in go) return to.settings(go.settings, go.target);
  if ('incognito' in go) return to.incognito();
  if ('tour' in go) return showAround();
  if ('videos' in go) {
    videos = { what: go.videos, words };
    window.dispatchEvent(new Event('milo:videos-words'));
    return to.page('videos');
  }
  const chat = await request('chat.create', { draft: true, fresh: true });
  if (go.chat !== 'milo') await request('chat.mode', { id: chat.id, mode: go.chat });
  if (go.chat === 'milo') {
    project = { chatId: chat.id, words };
    await request('auto.open', { chatId: chat.id, open: true });
  } else await request('chat.draft', { id: chat.id, text: words });
  to.chat(chat.id, words);
}
