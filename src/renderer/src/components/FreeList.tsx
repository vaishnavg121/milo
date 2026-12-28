import type { ReactNode } from 'react';
import type { AgentModel } from '../../../shared/agent';
import { ONLINE_SOURCES, serviceLimits } from '../../../shared/freeSources';
import { goodAt, PRIVACY, privacyOf } from '../../../shared/workModels';

export type FreeModel = Pick<AgentModel, 'providerId' | 'id' | 'local' | 'rests'>;
const clock = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });

/** What a free model is good at, and who may see what it is given. */
export function FreeFacts({ model }: { model: FreeModel }) {
  const id = `${model.providerId}/${model.id}`;
  const privacy = privacyOf(id, Boolean(model.local));
  return (
    <small className="free-facts">
      {goodAt(id)} <span className={`free-label is-${privacy}`} title={PRIVACY[privacy].about}>{PRIVACY[privacy].name}</span>
    </small>
  );
}

/** Free models, grouped by the service they come from. A service at its limit says when it goes on. */
export function FreeGroups<T extends FreeModel>({ models, nameOf, row }: { models: T[]; nameOf: (provider: string) => string; row: (model: T) => ReactNode }) {
  const services = [...new Set(models.map((m) => m.providerId))].sort((a, b) => place(a) - place(b) || nameOf(a).localeCompare(nameOf(b)));
  return services.map((id) => {
    const own = models.filter((m) => m.providerId === id);
    const rests = own.find((m) => m.rests)?.rests;
    return (
      <div role="group" aria-label={nameOf(id)} key={id} className={rests ? 'free-group is-resting' : 'free-group'}>
        <small className="quick-group-label">{nameOf(id)}</small>
        <small className="free-group-limits">{rests ? `Its free limit is used up until ${clock(rests)}.` : own[0].local ? 'Without limits.' : serviceLimits(id)}</small>
        {own.map(row)}
      </div>
    );
  });
}
const place = (id: string) => {
  const at = ONLINE_SOURCES.findIndex((s) => s.id === id);
  return at < 0 ? 99 : at;
};
