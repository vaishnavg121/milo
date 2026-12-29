import { useEffect, useState, type ReactNode } from 'react';
import { CircleStop, FolderSync, Info, TriangleAlert, WifiOff } from 'lucide-react';

const ICON = { stopped: CircleStop, interrupted: TriangleAlert, error: TriangleAlert, info: Info, offline: WifiOff, project: FolderSync };

/** A note from Milo inside a conversation: clearly not something the agent or the user wrote. */
export function ChatNotice({ tone, title, children, role, limit }: { tone: keyof typeof ICON; title: string; children?: ReactNode; role?: 'note' | 'alert' | 'status'; /** It tells of a limit, so the message above need not tell the same. */ limit?: boolean }) {
  const Icon = ICON[tone];
  return (
    <div className={`chat-notice is-${tone}${limit ? ' is-limit' : ''}`} role={role || 'note'}>
      <Icon size={15} aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        {children ? <div className="chat-notice-text">{children}</div> : null}
      </div>
    </div>
  );
}

export function useOffline() {
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return offline;
}

/** Shown while an agent works without a connection. The programs retry by themselves. */
export function OfflineNotice({ name }: { name: string }) {
  return (
    <ChatNotice tone="offline" title="Waiting for the internet" role="status">
      This computer is offline. Your message is not lost: {name} goes on when the connection is back. Press Stop to end this turn.
    </ChatNotice>
  );
}
export const offlineStatus = (name: string, live: boolean) => (live ? `Offline. ${name} is waiting for the internet.` : 'You are offline. Messages need an internet connection.');
