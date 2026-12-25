import { LOCAL_SOURCES, runsInCloud, type LocalModel, type LocalSource, type LocalState } from '../shared/freeSources';

type Json = Record<string, any>;
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter((x) => x && typeof x === 'object') : []);
const size = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null);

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
      return { id, name: id, tools: can ? can.includes('tools') : null, context: size(now?.context_length) };
    }));
    return all.filter((m) => m !== null);
  },
  async lmstudio(origin) {
    return list((await ask(`${origin}/api/v1/models`)).models).filter((m) => m.type === 'llm' && m.key).slice(0, 50).map((m) => {
      const loaded = list(m.loaded_instances).map((i) => size(i.config?.context_length)).filter((n) => n !== null);
      return { id: String(m.key), name: String(m.display_name || m.key), tools: typeof m.capabilities?.trained_for_tool_use === 'boolean' ? m.capabilities.trained_for_tool_use : null, context: loaded.length ? Math.min(...loaded) : null };
    });
  },
};

/** What the local model programs on this computer offer right now. Only their usual addresses on this computer are asked. */
export function localModels(origins: Partial<Record<LocalSource, string>> = {}): Promise<LocalState[]> {
  return Promise.all((Object.keys(LOCAL_SOURCES) as LocalSource[]).map(async (id) => {
    try {
      return { id, running: true, models: await read[id](origins[id] || LOCAL_SOURCES[id].origin) };
    } catch {
      return { id, running: false, models: [] };
    }
  }));
}
