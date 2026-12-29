import type { CodingRuntime } from '../../shared/antigravity';
import type { CliRoute, CliRuntimeId } from '../../shared/runtimes';
import { draftChoices } from './openCodeDraft';
import { request } from './state';

export const isCli = (runtime: CodingRuntime): runtime is CliRuntimeId => runtime === 'codex' || runtime === 'claude-code' || runtime === 'cursor';
/** What the user picked: `providerId` only for OpenCode, `route` (the account) only for the others. No effort: the model's own. */
export type ModelChoice = { id: string; providerId?: string; effort?: string; route?: CliRoute };

/** Gives a conversation the model that was chosen for it, once `runtime` handles it. */
export async function applyChoice(chatId: string, runtime: CodingRuntime, choice: ModelChoice | null) {
  if (!choice) return;
  if (isCli(runtime)) await request('cliRuntime.configure', { runtime, chatId, model: choice.id, effort: choice.effort, ...(choice.route ? { route: choice.route } : {}) });
  else if (runtime === 'opencode' && choice.providerId) draftChoices.set(chatId, { providerId: choice.providerId, modelId: choice.id, agentId: draftChoices.get(chatId)?.agentId || '', variantId: choice.effort || null });
}

/** The part of the settings where free services are connected, with a way back to this conversation. */
export const getFreeModels = (runtime: string) =>
  void window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models', target: '#free-models', returnToConversation: true, runtime } }));
