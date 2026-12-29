import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lmsThere } from './localCard';
import { GOOD_CONTEXT, LEAST_CONTEXT, LOCAL_SOURCES, roomOf, runsInCloud, type LocalModel, type LocalSource, type LocalState } from '../shared/freeSources';

type Json = Record<string, any>;
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter((x) => x && typeof x === 'object') : []);
const size = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null);

/** The most a model was made for, from Ollama's description of it. */
export function mostContext(about: Json | null) {
  const key = Object.keys(about?.model_info || {}).find((k) => k.endsWith('.context_length'));
  return key ? size(about!.model_info[key]) : null;
}
/** Enough for an agent without filling a usual graphics card. Null when the model was not made for that much. */
export function sensibleRoom(most: number | null, wish = GOOD_CONTEXT / 2) {
  const room = Math.min(wish, most ?? wish);
  return room >= LEAST_CONTEXT ? room : null;
}
/** What the model was set up with, whatever Ollama's own setting is. */
const setUp = (about: Json | null) => size(Number(/^num_ctx\s+(\d+)/m.exec(String(about?.parameters || ''))?.[1]));

async function ask(url: string, body?: unknown): Promise<Json> {
  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(1500),
    ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw Error(`HTTP ${response.status}`);
  return (await response.json()) as Json;
}

const read: Record<LocalSource, (origin: string) => Promise<LocalModel[]>> = {
  async ollama(origin) {
    const names = list((await ask(`${origin}/api/tags`)).models).map((m) => String(m.model || m.name || '')).filter((n) => n && !runsInCloud(n)).slice(0, 50);
    const loaded = list((await ask(`${origin}/api/ps`).catch(() => ({}) as Json)).models);
    const all = await Promise.all(names.map(async (id) => {
      const about = await ask(`${origin}/api/show`, { model: id }).catch(() => null);
      const can = Array.isArray(about?.capabilities) ? (about.capabilities as unknown[]) : null;
      if (can && !can.includes('completion')) return null;
      const now = loaded.find((m) => (m.model || m.name) === id);
      const context = size(now?.context_length) ?? setUp(about);
      const room = can?.includes('tools') && (context ?? 0) < LEAST_CONTEXT ? sensibleRoom(mostContext(about)) : null;
      return { id, name: id, tools: can ? can.includes('tools') : null, context, ...(room ? { room } : {}) };
    }));
    // A model that already has such a copy needs no second one.
    const copied = new Set(names.map(roomOf));
    return all.filter((m) => m !== null).map(({ room, ...m }) => (room && !copied.has(m.id) ? { ...m, room } : m));
  },
  async lmstudio(origin) {
    return list((await ask(`${origin}/api/v1/models`)).models).filter((m) => m.type === 'llm' && m.key).slice(0, 50).map((m) => {
      const loaded = list(m.loaded_instances).map((i) => size(i.config?.context_length)).filter((n) => n !== null);
      return { id: String(m.key), name: String(m.display_name || m.key), tools: typeof m.capabilities?.trained_for_tool_use === 'boolean' ? m.capabilities.trained_for_tool_use : null, context: loaded.length ? Math.min(...loaded) : null };
    });
  },
};

/** Is the program on this computer, even when it does not answer? */
export function installed(id: LocalSource) {
  if (id === 'lmstudio') return existsSync(path.join(os.homedir(), '.lmstudio', '.internal', 'app-install-location.json')) || lmsThere();
  const places = process.platform === 'win32' ? [path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Ollama', 'ollama.exe')] : ['/Applications/Ollama.app', '/usr/local/bin/ollama', '/opt/homebrew/bin/ollama', '/usr/bin/ollama'];
  return places.some((p) => path.isAbsolute(p) && existsSync(p));
}
/** What the local model programs on this computer offer right now. Only their usual addresses on this computer are asked. */
export function localModels(origins: Partial<Record<LocalSource, string>> = {}, there: (id: LocalSource) => boolean = installed): Promise<LocalState[]> {
  return Promise.all((Object.keys(LOCAL_SOURCES) as LocalSource[]).map(async (id) => {
    try {
      return { id, running: true, models: await read[id](origins[id] || LOCAL_SOURCES[id].origin) };
    } catch (error) {
      const why = /HTTP 40[13]/.test((error as Error).message) ? 'locked' as const : there(id) ? 'off' as const : null;
      return { id, running: false, models: [], ...(why ? { why } : {}) };
    }
  }));
}
