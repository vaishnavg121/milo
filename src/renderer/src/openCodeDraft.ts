/** What was chosen for an OpenCode conversation that has not started yet, kept while its panel is closed. */
export const draftChoices = new Map<string, { providerId: string; modelId: string; agentId: string; variantId: string | null }>();
/** A model picked for a conversation that OpenCode worked in before. Its session takes it over as soon as it is open again. */
export const pickedModels = new Map<string, { providerId: string; modelId: string; variantId: string | null }>();
