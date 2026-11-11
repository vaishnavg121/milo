import { modelHealth, type AgentModel, type AgentProviderInfo } from './agent';
export const chatCapable = (m: AgentModel) =>
  !m.capabilities.output.length || m.capabilities.output.includes('text');
export function modelRank(m: AgentModel) {
  const health = modelHealth(m);
  const ready =
    m.inProject &&
    m.enabled &&
    m.auth !== 'required' &&
    chatCapable(m) &&
    ['VERIFIED', 'CONFIGURED'].includes(health);
  if (ready) return m.favorite ? 0 : m.recentAt ? 1 : health === 'VERIFIED' ? 2 : 3;
  return health === 'UNAVAILABLE' || !chatCapable(m)
    ? 7
    : health === 'ERROR'
      ? 6
      : health === 'UNKNOWN'
        ? 5
        : 4;
}
export function compareModels(a: AgentModel, b: AgentModel) {
  return (
    modelRank(a) - modelRank(b) ||
    (b.recentAt || '').localeCompare(a.recentAt || '') ||
    a.providerId.localeCompare(b.providerId) ||
    a.name.localeCompare(b.name) ||
    a.id.localeCompare(b.id)
  );
}
export function compareProviders(a: AgentProviderInfo, b: AgentProviderInfo) {
  const rank = (p: AgentProviderInfo) =>
    p.enabled === false
      ? 3
      : p.auth === 'configured' || p.connected === true
        ? 0
        : p.inProject
          ? 1
          : 2;
  return rank(a) - rank(b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}
