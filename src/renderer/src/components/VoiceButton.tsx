import { Mic } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { VoiceView } from '../../../shared/voice';
import { request, useMilo } from '../state';
import { capture, microphoneProblem, type Capture } from '../voiceCapture';
import { ComposerPopover } from './ComposerPopover';
import { Button } from './ui';
import { VoiceDownload } from './VoiceDownload';

/** Without a new word for this long, the microphone was probably forgotten. */
const FORGOTTEN_MS = 60_000;
const SEND_MS = 200;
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
  private written: string;
  private over = false;
  private lastWord = Date.now();
  private loudest = 0;
  private toldQuiet = false;
  constructor(private box: HTMLTextAreaElement, private on: { level: (n: number) => void; quiet: () => void; end: (why?: string) => void }) {
    this.written = box.value;
    this.anchor();
  }
  private anchor() {
    this.before = this.box.value.slice(0, this.box.selectionStart);
    this.after = this.box.value.slice(this.box.selectionEnd);
    this.shown = '';
    this.written = this.box.value;
  }
  /** The user typed while speaking: the words so far are theirs now, and new ones go where the cursor is. */
  private typed = (e: Event) => {
    if (!e.isTrusted) return;
    this.cut++;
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
    this.on.level(Math.min(1, loud * 8));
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
      if (!this.over) this.write(heard);
    } catch (e) {
      if (!this.over) this.on.end((e as Error).message);
    } finally {
      this.sending = false;
    }
  }
  private write({ text, cut }: { text: string; cut: number }) {
    if (cut !== this.cut || text === this.shown || !this.box.isConnected || this.box.value !== this.written) return;
    this.shown = text;
    this.lastWord = Date.now();
    const head = this.before + (this.before && text && !/\s$/.test(this.before) ? ' ' : '') + text;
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
      if (this.pieces.length) await request('voice.audio', { id: this.id, pcm: this.take(), cut: this.cut });
      this.write(await request('voice.stop', { id: this.id }));
    } finally {
      this.box.removeEventListener('input', this.typed);
    }
  }
  /** Leaves without another word. */
  drop() {
    this.quit();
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

/** The microphone of a message box. It works with the text field of the form it stands in. */
export function VoiceButton() {
  const { notify } = useMilo();
  const button = useRef<HTMLButtonElement>(null);
  const talk = useRef<Dictation | null>(null);
  const [state, setState] = useState<'off' | 'starting' | 'on' | 'ending'>('off');
  const [blocked, setBlocked] = useState(false);
  const [offer, setOffer] = useState<VoiceView | null>(null);
  const [since, setSince] = useState(0);
  const [, tick] = useState(0);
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
    setState((live.current = 'off'));
    if (problem) notify(problem, true);
  };
  const start = async () => {
    const field = box();
    if (!field || field.disabled || live.current !== 'off') return;
    setOffer(null);
    setState((live.current = 'starting'));
    try {
      const view = await request('voice.view', undefined);
      if (view.state !== 'ready') {
        setState((live.current = 'off'));
        return setOffer(view);
      }
      current?.stop();
      field.focus();
      const mine = new Dictation(field, {
        level: (n) => button.current?.style.setProperty('--level', n.toFixed(2)),
        quiet: () => notify('Milo hears nothing. Check that the right microphone is chosen in Windows and that it is not muted.', true),
        end: (why) => void finish(why),
      });
      talk.current = mine;
      current = { stop: () => void finish() };
      await mine.start();
      if (talk.current !== mine) return mine.drop();
      setSince(Date.now());
      setState((live.current = 'on'));
    } catch (e) {
      talk.current?.drop();
      talk.current = null;
      current = null;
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
    form.addEventListener('submit', submit, true);
    form.addEventListener('keydown', key, true);
    return () => {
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
        className={`voice-button${state === 'off' ? '' : ` is-${state}`}`}
        aria-label={label}
        aria-pressed={on}
        title={`${label} (Ctrl+Shift+M)`}
        disabled={state === 'starting' || state === 'ending' || (blocked && state === 'off')}
        onClick={() => (on ? void finish() : offer ? setOffer(null) : void start())}
      >
        <span className="voice-mark" aria-hidden="true">{on ? <span className="voice-bars"><i /><i /><i /></span> : <Mic size={18} />}</span>
        {on && <span className="voice-words">Listening {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>}
        {state === 'ending' && <span className="voice-words">Writing…</span>}
      </button>
      {offer && button.current && (
        <ComposerPopover anchor={button.current} close={() => setOffer(null)} title="Voice typing">
          <div className="voice-offer">
            <p>Speak, and Milo writes your words into the message box. You can correct them before you send.</p>
            <p>It is free and works on this computer. What you say is not sent anywhere or saved. It understands English.</p>
            <VoiceDownload view={offer} change={setOffer} />
            {offer.state === 'ready' && <Button type="button" variant="primary" onClick={() => void start()}>Start speaking</Button>}
          </div>
        </ComposerPopover>
      )}
    </>
  );
}
