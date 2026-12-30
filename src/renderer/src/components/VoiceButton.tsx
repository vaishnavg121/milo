import { Check, Mic, Square } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ONLINE_VOICES, type VoiceSetup } from '../../../shared/voice';
import { onPhone } from '../device';
import { useGlide } from '../glide';
import { request, useMilo } from '../state';
import { capture, microphoneProblem, type Capture } from '../voiceCapture';
import { isStill } from '../mascot/Milo';
import { ComposerPopover } from './ComposerPopover';
import { Button } from './ui';
import { VoiceDownload } from './VoiceDownload';
import { heard, VoiceWave, type Loudness } from './VoiceWave';

/** Without a new word for this long, the microphone was probably forgotten. */
const FORGOTTEN_MS = 60_000;
const SEND_MS = 200;
/** How long the key says that the words are in the box, or that something went wrong. */
const TOLD_MS = 1100;
const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;

/** One recording: the words go into the message box at the cursor, and what the user types stays. */
class Dictation {
  private id = '';
  private mic: Capture | null = null;
  private pieces: Int16Array[] = [];
  private sending = false;
  private timer = 0;
  private cut = 0;
  private before = '';
  private after = '';
  private shown = '';
  /** Words that were heard and are still being written, one after the other. */
  private coming: string[] = [];
  private writer = 0;
  /** Where the next word goes. */
  private at = 0;
  private written: string;
  private over = false;
  private lastWord = Date.now();
  private loudest = 0;
  private toldQuiet = false;
  constructor(private box: HTMLTextAreaElement, private on: { level: (n: number) => void; ready: () => void; quiet: () => void; end: (why?: string) => void }) {
    this.written = box.value;
    this.anchor();
  }
  private anchor() {
    this.before = this.box.value.slice(0, this.box.selectionStart);
    this.after = this.box.value.slice(this.box.selectionEnd);
    this.shown = '';
    this.written = this.box.value;
    this.at = this.box.selectionStart;
  }
  /** The user typed while speaking: the words so far are theirs now, and new ones go where the cursor is. */
  private typed = (e: Event) => {
    if (!e.isTrusted) return;
    this.cut++;
    if (this.coming.length) {
      // What was heard but not yet written goes in first, or it would be lost.
      const rest = this.hold().join('');
      const typed = this.box.value.length - this.written.length;
      const cursor = this.box.selectionStart;
      const at = Math.min(this.box.value.length, cursor > this.at ? this.at : Math.max(0, this.at + typed));
      setValue.call(this.box, this.box.value.slice(0, at) + rest + this.box.value.slice(at));
      this.box.setSelectionRange(cursor >= at ? cursor + rest.length : cursor, cursor >= at ? cursor + rest.length : cursor);
      queueMicrotask(() => this.box.dispatchEvent(new Event('input', { bubbles: true })));
    }
    this.anchor();
    this.lastWord = Date.now();
  };
  async start() {
    this.id = await request('voice.start', undefined);
    try {
      this.mic = await capture((s) => this.piece(s), () => this.on.end('The microphone was disconnected.'));
      if (this.over) return this.mic.stop();
    } catch (e) {
      void request('voice.stop', { id: this.id }).catch(() => {});
      throw Error(microphoneProblem(e));
    }
    this.box.addEventListener('input', this.typed);
    this.lastWord = Date.now();
    this.timer = window.setInterval(() => void this.send(), SEND_MS);
  }
  private piece(samples: Int16Array) {
    this.pieces.push(samples);
    let sum = 0;
    for (const s of samples) sum += s * s;
    const loud = Math.sqrt(sum / samples.length) / 32768;
    this.loudest = Math.max(this.loudest, loud);
    this.on.level(heard(loud));
  }
  private take() {
    const all = new Int16Array(this.pieces.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of this.pieces) {
      all.set(p, at);
      at += p.length;
    }
    this.pieces = [];
    return new Uint8Array(all.buffer);
  }
  private async send() {
    if (this.sending || this.over) return;
    // Sent, cleared, or another conversation: the words belong nowhere any more.
    if (!this.box.isConnected || this.box.disabled || this.box.value !== this.written) return this.on.end();
    if (Date.now() - this.lastWord > FORGOTTEN_MS) return this.on.end('The microphone is off, because Milo heard nothing for a minute.');
    if (!this.toldQuiet && this.loudest < 0.0005 && Date.now() - this.lastWord > 5000) {
      this.toldQuiet = true;
      this.on.quiet();
    }
    this.sending = true;
    try {
      const heard = await request('voice.audio', { id: this.id, pcm: this.take(), cut: this.cut });
      if (heard.ready) this.on.ready();
      if (!this.over) this.write(heard);
    } catch (e) {
      if (!this.over) this.on.end((e as Error).message);
    } finally {
      this.sending = false;
    }
  }
  private hold() {
    clearInterval(this.writer);
    return this.coming.splice(0);
  }
  /** Writes what was heard. While the user speaks, new words come one by one; the last ones come at once. */
  private write({ text, cut }: { text: string; cut: number }, atOnce = false) {
    if (cut !== this.cut || (text === this.shown && !(atOnce && this.coming.length)) || !this.box.isConnected || this.box.value !== this.written) return;
    const was = this.shown.split(/(?=\s)/).slice(0, this.coming.length ? -this.coming.length : undefined);
    this.hold();
    this.shown = text;
    this.lastWord = Date.now();
    const words = text.split(/(?=\s)/);
    let same = 0;
    while (same < was.length && same < words.length && was[same] === words[same]) same++;
    // Words that were only heard better change where they stand; the text never gets shorter and grows again.
    let n = Math.max(same + 1, Math.min(was.length, words.length));
    if (atOnce || isStill() || words.length <= n) return this.put(text);
    this.put(words.slice(0, n).join(''));
    this.coming = words.slice(n);
    this.writer = window.setInterval(() => {
      if (!this.box.isConnected || this.box.value !== this.written) return void this.hold();
      this.coming.shift();
      this.put(words.slice(0, ++n).join(''));
      if (!this.coming.length) clearInterval(this.writer);
    }, Math.min(70, 420 / this.coming.length));
  }
  private put(text: string) {
    const head = this.before + (this.before && text && !/\s$/.test(this.before) ? ' ' : '') + text;
    this.at = head.length;
    this.written = head + (this.after && text && !/^[\s.,;:!?)]/.test(this.after) ? ' ' : '') + this.after;
    setValue.call(this.box, this.written);
    this.box.setSelectionRange(head.length, head.length);
    this.box.dispatchEvent(new Event('input', { bubbles: true }));
    if (!this.after) this.box.scrollTop = this.box.scrollHeight;
  }
  private quit() {
    this.over = true;
    clearInterval(this.timer);
    this.mic?.stop();
  }
  /** Turns the microphone off and writes the last words. */
  async finish() {
    this.quit();
    try {
      let problem: Error | null = null;
      if (this.pieces.length) await request('voice.audio', { id: this.id, pcm: this.take(), cut: this.cut }).catch((e: Error) => void (problem = e));
      const last = await request('voice.stop', { id: this.id });
      if (problem && !last.problem) throw problem;
      this.write(last, true);
      if (last.problem) throw Error(last.problem);
    } finally {
      this.box.removeEventListener('input', this.typed);
    }
  }
  /** Leaves without another word. */
  drop() {
    this.quit();
    this.hold();
    this.box.removeEventListener('input', this.typed);
    if (this.id) void request('voice.stop', { id: this.id }).catch(() => {});
  }
}

