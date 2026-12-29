import { fromBase64url } from '../../src/shared/phone';
import { newKeys } from '../../src/shared/phoneChannel';
import { PhoneLink, type KnownHost } from '../../src/shared/phoneClient';
import { gather, type HomeScreenKind } from './homeScreen';

/**
 * Runs without a window for a few seconds, when Android lets the widgets on the home screen look for something new
 * (WidgetJob.java). It connects like the app does, asks once and only reads.
 */
declare const MiloJob: { /** JSON. */ start(): string; done(data: string): void; failed(): void };
const { link: kept, kinds, name } = JSON.parse(MiloJob.start()) as { link: string; kinds: HomeScreenKind[]; name: string };
const { secret, host } = JSON.parse(kept) as { secret: string; host: KnownHost };
let asked = false;
const link = new PhoneLink(newKeys(fromBase64url(secret)), host, {
  name,
  changed: (state) => {
    if (state.at === 'refused') return MiloJob.failed();
    if (state.at !== 'ready' || asked) return;
    asked = true;
    void gather(kinds, (op) => link.ask(op, undefined)).then((data) => {
      link.close();
      MiloJob.done(JSON.stringify(data));
    }, () => MiloJob.failed());
  },
});
