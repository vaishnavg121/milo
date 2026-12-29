/** The name beside Codex, Claude Code and Cursor. Cursor writes its own choice as “default[]”. */
export const besideAgent = (id: string) => (/^(default|auto)\b/i.test(id) ? 'Auto' : modelTitle(id.replace(/\[.*\]$/, '')));
const LETTERS = /^(?:glm|gpt|oss|vl|ai|it|a\d+b|\d+b|e\d+b)$/i;
/** A model's id in words that a person reads: “qwen/qwen3.8-27b” is “Qwen3.8 27B”. */
export function modelTitle(id: string) {
  const words = id.split('/').at(-1)!.replace(/:(?:free|latest)$/i, '').split(/[-_: ]+/).filter(Boolean);
  return words.map((w) => (LETTERS.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ') || id;
}
/** Some services write “NVIDIA: Nemotron 3.5 (free)”. The maker shows as its sign and free is said beside it. */
export const plainName = (name: string) => name.replace(/^[\w. -]{2,24}: (?=\S)/, '').replace(/\s*\(free\)$/i, '') || name;
/** An agent's name where there is little room: a free model without its program, which its sign shows, and without the thinking level. */
export const shortWho = (runtime: string, who: string) => (runtime === 'opencode' ? who.replace(/^OpenCode (?=\S)/, '') : who).replace(/ \((?:low|medium|high|x?high|max|minimal)\)$/, '');
