import { AccountPanel } from './AccountPanel';

export { antigravityProgress } from './AccountPanel';

/** Antigravity CLI's Google account: the shared account panel (kept for existing callers). */
export function AntigravityAccountCard({
  compact = false,
  titled = !compact,
  onLaunched,
}: {
  compact?: boolean;
  titled?: boolean;
  onLaunched?: () => void;
}) {
  return <AccountPanel runtime="antigravity" compact={compact} titled={titled} onLaunched={onLaunched} />;
}
