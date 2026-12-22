/**
 * Removes credentials from text before it leaves Milo (handoffs, previews, logs). Pattern-based,
 * so it is a safety net, not a guarantee: handoffs also never include file contents, environment
 * variables or credential stores, only what the conversation and tools recorded.
 */
const PATTERNS: [RegExp, string][] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[redacted private key]'],
  [/\bsk-ant-[A-Za-z0-9_-]{16,}/g, '[redacted key]'],
  [/\bsk-[A-Za-z0-9_-]{16,}/g, '[redacted key]'],
  [/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/g, '[redacted token]'],
  [/\bAKIA[0-9A-Z]{16}\b/g, '[redacted key]'],
  [/\bAIza[0-9A-Za-z_-]{35}\b/g, '[redacted key]'],
  [/\bxox[abposr]-[A-Za-z0-9-]{10,}/g, '[redacted token]'],
  [/\bkey_[A-Za-z0-9]{24,}\b/g, '[redacted key]'],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[redacted token]'],
  [/\b(Bearer)\s+[A-Za-z0-9._~+/=-]{16,}/g, '$1 [redacted]'],
  // key=value / key: value for names that hold secrets; the name stays, the value goes.
  [/\b((?:api[_-]?key|secret|token|password|passwd|pwd|client[_-]?secret|access[_-]?key)["']?\s*[:=]\s*["']?)[^\s"',;]{6,}/gi, '$1[redacted]'],
];

export function redactSecrets(text: string, extra: (s: string) => string = (s) => s): { text: string; count: number } {
  let count = 0;
  let out = text;
  for (const [pattern, replacement] of PATTERNS)
    out = out.replace(pattern, (...args) => {
      count++;
      return replacement.replace('$1', String(args[1] ?? ''));
    });
  const extraOut = extra(out);
  if (extraOut !== out) count++;
  return { text: extraOut, count };
}

/** File names whose contents are commonly secret. Only their paths are ever mentioned. */
export const sensitivePath = (p: string) =>
  /(^|[\\/])(\.env(\.[\w.-]+)?|\.npmrc|\.pypirc|id_(rsa|ed25519|ecdsa)[^\\/]*|[^\\/]*\.(pem|key|p12|pfx|keystore)|credentials[^\\/]*|secrets?\.[\w]+)$/i.test(p);
