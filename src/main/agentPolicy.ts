import type { PermissionRuleset } from '@opencode/client';
export function sessionRules(existing: PermissionRuleset): PermissionRuleset {
  const supported = ['read', 'glob', 'grep', 'edit', 'shell'];
  const matches = (pattern: string, action: string) =>
    new RegExp(
      '^' +
        pattern
          .split('*')
          .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
          .join('.*') +
        '$',
    ).test(action);
  return [
    { action: '*', resource: '*', effect: 'deny' },
    ...supported.map((action) => ({ action, resource: '*', effect: 'ask' as const })),
    // Preserve effective rule order. Native grants become requests, never automatic approvals.
    ...existing.flatMap((rule) =>
      rule.effect === 'deny'
        ? [rule]
        : supported
            .filter((action) => matches(rule.action, action))
            .map((action) => ({ ...rule, action, effect: 'ask' as const })),
    ),
    { action: 'external_directory', resource: '*', effect: 'deny' },
    ...['read', 'edit'].flatMap((action) =>
      ['../*', '*/../*', '/*', '?:/*', '.git/*', '*.env', '*.env.*'].map((resource) => ({
        action,
        resource,
        effect: 'deny' as const,
      })),
    ),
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
