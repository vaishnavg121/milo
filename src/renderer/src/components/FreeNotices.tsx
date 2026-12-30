import { useEffect, useState } from 'react';
import { FileText, KeyRound, X } from 'lucide-react';
import { keyWords, termsWords, type FreeNotices as Notices } from '../../../shared/freeNotices';
import { getFreeModels } from '../modelChoice';
import { request } from '../state';

const LOOK_MS = 60_000;
/** Keys that run out and services that changed their rules, in the sidebar until the user puts them away. */
export function FreeNotices({ onPhone }: { onPhone?: boolean }) {
  const [all, setAll] = useState<Notices | null>(null);
  useEffect(() => {
    let live = true;
    const look = () => void request('free.notices', {}).then((n) => live && setAll(n)).catch(() => {});
    look();
    const timer = setInterval(look, LOOK_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  const later = (service: string) => void request('free.later', { service }).then(setAll).catch(() => {});
  // The phone cannot answer, so it is not asked.
  const told = all?.keys.filter((n) => n.stage !== 'ask') || [];
  // One question at a time.
  const keys = onPhone ? told : [...told, ...(all?.keys.filter((n) => n.stage === 'ask').slice(0, 1) || [])];
  if (!all || (!keys.length && !all.terms.length)) return null;
  return (
    <div className="auto-popups free-notices" role="status">
      {keys.map((n) => (
        <article className="auto-popup is-login" key={n.service}>
          <KeyRound size={16} aria-hidden="true" />
          {onPhone ? <div className="auto-popup-body"><strong>{keyWords(n)}</strong><span>Put in a new one at your computer.</span></div>
            : <button type="button" className="auto-popup-body" title={keyWords(n)} onClick={() => getFreeModels('opencode')}><strong>{keyWords(n)}</strong><span>{n.stage === 'ask' ? 'Say it once, and Milo reminds you before that day' : 'Put in a new one'}</span></button>}
          <button type="button" className="auto-popup-close" aria-label={`Dismiss: ${keyWords(n)}`} onClick={() => later(n.service)}><X size={14} aria-hidden="true" /></button>
        </article>
      ))}
      {all.terms.map((n) => (
        <article className="auto-popup is-login" key={n.url}>
          <FileText size={16} aria-hidden="true" />
          {onPhone ? <div className="auto-popup-body"><strong>{termsWords(n)}</strong><span>Read them on your computer.</span></div>
            : <button type="button" className="auto-popup-body" title={termsWords(n)} onClick={() => void request('free.page', { source: n.service, terms: n.url }).catch(() => {})}><strong>{termsWords(n)}</strong><span>Read them on its page</span></button>}
          <button type="button" className="auto-popup-close" aria-label={`Dismiss: ${termsWords(n)}`} onClick={() => later(n.service)}><X size={14} aria-hidden="true" /></button>
        </article>
      ))}
    </div>
  );
}
