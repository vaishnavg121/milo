import { useEffect, useState } from 'react';
import { request } from './state';

/** The conversations with an agent at work, and those that wait for the user. The same rows as on Milo's home. */
export function useAtWork(every = 3000): Record<string, 'works' | 'asks'> {
  const [now, setNow] = useState('{}');
  useEffect(() => {
    let live = true;
    const read = () => {
      if (document.visibilityState !== 'visible') return;
      void request('home.agents', undefined).then(
        (rows) => {
          const next: Record<string, 'works' | 'asks'> = {};
          for (const r of rows) if (next[r.chatId] !== 'asks') next[r.chatId] = r.asks ? 'asks' : 'works';
          // The same text is the same state: the sidebar is drawn again only when something changed.
          if (live) setNow(JSON.stringify(next));
        },
        () => {},
      );
    };
    read();
    const t = setInterval(read, every);
    document.addEventListener('visibilitychange', read);
    return () => {
      live = false;
      clearInterval(t);
      document.removeEventListener('visibilitychange', read);
    };
  }, [every]);
  return JSON.parse(now) as Record<string, 'works' | 'asks'>;
}
