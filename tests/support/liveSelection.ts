import type { AgentModel } from '../../src/shared/agent';

// Catalogue order is never authorization to make a live request.
export function selectLiveModel(models: AgentModel[], reference: string | undefined) {
  if (!reference)
    throw Error('Set MILO_LIVE_MODEL to the explicitly approved provider/model#variant.');
  const [identity, variant, extra] = reference.split('#');
  const slash = identity.indexOf('/');
  if (slash < 1 || extra !== undefined || variant === '')
    throw Error('Invalid live model reference.');
  const providerId = identity.slice(0, slash),
    modelId = identity.slice(slash + 1);
  if (providerId !== 'nvidia')
    throw Error('This probe is restricted to the authorized NVIDIA provider.');
  const model = models.find((m) => m.providerId === providerId && m.id === modelId);
  if (!model?.inProject || !model.enabled || model.auth !== 'configured')
    throw Error('The exact approved model is not configured and enabled in this project.');
  if (model.inputCost !== 0 || model.outputCost !== 0)
    throw Error('Live tests refuse paid or unknown-price models.');
  if (!model.capabilities.input.includes('text') || !model.capabilities.output.includes('text'))
    throw Error('The selected model must support text input/output.');
  const variantId = variant && variant !== 'default' ? variant : null;
  if (variantId && !model.variants.includes(variantId))
    throw Error('Unsupported approved variant.');
  return { model, providerId, modelId, variantId };
}
