import { fromBase64url } from '../../src/shared/phone';
import { newKeys } from '../../src/shared/phoneChannel';
import { PhoneLink, type KnownHost } from '../../src/shared/phoneClient';
import { gather, type HomeScreenKind } from './homeScreen';
import { readKept, silence, take, type Told } from './tidings';

/**
 * Runs without a window for a few seconds, when Android lets Milo look for something new (WidgetJob.java): for the widgets
 * on the home screen, and for what the routines have to tell. It connects like the app does, asks once and only reads.
 */
declare const MiloJob: { /** JSON. */ start(): string; done(data: string): void; /** What to notify of, as JSON. */ news(told: string): void; failed(): void };
const { link: known, kinds, name, news } = JSON.parse(MiloJob.start()) as { link: string; kinds: HomeScreenKind[]; name: string; /** Only when the user wants to be told. */ news?: { words: boolean; kept: string } };
const { secret, host } = JSON.parse(known) as { secret: string; host: KnownHost };
/** Android ends this after 25 seconds; a computer that is there answers long before. */
const LOST_MS = 18_000;
const say = (told: Told | null) => void (told && MiloJob.news(JSON.stringify({ ...told, kept: JSON.stringify(told.kept) })));
let asked = false;
setTimeout(() => {
  if (asked) return;
  if (news) say(silence(readKept(news.kept)));
  MiloJob.failed();
}, LOST_MS);
const link = new PhoneLink(newKeys(fromBase64url(secret)), host, {
  name,
  changed: (state) => {
    if (state.at === 'refused') return MiloJob.failed();
    if (state.at !== 'ready' || asked) return;
    asked = true;
    // An older Milo on the computer knows no routines: then there is nothing to tell.
    const told = news ? link.ask('phone.news', undefined).then((got) => say(take(readKept(news.kept), got, news.words)), () => {}) : null;
    void Promise.all([gather(kinds, (op) => link.ask(op, undefined)), told]).then(([data]) => {
      link.close();
      MiloJob.done(JSON.stringify(data));
    }, () => MiloJob.failed());
  },
});
