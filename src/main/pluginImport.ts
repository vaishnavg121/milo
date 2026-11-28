import os from 'node:os';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import type { ExternalServer, PluginRuntime } from '../shared/plugins';

/**
 * Read MCP servers you configured for each runtime yourself, from the documented config files, for
 * listing and optional import. Read-only: these files are never written. Only names, programs,
 * arguments and addresses are taken; environment and header VALUES are never copied (they may be
 * secrets), only their names, so you add the values in Milo if you import a server.
 */
type Raw = Omit<ExternalServer, 'alreadyInMilo'>;
const str = (v: unknown) => (typeof v === 'string' ? v : null);
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 40) : []);
const keys = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).filter((k) => /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(k)).slice(0, 40) : []);

/** Shared shape: Claude Code (.mcp.json, ~/.claude.json), Cursor (mcp.json), Antigravity (mcp_config.json). */
export function serversFromMcpJson(json: unknown, runtime: PluginRuntime, file: string, scope: 'global' | 'project'): Raw[] {
  const servers = (json as { mcpServers?: Record<string, unknown> })?.mcpServers;
  if (!servers || typeof servers !== 'object') return [];
  return Object.entries(servers)
    .slice(0, 100)
    .map(([name, v]) => {
      const s = (v || {}) as Record<string, unknown>;
      const url = str(s.url) || str(s.serverUrl) || str(s.httpUrl);
      return {
        runtime,
        file,
        scope,
        name: name.slice(0, 80),
        transport: url ? ('http' as const) : ('stdio' as const),
        command: url ? null : str(s.command),
        args: url ? [] : strs(s.args),
        url,
        envNames: keys(s.env),
        headerNames: keys(s.headers),
        disabled: s.disabled === true || s.enabled === false,
      };
    });
}

/** OpenCode (opencode.json/jsonc): `mcp.servers.<name>` (v2) or `mcp.<name>` (v1), local command arrays. */
export function serversFromOpenCode(json: unknown, file: string, scope: 'global' | 'project'): Raw[] {
  const mcp = (json as { mcp?: Record<string, unknown> })?.mcp;
  if (!mcp || typeof mcp !== 'object') return [];
  const table = (mcp.servers && typeof mcp.servers === 'object' ? mcp.servers : mcp) as Record<string, unknown>;
  return Object.entries(table)
    .filter(([, v]) => v && typeof v === 'object' && ['local', 'remote'].includes(String((v as { type?: unknown }).type)))
    .slice(0, 100)
    .map(([name, v]) => {
      const s = v as Record<string, unknown>;
      const command = strs(s.command);
      return {
        runtime: 'opencode' as const,
        file,
        scope,
        name: name.slice(0, 80),
        transport: s.type === 'remote' ? ('http' as const) : ('stdio' as const),
        command: s.type === 'remote' ? null : command[0] || null,
        args: s.type === 'remote' ? [] : command.slice(1),
        url: s.type === 'remote' ? str(s.url) : null,
        envNames: keys(s.environment),
        headerNames: keys(s.headers),
        disabled: s.disabled === true || s.enabled === false,
      };
    });
}

/** JSON with comments and trailing commas (OpenCode's .jsonc), without evaluating anything. */
export function parseJsonc(text: string) {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === '\\') out += text[++i] ?? '';
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
      out += c;
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (c === '/' && text[i + 1] === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
    } else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}

/**
 * Codex config.toml: only `[mcp_servers.<name>]` tables (and their `.env` / `.http_headers` sub-tables)
 * with string, string-array, boolean and inline-table values. Anything else is ignored, never evaluated.
 */
