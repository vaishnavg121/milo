import type { AgentModel } from '../../../shared/agent';
import { goodAt, PRIVACY, privacyOf } from '../../../shared/workModels';

export type FreeModel = Pick<AgentModel, 'providerId' | 'id' | 'local' | 'rests'>;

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
