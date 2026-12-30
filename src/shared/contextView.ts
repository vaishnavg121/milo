import type { AgentModel, AgentSession } from './agent';
/** A share in whole percent. */
export const whole = (n: number) => Math.min(100, Math.max(0, Math.round(n)));
/** The colour of what is left, in percent: plenty, getting less, nearly gone. */
export const leftTone = (left: number) => (whole(left) <= 15 ? 'danger' : whole(left) <= 40 ? 'warning' : 'good');
export function contextView(
  session: AgentSession | null | undefined,
  model: AgentModel | undefined,
  connected: boolean,
  draft: boolean,
) {
  const u = session?.contextUsage;
  const known = Boolean(
    u &&
    u.providerId === model?.providerId &&
    u.modelId === model?.id &&
    Number.isFinite(u.used) &&
    u.used > 0,
  );
  const limit =
    model?.contextLimit && Number.isFinite(model.contextLimit) && model.contextLimit > 0
      ? model.contextLimit
      : null;
  const stale =
    !connected ||
    draft ||
    !!u?.stale ||
    (!!session && ['running', 'permission', 'disconnected', 'stopping'].includes(session.state));
  const percent = known && limit ? (u!.used / limit) * 100 : null;
  return {
    usage: known ? u : null,
    limit,
    stale,
    percent,
    remaining: known && limit ? Math.max(0, limit - u!.used) : null,
    tone:
      percent !== null && !stale
        ? percent >= 95
          ? 'danger'
          : percent >= 80
            ? 'warning'
            : 'normal'
        : 'normal',
  };
}
