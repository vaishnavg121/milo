import type { PermissionRuleset } from '@opencode/client';
export function sessionRules(existing: PermissionRuleset): PermissionRuleset {
  return [
    { action: '*', resource: '*', effect: 'deny' },
    ...['read', 'glob', 'grep', 'edit', 'shell'].map((action) => ({
      action,
      resource: '*',
      effect: 'ask' as const,
    })),
    { action: 'external_directory', resource: '*', effect: 'deny' },
    ...['read', 'edit'].flatMap((action) =>
      ['../*', '*/../*', '/*', '?:/*', '.git/*', '*.env', '*.env.*'].map((resource) => ({
        action,
        resource,
        effect: 'deny' as const,
      })),
    ),
    ...existing.filter((rule) => rule.effect === 'deny'),
  ];
}
export function safeDetail(value: unknown, limit = 3000): string {
  const text = typeof value === 'string' ? value : '';
  return text
    .replace(/\b(sk-[\w-]{12,}|ghp_[\w]{20,})\b/g, '[redacted]')
    .replace(/(bearer\s+)\S+/gi, '$1[redacted]')
    .replace(
      /((?:api[_-]?key|access[_-]?token|password|secret)\s*[=:]\s*["']?)[^\s"',;]+/gi,
      '$1[redacted]',
    )
    .slice(0, limit);
}

export function providerError(value: unknown): string {
  if (!value || typeof value !== 'object') return safeDetail(value);
  const error = value as { type?: unknown; message?: unknown };
  return [safeDetail(error.type, 100), safeDetail(error.message, 1000)].filter(Boolean).join(': ');
}
