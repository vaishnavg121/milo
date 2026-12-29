const files = import.meta.glob<string>('../assets/agents/*.svg', { eager: true, query: '?url', import: 'default' });
const url = (name: string) => files[`../assets/agents/${name}.svg`];

const RUNTIME: Record<string, string> = { codex: 'codex', 'claude-code': 'claude', cursor: 'cursor', antigravity: 'antigravity', opencode: 'opencode' };
/** Whose model it is, from its name. OpenCode runs models of many makers, and each has its own logo. */
const MAKERS: [RegExp, string][] = [
  [/nemotron|nvidia/i, 'nvidia'],
  [/claude|anthropic/i, 'claude'],
  [/gemma/i, 'gemma'],
  [/gemini/i, 'gemini'],
  [/qwen|qwq/i, 'qwen'],
  [/laguna|poolside/i, 'poolside'],
  [/deepseek/i, 'deepseek'],
  [/mistral|devstral|codestral|magistral|mixtral/i, 'mistral'],
  [/(?<!o)llama|\bmeta\b/i, 'meta'],
  [/minimax/i, 'minimax'],
  [/kimi|moonshot/i, 'kimi'],
  [/grok|\bxai\b/i, 'grok'],
  [/\bphi\b|phi-\d|microsoft/i, 'microsoft'],
  [/\bglm\b|glm-|zhipu|z\.?ai\b/i, 'zhipu'],
  [/gpt|openai|\bo\d\b/i, 'openai'],
  [/groq/i, 'groq'],
  [/ollama/i, 'ollama'],
  [/lm ?studio/i, 'lmstudio'],
  [/cloudflare/i, 'cloudflare'],
  [/openrouter/i, 'openrouter'],
  [/google/i, 'google'],
];
export function logoOf(runtime: string, model = '') {
  if (runtime !== 'opencode' && RUNTIME[runtime]) return url(RUNTIME[runtime]);
  const maker = MAKERS.find(([name]) => name.test(model.replace(/^OpenCode/i, '')));
  return url(maker ? maker[1] : RUNTIME[runtime] || 'opencode');
}

/** A shape with `sides` soft corners, standing on a flat side. A higher `edge` makes the sides straighter. */
function soft(sides: number, reach: number, edge: number) {
  const points = Array.from({ length: 144 }, (_, i) => {
    const a = (i / 144) * 2 * Math.PI;
    const sum = Array.from({ length: sides }, (_, k) => Math.max(0, Math.cos(a - Math.PI / 2 - (k / sides) * 2 * Math.PI)) ** edge).reduce((x, y) => x + y);
    const r = reach / sum ** (1 / edge);
    return `${(16 + r * Math.cos(a)).toFixed(2)} ${(16 + r * Math.sin(a)).toFixed(2)}`;
  });
  return `M${points.join('L')}Z`;
}
const SQUIRCLE = soft(4, 14, 5);
/** Each service has a calm shape of its own. */
const SHAPES: Record<string, string> = { codex: SQUIRCLE, 'claude-code': soft(5, 13.8, 10), opencode: soft(6, 14.4, 13), antigravity: soft(8, 15, 18) };

/** An agent's own logo on a light shape that turns slowly while the agent works. */
export function AgentLogo({ runtime, model, size = 32, busy = false }: { runtime: string; model?: string; size?: number; busy?: boolean }) {
  return (
    <span className={`agent-logo${busy ? ' is-busy' : ''}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 32 32"><path d={SHAPES[runtime] || SQUIRCLE} /></svg>
      <img src={logoOf(runtime, model)} alt="" draggable={false} />
    </span>
  );
}
