import type { PermissionRuleset } from '@opencode/client';
import { QUIET_TOOLS, onlyWaits } from '../shared/media';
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
/** The tool name OpenCode gives an MCP tool. */
export const openCodeToolName = (server: string, tool: string) => `${server}_${tool}`.replace(/[^A-Za-z0-9_-]/g, '_');
/**
 * Plugin tools of one conversation, added after every other rule. Without a rule OpenCode does not
 * offer an MCP tool at all, so only the servers named here exist for this conversation.
 */
export function pluginRules(plugins: { server: string; readOnly: string[] | null; disabled: string[] }[], mode: 'chat' | 'work'): PermissionRuleset {
  return plugins.flatMap((p) => [
    // Chat mode: only the tools the user confirmed as read-only, which run without a card there.
    ...(mode === 'work' && !p.readOnly
      ? [{ action: `${p.server}_*`, resource: '*', effect: 'ask' as const }, ...QUIET_TOOLS.filter((t) => onlyWaits(p.server, t)).map((t) => ({ action: openCodeToolName(p.server, t), resource: '*', effect: 'allow' as const }))]
      : (p.readOnly || []).map((tool) => ({ action: openCodeToolName(p.server, tool), resource: '*', effect: 'allow' as const }))),
    ...p.disabled.map((tool) => ({ action: openCodeToolName(p.server, tool), resource: '*', effect: 'deny' as const })),
  ]);
}
/** Files Milo made for this conversation (its record, copies of attachments): readable although they are outside the project. */
export function readableRules(files: string[]): PermissionRuleset {
  const forms = (file: string) => [...new Set([file, file.replaceAll('\\', '/')])];
  return files.flatMap((file) => {
    const folder = file.replace(/[\\/][^\\/]*$/, '');
    return [
      ...forms(folder).map((f) => ({ action: 'external_directory', resource: `${f}${f.includes('/') ? '/' : '\\'}*`, effect: 'allow' as const })),
      ...forms(file).map((f) => ({ action: 'read', resource: f, effect: 'allow' as const })),
    ];
  });
}
export function safeDetail(value: unknown, limit = 3000): string {
  const text = typeof value === 'string' ? value : '';
  return text
    .replace(/\b(sk-[\w-]{12,}|ghp_[\w]{20,})\b/g, '[redacted]')
    .replace(/(bearer\s+)\S+/gi, '$1[redacted]')
    // Services name the account in some errors, and those end up in logs and screenshots.
    .replace(/\b(account|organi[sz]ation|org|user|project)((?:\s+id)?\s*[:=]?\s*)["'“]?(?=[\w-]*\d)[\w-]{12,}["'”]?/gi, '$1$2[hidden]')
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
