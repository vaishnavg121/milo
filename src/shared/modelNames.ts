/** The name beside Codex, Claude Code and Cursor. Cursor writes its own choice as “default[]”. */
export const besideAgent = (id: string) => (/^(default|auto)\b/i.test(id) ? 'Auto' : modelTitle(id.replace(/\[.*\]$/, '')));
const LETTERS = /^(?:glm|gpt|oss|vl|ai|it|a\d+b|\d+b|e\d+b)$/i;
/** A model's id in words that a person reads: “qwen/qwen3.8-27b” is “Qwen3.8 27B”. */
export function modelTitle(id: string) {
  const words = id.split('/').at(-1)!.replace(/:(?:free|latest)$/i, '').split(/[-_: ]+/).filter(Boolean);
  return words.map((w) => (LETTERS.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ') || id;
}
