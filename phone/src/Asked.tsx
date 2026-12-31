import { useState } from 'react';
import { Button, Dialog } from '../../src/renderer/src/components/ui';
import { runtimeLabel } from '../../src/shared/runtimes';
import { sendCode, useAsked } from './manage';

/** What the computer would ask in a window of its own, and a sign-in that waits there. */
export function Asked() {
  const { question: q, signIn } = useAsked();
  return (
    <>
      {signIn && <SigningIn key={signIn.url} at={signIn} />}
      {q && (
        <Dialog title={q.title} close={() => q.answer(q.cancel)}>
          {q.message && <p>{q.message}</p>}
          {q.detail && <p className="phone-detail">{q.detail}</p>}
          <div className="dialog-actions">
            {q.buttons.map((name, i) => (
              <Button key={name} data-tone={q.serious && i !== q.cancel ? 'destructive' : undefined} variant={i !== q.cancel && !q.serious ? 'primary' : undefined} onClick={() => q.answer(i)}>{name}</Button>
            ))}
          </div>
        </Dialog>
      )}
    </>
  );
}

function SigningIn({ at }: { at: NonNullable<ReturnType<typeof useAsked>['signIn']> }) {
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const name = runtimeLabel[at.runtime];
  const open = () => {
    if (at.code) void navigator.clipboard.writeText(at.code).catch(() => {});
    window.open(at.url, '_blank', 'noopener');
  };
  const finish = () => {
    setError('');
    void sendCode(at.route, code).then(() => (setSent(true), setCode('')), (e: Error) => setError(e.message));
  };
  return (
    <Dialog title={`Sign in to ${name}`} close={at.stop}>
      {at.code && (
        <>
          <p>Open the page and type this code there. Milo copies it for you.</p>
          <p className="phone-code" aria-label="Sign-in code">{at.code}</p>
        </>
      )}
      {at.paste && <p>Open the page, sign in and copy the code it shows. Then paste it here.</p>}
      {!at.code && !at.paste && <p>Open the page and sign in there. Your computer notices by itself.</p>}
      <div className="dialog-actions"><Button variant="primary" onClick={open}>{at.code ? 'Copy the code and open the page' : 'Open the sign-in page'}</Button></div>
      {at.paste && !sent && (
        <form className="phone-paste" onSubmit={(e) => { e.preventDefault(); finish(); }}>
          <input aria-label="Code from the page" placeholder="Code from the page" autoComplete="off" autoCapitalize="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
          <Button type="submit" disabled={!code.trim()}>Finish</Button>
        </form>
      )}
      <p role="status" className="muted">{sent ? 'Your computer checks the code…' : `${name} on your computer waits for you, up to 10 minutes.`}</p>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <div className="dialog-actions"><Button onClick={at.stop}>Cancel</Button></div>
    </Dialog>
  );
}
