import { open, stat } from 'node:fs/promises';
import path from 'node:path';
import { changedSince } from './autoChecks';

const READ = /\.(m?[jt]sx?|cjs|css|html?|py|json|md|go|rs|java|vue|svelte)$/i;
const LARGEST = 400_000;

/** The names an agent looks for, without the code: functions, classes, page parts, style sections. */
export function outline(name: string, text: string): string[] {
  const all = (re: RegExp) => [...text.matchAll(re)].map((m) => m[1].trim());
  const ext = path.extname(name).toLowerCase();
  if (/\.(m?[jt]sx?|cjs|vue|svelte)$/.test(ext)) return all(/^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let|var|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm);
  if (ext === '.css') return all(/^(?:\/\*+\s*([^*\n]{3,60}))/gm);
  if (/\.html?$/.test(ext)) return all(/\sid=["']([\w-]+)["']/g).map((id) => `#${id}`);
  if (ext === '.py') return all(/^(?:async\s+)?(?:def|class)\s+(\w+)/gm);
  if (ext === '.go') return all(/^(?:func(?:\s*\([^)]*\))?|type)\s+(\w+)/gm);
  if (ext === '.rs') return all(/^\s*(?:pub(?:\([^)]*\))?\s+)?(?:fn|struct|enum|trait)\s+(\w+)/gm);
  if (ext === '.md') return all(/^#{1,2}\s+(.{2,60})$/gm);
  return [];
}

/**
 * Every file of the project with its length and what is in it. It goes with each prompt, so an agent opens only
 * the files and the parts that it needs: reading everything again was the largest part of what a step cost.
 */
export async function projectMap(root: string, max = 5000): Promise<string> {
  const files = (await changedSince(root, 0, 150)).sort();
  const lines: string[] = [];
  for (const file of files) {
    const name = file.replaceAll('\\', '/');
    const full = path.join(root, file);
    const size = (await stat(full).catch(() => null))?.size ?? 0;
    if (!READ.test(name) || size > LARGEST) {
      lines.push(`${name} (${Math.max(1, Math.round(size / 1024))} KB)`);
      continue;
    }
    const handle = await open(full, 'r').catch(() => null);
    if (!handle) continue;
    const text = await handle.readFile('utf8').catch(() => '').finally(() => handle.close());
    const names = [...new Set(outline(name, text))];
    lines.push(`${name} (${text.split('\n').length} lines)${names.length ? `: ${names.slice(0, 40).join(', ')}${names.length > 40 ? ', …' : ''}` : ''}`);
  }
  // A large project keeps every file name; the names inside are shortened first.
  for (const keep of [600, 200, Math.max(40, Math.floor(max / Math.max(1, lines.length)) - 2)]) {
    const text = lines.map((l) => (l.length > keep ? `${l.slice(0, keep)}…` : l)).join('\n');
    if (text.length <= max) return text;
  }
  const short = lines.map((l) => l.split(': ')[0]).join('\n');
  return short.length > max ? `${short.slice(0, max)}\n[…]` : short;
}