export function serversFromCodexToml(text: string, file: string, scope: 'global' | 'project'): Raw[] {
  const servers = new Map<string, Record<string, unknown>>();
  let current: { name: string; sub: string | null } | null = null;
  const parseValue = (raw: string): unknown => {
    const v = raw.trim();
    if (/^"(?:[^"\\]|\\.)*"$/.test(v)) return JSON.parse(v);
    if (/^'[^']*'$/.test(v)) return v.slice(1, -1);
    if (v === 'true' || v === 'false') return v === 'true';
    if (v.startsWith('[') && v.endsWith(']')) return [...v.slice(1, -1).matchAll(/"((?:[^"\\]|\\.)*)"|'([^']*)'/g)].map((m) => (m[1] !== undefined ? JSON.parse(`"${m[1]}"`) : m[2]));
    if (v.startsWith('{') && v.endsWith('}')) return Object.fromEntries([...v.slice(1, -1).matchAll(/([A-Za-z0-9_-]+|"[^"]+")\s*=\s*("(?:[^"\\]|\\.)*"|'[^']*')/g)].map((m) => [m[1].replace(/^"|"$/g, ''), '']));
    return null;
  };
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const table = t.match(/^\[([^\]]+)\]$/);
    if (table) {
      const parts = table[1].split('.').map((p) => p.trim().replace(/^"|"$/g, ''));
      current = parts[0] === 'mcp_servers' && parts[1] ? { name: parts[1], sub: parts[2] || null } : null;
      if (current && !servers.has(current.name)) servers.set(current.name, {});
      continue;
    }
    if (!current) continue;
    const kv = t.match(/^([A-Za-z0-9_-]+|"[^"]+")\s*=\s*(.+)$/);
    if (!kv) continue;
    const key = kv[1].replace(/^"|"$/g, '');
    const s = servers.get(current.name)!;
    if (current.sub) {
      const bag = (s[current.sub] ||= {}) as Record<string, unknown>;
      bag[key] = ''; // names only
    } else s[key] = parseValue(kv[2].replace(/\s+#.*$/, ''));
  }
  return [...servers.entries()].slice(0, 100).map(([name, s]) => ({
    runtime: 'codex' as const,
    file,
    scope,
    name: name.slice(0, 80),
    transport: str(s.url) ? ('http' as const) : ('stdio' as const),
    command: str(s.url) ? null : str(s.command),
    args: str(s.url) ? [] : strs(s.args),
    url: str(s.url),
    envNames: [...keys(s.env), ...strs(s.env_vars)],
    headerNames: [...keys(s.http_headers), ...keys(s.env_http_headers), ...(str(s.bearer_token_env_var) ? ['Authorization'] : [])],
    disabled: s.enabled === false,
  }));
}

/** Every documented config location for the runtimes, for this user and (optionally) the open folder. */
export async function externalServers(root: string | null, home = os.homedir()): Promise<Raw[]> {
  const read = async (file: string) => readFile(file, 'utf8').catch(() => null);
  const json = async (file: string, jsonc = false) => {
    const t = await read(file);
    if (t === null) return null;
    try {
      return jsonc ? parseJsonc(t) : JSON.parse(t);
    } catch {
      return null;
    }
  };
  const out: Raw[] = [];
  // Claude Code: user and local scope in ~/.claude.json (only `mcpServers` keys are read), project .mcp.json.
  const claude = await json(path.join(home, '.claude.json'));
  if (claude) {
    out.push(...serversFromMcpJson({ mcpServers: claude.mcpServers }, 'claude-code', path.join(home, '.claude.json'), 'global'));
    if (root) {
      const key = Object.keys(claude.projects || {}).find((k) => path.resolve(k).toLowerCase() === path.resolve(root).toLowerCase());
      if (key) out.push(...serversFromMcpJson({ mcpServers: claude.projects[key]?.mcpServers }, 'claude-code', path.join(home, '.claude.json'), 'project'));
    }
  }
  if (root) out.push(...serversFromMcpJson(await json(path.join(root, '.mcp.json')), 'claude-code', path.join(root, '.mcp.json'), 'project'));
  // Codex
  const codexToml = await read(path.join(process.env.CODEX_HOME || path.join(home, '.codex'), 'config.toml'));
  if (codexToml) out.push(...serversFromCodexToml(codexToml, path.join(home, '.codex', 'config.toml'), 'global'));
  if (root) {
    const project = await read(path.join(root, '.codex', 'config.toml'));
    if (project) out.push(...serversFromCodexToml(project, path.join(root, '.codex', 'config.toml'), 'project'));
  }
  // Cursor
  out.push(...serversFromMcpJson(await json(path.join(home, '.cursor', 'mcp.json')), 'cursor', path.join(home, '.cursor', 'mcp.json'), 'global'));
  if (root) out.push(...serversFromMcpJson(await json(path.join(root, '.cursor', 'mcp.json')), 'cursor', path.join(root, '.cursor', 'mcp.json'), 'project'));
  // OpenCode
  for (const f of ['opencode.json', 'opencode.jsonc']) {
    const g = path.join(home, '.config', 'opencode', f);
    out.push(...serversFromOpenCode(await json(g, true), g, 'global'));
    if (root) for (const p of [path.join(root, f), path.join(root, '.opencode', f)]) out.push(...serversFromOpenCode(await json(p, true), p, 'project'));
  }
  // Antigravity
  const ag = path.join(home, '.gemini', 'config', 'mcp_config.json');
  out.push(...serversFromMcpJson(await json(ag), 'antigravity', ag, 'global'));
  if (root) out.push(...serversFromMcpJson(await json(path.join(root, '.agents', 'mcp_config.json')), 'antigravity', path.join(root, '.agents', 'mcp_config.json'), 'project'));
  return out;
}