let current: { stop: () => void } | null = null;
/** Closing the window ends listening: Milo goes on working, but not hearing. */
if (typeof window !== 'undefined') window.milo?.onPush?.((p) => p.type === 'hidden' && current?.stop());
// Ctrl+Shift+M speaks into the message box that has the cursor, or the first one in view.
window.addEventListener('keydown', (e) => {
  if (!e.ctrlKey || !e.shiftKey || e.altKey || e.repeat || e.key.toLowerCase() !== 'm' || document.querySelector('dialog[open]')) return;
  const mics = [...document.querySelectorAll<HTMLButtonElement>('.voice-button')].filter((b) => b.offsetParent);
  const mic = mics.find((b) => b.classList.contains('is-on')) || mics.find((b) => b.form?.contains(document.activeElement)) || mics[0];
  if (!mic) return;
  e.preventDefault();
  mic.click();
});

/** Bubbles from the microphone when it begins and when it is done; `detail` says which. */
export const VOICE_EVENT = 'milo:voice';

/** The microphone of a message box. It works with the text field of the form it stands in. */
export function VoiceButton() {
  const { notify } = useMilo();
  const button = useRef<HTMLButtonElement>(null);
  const talk = useRef<Dictation | null>(null);
  const [state, setState] = useState<'off' | 'starting' | 'on' | 'ending'>('off');
  const [blocked, setBlocked] = useState(false);
  const [offer, setOffer] = useState<VoiceSetup | null>(null);
  const [since, setSince] = useState(0);
  const [, tick] = useState(0);
  const [loaded, setLoaded] = useState(false);
  /** The online service that hears this recording, by its name. */
  const [far, setFar] = useState('');
  const loud = useRef<Loudness>({ now: 0 });
  /** For a moment after the end: whether the words arrived. */
  const [told, setTold] = useState<'' | 'done' | 'failed'>('');
  const box = () => button.current?.form?.querySelector('textarea') || null;
  const live = useRef(state);
  live.current = state;
  // The panels decide when a message box can be used; the microphone follows.
  useLayoutEffect(() => {
    const now = Boolean(box()?.disabled);
    if (now !== blocked) setBlocked(now);
  });
  useEffect(() => {
    if (state !== 'on') return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [state]);

  useLayoutEffect(() => void button.current?.dispatchEvent(new CustomEvent(VOICE_EVENT, { bubbles: true, detail: state !== 'off' })), [state]);
  // The microphone opens into the wave and closes again, from the place where it stands.
  useGlide(button, state, 'width');
  useEffect(() => {
    if (!told) return;
    const t = setTimeout(() => setTold(''), TOLD_MS);
    return () => clearTimeout(t);
  }, [told]);

  // The message box shows that it listens; while no word is there yet, it says what to do.
  useLayoutEffect(() => {
    const field = box();
    const form = field?.form;
    if (!field || !form || state === 'off') return;
    const said = field.placeholder;
    form.dataset.voice = state;
    if (state === 'starting') field.placeholder = 'Turning the microphone on…';
    if (state === 'on') field.placeholder = far ? `Listening. ${far} writes your words down at each pause…` : loaded ? 'Listening. Just speak…' : 'Getting ready. You can speak already…';
    return () => {
      delete form.dataset.voice;
      field.placeholder = said;
    };
  }, [state, loaded, far]);

  const finish = async (why?: string) => {
    const mine = talk.current;
    if (!mine || live.current === 'ending') return;
    setState((live.current = 'ending'));
    let problem = why;
    try {
      await mine.finish();
    } catch (e) {
      problem = (e as Error).message;
    }
    if (talk.current !== mine) return;
    talk.current = null;
    current = null;
    setTold(problem ? 'failed' : 'done');
    setState((live.current = 'off'));
    if (problem) notify(problem, true);
  };
  const start = async () => {
    const field = box();
    if (!field || field.disabled || live.current !== 'off') return;
    setOffer(null);
    setState((live.current = 'starting'));
    setLoaded(false);
    setTold('');
    loud.current.now = 0;
    try {
      const view = await request('voice.view', undefined);
      const service = view.online.use;
      setFar(service ? ONLINE_VOICES[service].name : '');
      if (service) setLoaded(true);
      else if (view.state !== 'ready') {
        setState((live.current = 'off'));
        return setOffer(view);
      }
      current?.stop();
      // On a phone that would open the keyboard, which nobody needs who speaks.
      if (!onPhone) field.focus();
      const mine = new Dictation(field, {
        level: (n) => {
          // The wave follows it; the edge of the message box glows with it.
          loud.current.now = n;
          field.form?.style.setProperty('--voice', n.toFixed(2));
        },
        ready: () => setLoaded(true),
        quiet: () => notify(onPhone ? 'Milo hears nothing. Check that no other app uses the microphone.' : 'Milo hears nothing. Check that the right microphone is chosen in Windows and that it is not muted.', true),
        end: (why) => void finish(why),
      });
      talk.current = mine;
      current = { stop: () => void finish() };
      await mine.start();
      if (talk.current !== mine) return mine.drop();
      setSince(Date.now());
      setState((live.current = 'on'));
      if (onPhone && document.visibilityState === 'hidden') void finish();
    } catch (e) {
      talk.current?.drop();
      talk.current = null;
      current = null;
      setTold('failed');
      setState((live.current = 'off'));
      notify((e as Error).message, true);
    }
  };
  useEffect(() => {
    const form = button.current?.form;
    if (!form) return;
    // Sending while speaking waits for the last words and then sends all of it.
    const submit = (e: Event) => {
      if (live.current === 'off') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (live.current !== 'on') return;
      void finish().then(() => setTimeout(() => form.isConnected && form.querySelector<HTMLButtonElement>('button:not([type="button"])')?.click(), 50));
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || live.current !== 'on') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      void finish();
    };
    // Out of sight the phone does not listen.
    const hidden = () => onPhone && document.visibilityState === 'hidden' && live.current === 'on' && void finish();
    document.addEventListener('visibilitychange', hidden);
    form.addEventListener('submit', submit, true);
    form.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      form.removeEventListener('submit', submit, true);
      form.removeEventListener('keydown', key, true);
      if (talk.current) current = null;
      talk.current?.drop();
      talk.current = null;
    };
  }, []);

  const on = state === 'on';
  const seconds = Math.max(0, Math.floor((Date.now() - since) / 1000));
  const label = on ? 'Stop voice typing' : state === 'ending' ? 'Writing the last words' : 'Speak your message';
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`voice-button${state === 'off' ? (told ? ` is-${told}` : '') : ` is-open is-${state}`}`}
        aria-label={label}
        aria-pressed={on}
        title={onPhone ? label : `${label} (Ctrl+Shift+M)`}
        disabled={state === 'starting' || state === 'ending' || (blocked && state === 'off')}
        onPointerEnter={() => state === 'off' && void request('voice.warm', undefined).catch(() => {})}
        onClick={() => (on ? void finish() : offer ? setOffer(null) : void start())}
      >
        {state !== 'off' && <>
          <span className="voice-words">{on && loaded ? <><span>Listening </span>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</> : state === 'ending' ? 'Writing…' : 'Getting ready'}</span>
          <VoiceWave loud={loud} busy={!on} />
        </>}
        <span className="voice-mark" aria-hidden="true">{on ? <Square size={12} fill="currentColor" /> : told === 'done' && state === 'off' ? <Check size={18} strokeWidth={2.6} /> : <Mic size={18} />}</span>
      </button>
      {offer && button.current && (
        <ComposerPopover anchor={button.current} close={() => setOffer(null)} title="Voice typing">
          <div className="voice-offer">
            {onPhone ? <p>{offer.state === 'missing' ? 'Your computer writes down what you say. Set voice typing up there first: Settings, General, Voice typing. It is free.' : offer.state === 'ready' ? 'Your computer is ready.' : 'Your computer is still downloading what it needs. Try again in a few minutes.'}</p> : <>
            <p>Speak, and Milo writes your words into the message box. You can correct them before you send.</p>
            <p>It is free and works on this computer. What you say is not sent anywhere or saved. It understands English.</p>
            <VoiceDownload view={offer} change={setOffer} />
            {offer.state === 'missing' && (
              <p>
                Or use a free online service, without a download and in about 100 languages.{' '}
                <button type="button" className="media-link" onClick={() => (setOffer(null), window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'general', target: '#voice-typing' } })))}>Choose one</button>
              </p>
            )}
            </>}
            {offer.state === 'ready' && <Button type="button" variant="primary" onClick={() => void start()}>Start speaking</Button>}
          </div>
        </ComposerPopover>
      )}
    </>
  );
}
