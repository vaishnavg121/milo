import { ArrowLeft, ClipboardPaste, QrCode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, IconButton } from '../../src/renderer/src/components/ui';
import { Milo } from '../../src/renderer/src/mascot/Milo';
import { leave, pair, usePlace } from './bridge';
import { useTrouble } from './network';
import { TroubleHelp } from './Trouble';

export const WHY = {
  code: 'This code was already used, or its five minutes are over. Show a new one on your computer.',
  declined: 'Your computer did not add this phone.',
  unknown: 'This phone is no longer on your computer’s list. Add it again.',
  version: 'Milo on this phone and Milo on your computer do not fit together. Update both.',
  off: 'Phone access is switched off on your computer. Turn it on in Settings > Phone.',
};

/** Before there is a computer: how to add this phone to one. */
export function Connect({ back }: { back: () => void }) {
  const { host, removed, adding, link } = usePlace();
  const trouble = useTrouble();
  const [way, setWay] = useState<'start' | 'scan' | 'paste'>('start');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  function read(code: string) {
    if (!pair(code)) return setError('This is not a code from Milo. It is in Settings > Phone on your computer.'), false;
    setError('');
    setWay('start');
    return true;
  }
  if (link.at === 'confirm')
    return (
      <Welcome move="think" title={`Say yes on ${host?.name || 'your computer'}`}>
        <p>Milo there asks whether to add this phone. Check that it shows the same number:</p>
        <strong className="phone-number" aria-label="Check number">{link.check.slice(0, 3)} {link.check.slice(3)}</strong>
        <Button onClick={() => void leave()}>Cancel</Button>
      </Welcome>
    );
  if (adding && (link.at === 'connecting' || link.at === 'away'))
    return (
      <Welcome move="run" title={`Looking for ${host?.name || 'your computer'}…`}>
        {link.at === 'away' && trouble && <TroubleHelp trouble={trouble} name={host?.name || 'your computer'} />}
        {link.at === 'away' && !trouble && (
          <p>{host?.relay ? 'It does not answer yet. Keep Milo open there, with phone access on.' : 'It does not answer yet. Keep Milo open there, and connect this phone to the same Wi-Fi.'}</p>
        )}
        <Button onClick={() => void leave()}>Cancel</Button>
      </Welcome>
    );
  if (way === 'scan') return <Scan read={read} error={error} back={() => { setError(''); setWay('start'); }} />;
  const refused = link.at === 'refused' ? link.why : removed ? 'unknown' : null;
  return (
    <Welcome move={refused ? 'puzzled' : 'wave'} title={refused === 'off' ? 'Phone access is off' : 'Milo on your phone'}>
      <p>{refused ? WHY[refused] : 'Talk to your agents and steer your projects from here. Everything runs on your computer.'}</p>
      {!refused && (
        <ol className="phone-steps">
          <li>Join the same Wi-Fi as your computer, then open Milo there.</li>
          <li>Go to Settings, then Phone, and turn on phone access.</li>
          <li>Choose “Show the code” and scan it here. Compare the six digits on both screens.</li>
        </ol>
      )}
      {error && <p className="inline-error" role="alert">{error}</p>}
      {way === 'paste' ? (
        <form
          className="phone-paste"
          onSubmit={(e) => {
            e.preventDefault();
            read(text);
          }}
        >
          <textarea autoFocus aria-label="Code from your computer" placeholder="milo://pair#…" value={text} onChange={(e) => setText(e.target.value)} rows={3} spellCheck={false} autoCapitalize="off" />
          <Button variant="primary" disabled={!text.trim()}>Connect</Button>
          <Button type="button" onClick={() => { setError(''); setWay('start'); }}>Back</Button>
        </form>
      ) : (
        <div className="phone-ways">
          {refused === 'off' && <Button variant="primary" onClick={() => void location.reload()}>Try again</Button>}
          <Button variant={refused === 'off' ? 'secondary' : 'primary'} onClick={() => setWay('scan')}><QrCode size={18} aria-hidden="true" /> Scan the code</Button>
          <Button onClick={() => setWay('paste')}><ClipboardPaste size={16} aria-hidden="true" /> Paste the code instead</Button>
          <Button onClick={() => (adding ? void leave() : back())}>Not now</Button>
        </div>
      )}
    </Welcome>
  );
}

function Welcome({ move, title, children }: { move: 'wave' | 'run' | 'think' | 'puzzled'; title: string; children: React.ReactNode }) {
  return (
    <main className="phone-shell phone-welcome">
      <Milo size={8} move={move} />
      <h1>{title}</h1>
      {children}
    </main>
  );
}

/** Reads the code with the camera. The pictures are looked at here and kept nowhere. */
export function Scan({ read, error, back }: { read: (code: string) => boolean; error: string; back: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState('');
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    let live = true;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout>;
    void (async () => {
      const { default: find } = await import('jsqr');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      const view = video.current;
      if (!live || !view) return stream.getTracks().forEach((t) => t.stop());
      view.srcObject = stream;
      await view.play();
      const canvas = document.createElement('canvas');
      const pen = canvas.getContext('2d', { willReadFrequently: true })!;
      let last = '';
      const look = () => {
        if (!live) return;
        // The square in the middle, which is also what the frame on the screen shows.
        const side = Math.min(view.videoWidth, view.videoHeight);
        if (side) {
          canvas.width = canvas.height = Math.min(side, 720);
          pen.drawImage(view, (view.videoWidth - side) / 2, (view.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
          const found = find(pen.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' })?.data;
          if (found && found !== last) {
            last = found;
            if (latest.current(found)) return;
          }
        }
        timer = setTimeout(look, 140);
      };
      look();
    })().catch((e: Error) => {
      if (live) setProblem(e.name === 'NotAllowedError' ? 'Milo may not use the camera. Allow it in your phone’s settings, or paste the code instead.' : 'The camera could not be opened. Paste the code instead.');
    });
    return () => {
      live = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <main className="phone-shell phone-scan">
      <header className="phone-top">
        <IconButton label="Back" onClick={back}><ArrowLeft size={20} aria-hidden="true" /></IconButton>
        <h1>Scan the code</h1>
      </header>
      <div className="phone-camera">
        <video ref={video} muted playsInline aria-label="Camera" />
        <i aria-hidden="true" />
      </div>
      <p>{problem || error ? <span className="inline-error" role="alert">{problem || error}</span> : 'Point the camera at the code in Settings > Phone on your computer.'}</p>
    </main>
  );
}
