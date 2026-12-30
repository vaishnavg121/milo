/**
 * OpenCode finds Ollama and LM Studio by itself at their usual addresses on this computer, and a test that asks "every
 * free model" would then load a real one onto the owner's graphics card. Importing this file points both somewhere
 * else; `standIns` puts a test's own programs there. Every test that starts the real OpenCode needs it.
 */
const NOWHERE = 'http://127.0.0.1:9';
export function standIns(origins: { ollama?: string; lmstudio?: string } = {}) {
  const provider = (name: string, origin = NOWHERE) => ({ name, settings: { baseURL: `${origin}/v1` } });
  // While the owner's own programs run, OpenCode still lists their models: without a stand-in it may not use them.
  // OpenCode offers free models of its own service to everyone, and Milo mode uses them. A test talks to nobody outside.
  const off = [...(['ollama', 'lmstudio'] as const).filter((n) => !origins[n]), 'opencode'].map((resource) => ({ action: 'provider.use', resource, effect: 'deny' }));
  process.env.OPENCODE_CONFIG_CONTENT = JSON.stringify({ policies: off, providers: { ollama: provider('Ollama', origins.ollama), lmstudio: provider('LM Studio', origins.lmstudio) } });
}
standIns();
