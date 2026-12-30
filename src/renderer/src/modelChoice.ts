import type { CodingRuntime } from '../../shared/antigravity';
import type { CliRoute, CliRuntimeId } from '../../shared/runtimes';
import { draftChoices, pickedModels } from './openCodeDraft';
import { request } from './state';

export const isCli = (runtime: CodingRuntime): runtime is CliRuntimeId => runtime === 'codex' || runtime === 'claude-code' || runtime === 'cursor';
/** What the user picked: `providerId` only for OpenCode, `route` (the account) only for the others. No effort: the model's own. */
export type ModelChoice = { id: string; providerId?: string; effort?: string; route?: CliRoute };

/** Gives a conversation the model that was chosen for it, once `runtime` handles it. */
export async function applyChoice(chatId: string, runtime: CodingRuntime, choice: ModelChoice | null) {
  if (!choice) return;
  if (isCli(runtime)) await request('cliRuntime.configure', { runtime, chatId, model: choice.id, effort: choice.effort, ...(choice.route ? { route: choice.route } : {}) });
  else if (runtime === 'opencode' && choice.providerId) {
    const picked = { providerId: choice.providerId, modelId: choice.id, variantId: choice.effort || null };
    draftChoices.set(chatId, { ...picked, agentId: draftChoices.get(chatId)?.agentId || '' });
    pickedModels.set(chatId, picked);
  }
}

/** Whether the settings should show "Connect all free services" as soon as they are there. */
export const connectAll = { wanted: false };
/** The window where all free services are connected, over the settings, with a way back to this conversation. */
export const getFreeModels = (runtime: string) => {
  connectAll.wanted = true;
  window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models', target: '#free-models', returnToConversation: true, runtime } }));
};
