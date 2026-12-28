import { DESCRIBED, FREE_ON, FREE_PLANS, freeKind, type FreeOn, LOCAL_SOURCES, runsInCloud } from '../shared/freeSources';
import { compareModels, compareProviders } from '../shared/modelOrder';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { AgentInfo, IntegrationInfo, ModelInfo, ProviderInfo } from '@opencode/client';
import type {
  AgentCatalogue,
  AgentModel,
  AgentProviderInfo,
  ModelReadiness,
  ModelVerification,
} from '../shared/agent';
import type { Repository } from './database';
import { safeDetail } from './agentPolicy';
export type PublicModel = {
  /** The service is about to take it away. */
  deprecated?: true;
  providerId: string;
  providerName: string;
  id: string;
  name: string;
  inputCost: number | null;
  outputCost: number | null;
  tools: boolean | null;
  input: string[];
  output: string[];
};
/** The text fields that OpenCode requires with a key. Other kinds of fields stay with OpenCode's own window. */
function needed(method: unknown): { key: string; title: string; placeholder: string }[] {
  const form = (method as { form?: unknown }).form;
  return (Array.isArray(form) ? form : [])
    .filter((f) => f?.type === 'string' && f.required && typeof f.key === 'string')
    .slice(0, 6)
    .map((f) => ({ key: f.key, title: safeDetail(f.title || f.key, 200), placeholder: safeDetail(f.placeholder || '', 200) }));
}
/** Only the known local programs count: another server on this computer may pass requests on to a paid service. */
function runsHere(m: ModelInfo) {
  if (!Object.hasOwn(LOCAL_SOURCES, m.providerID) || runsInCloud(m.id)) return false;
  const url = (m.settings as { baseURL?: unknown } | undefined)?.baseURL;
  return typeof url === 'string' && URL.canParse(url) && ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname);
}
export function loadModelSeed(file = path.resolve('resources/opencode-catalog.json')): {
  source: string;
  retrievedAt: string;
  models: PublicModel[];
} {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return {
      source: 'OpenCode project catalogue only; broader snapshot unavailable',
      retrievedAt: '',
      models: [],
    };
  }
}
/** A used-up limit comes back by itself, so the model can still be chosen. Only its last answer was a refusal. */
const readyAs = (v: ModelVerification): ModelReadiness => (v.state === 'UNAVAILABLE' && v.kind === 'quota' ? 'CONFIGURED' : v.state);
export function classifyProviderError(
  input: unknown,
): Pick<ModelVerification, 'state' | 'kind' | 'error'> {
  // Inspect bounded diagnostic text/codes without ever returning provider payloads.
  const diagnostics: string[] = [];
  let current: unknown = input;
  for (let depth = 0; depth < 4 && current; depth++) {
    if (typeof current === 'string') {
      diagnostics.push(current.slice(0, 4000));
      break;
    }
    if (typeof current !== 'object') break;
    const error = current as { message?: unknown; code?: unknown; cause?: unknown };
    for (const value of [error.message, error.code])
      if (typeof value === 'string') diagnostics.push(value.slice(0, 4000));
    current = error.cause;
  }
  const text = diagnostics.join(' ');
  if (/SELF_SIGNED|CERT_|certificate|TLS|unable to verify/i.test(text))
    return {
      state: 'CONNECTION_ERROR',
      kind: 'tls',
      error:
        'TLS certificate verification failed. Authentication status is unchanged. Configure trusted certificates; TLS validation remains enabled.',
    };
  if (/quota|balance|credit|429|billing/i.test(text))
    return {
      state: 'UNAVAILABLE',
      kind: 'quota',
      error:
        'Provider reports a balance, quota or rate limit. Subscription remaining quota is not exposed.',
    };
  if (
    /401|unauth|invalid.*(?:key|credential)|authentication.*(?:failed|required|invalid)|missing.*api.?key/i.test(
      text,
    )
  )
    return {
      state: 'AUTH_REQUIRED',
      kind: 'credentials',
      error: 'Provider rejected authentication. Reconnect using OpenCode native authentication.',
    };
  if (/model.*(?:not found|unavailable|unsupported)|404|403/i.test(text))
    return {
      state: 'UNAVAILABLE',
      kind: 'model',
      error: 'The selected model is unavailable at this provider. No fallback was used.',
    };
  if (/fetch|network|ECONN|timeout|timed out|transport/i.test(text))
    return {
      state: 'CONNECTION_ERROR',
      kind: 'network',
      error: 'Provider connection failed or timed out. Authentication was not disproved.',
    };
  return {
    state: 'CONNECTION_ERROR',
    kind: 'unknown',
    error:
      'Inference did not complete. Check OpenCode/provider diagnostics; no credentials were read or exported.',
  };
}
/** The public list of all models. The request says nothing about the user. */
export async function officialModels(fetcher: typeof fetch = fetch): Promise<PublicModel[]> {
  const response = await fetcher('https://models.dev/api.json', {
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok || !response.body) throw Error('Public catalogue unavailable.');
  const reader = response.body.getReader();
  let size = 0;
  const parts: Uint8Array[] = [];
  try {
    while (true) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.length;
      if (size > 12 * 1024 * 1024) throw Error('Public catalogue exceeds its supported size.');
      parts.push(item.value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const raw: unknown = JSON.parse(Buffer.concat(parts).toString('utf8'));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw Error('Unexpected official catalogue format.');
  const models: PublicModel[] = [];
  for (const entry of Object.values(raw)) {
    if (!entry || typeof entry !== 'object') continue;
    const p = entry as Record<string, any>;
    if (
      typeof p.id !== 'string' ||
      p.id.length > 200 ||
      !p.models ||
      typeof p.models !== 'object'
    )
      continue;
    for (const value of Object.values(p.models)) {
      if (!value || typeof value !== 'object') continue;
      const m = value as Record<string, any>;
      if (typeof m.id !== 'string' || !m.id || m.id.length > 200 || typeof m.name !== 'string')
        continue;
      const array = (v: unknown) =>
        Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 16) : [];
      models.push({
        providerId: p.id,
        providerName: typeof p.name === 'string' ? p.name.slice(0, 200) : p.id,
        id: m.id,
        name: m.name.slice(0, 200),
        inputCost:
          typeof m.cost?.input === 'number' && Number.isFinite(m.cost.input)
            ? m.cost.input
            : null,
        outputCost:
          typeof m.cost?.output === 'number' && Number.isFinite(m.cost.output)
            ? m.cost.output
            : null,
        tools: typeof m.tool_call === 'boolean' ? m.tool_call : null,
        input: array(m.modalities?.input),
        output: array(m.modalities?.output),
        ...(m.status === 'deprecated' ? { deprecated: true as const } : {}),
      });
      if (models.length > 20000) throw Error('Public catalogue contains too many models.');
    }
  }
  if (!models.length) throw Error('Official catalogue did not contain models.');
  return models;
}
export class ModelCatalogue {
  private all = new Map<string, AgentModel>();
  private providers: AgentProviderInfo[] = [];
  private revision = 0;
  constructor(
    private repo: Repository,
    private seed = loadModelSeed(),
  ) {
    this.seed = repo.setting('agent.publicCatalogueCache', seed);
  }
  async refreshOfficial(fetcher: typeof fetch = fetch) {
    const models = await officialModels(fetcher);
    this.seed = {
      source: 'https://models.dev/api.json',
      retrievedAt: new Date().toISOString(),
      models,
    };
    this.repo.saveSetting('agent.publicCatalogueCache', this.seed);
  }
  /** Says again which models are free, after the user changed it. */
  touch() {
    const plans = this.repo.setting<string[]>(FREE_PLANS, []);
    const on = this.repo.setting<FreeOn>(FREE_ON, {});
    for (const m of this.all.values()) m.free = freeKind(m, plans, on);
    this.revision++;
  }
  key(p: string, m: string) {
    return `${p}/${m}`;
  }
  verification(workspaceId: string, p: string, m: string) {
    return this.repo.setting<ModelVerification | null>(
      `agent.verification/${workspaceId}/${this.key(p, m)}`,
      null,
    );
  }
  private signature(providerId: string) {
    return (
      `${this.repo.setting('agent.connectionRevision', 0)}:` +
      (this.provider(providerId)?.profiles || [])
        .map((p) => `${p.id}:${p.needsAuth}`)
        .sort()
        .join('|')
    );
  }
  invalidateConnections() {
    this.repo.saveSetting(
      'agent.connectionRevision',
      this.repo.setting('agent.connectionRevision', 0) + 1,
    );
  }
  saveVerification(workspaceId: string, p: string, m: string, value: ModelVerification) {
    const previous = this.verification(workspaceId, p, m);
    value = {
      ...value,
      connectionSignature: this.signature(p),
      lastVerifiedAt:
        value.state === 'VERIFIED'
          ? value.at
          : previous?.lastVerifiedAt || (previous?.state === 'VERIFIED' ? previous.at : null),
    };
    this.repo.saveSetting(`agent.verification/${workspaceId}/${this.key(p, m)}`, value);
    const model = this.all.get(this.key(p, m));
    if (model) {
      model.verification = value;
      model.readiness = readyAs(value);
      model.error = value.error;
    }
    this.revision++;
    return value;
  }
  build(
    workspaceId: string,
    providers: ProviderInfo[],
    models: ModelInfo[],
    agents: AgentInfo[],
    integrations: IntegrationInfo[] | null,
  ): AgentCatalogue {
    const ids = new Set([...providers.map((p) => p.id), ...(integrations || []).map((i) => i.id)]);
    const names = new Map(this.seed.models.map((m) => [m.providerId, m.providerName]));
    this.providers = [...ids]
      .map((id) => {
        const p = providers.find((p) => p.id === id),
          i = integrations?.find((i) => i.id === (p?.integrationID || id));
        const profiles = (i?.connections || []).map((c) => ({
          id: c.type === 'credential' ? c.id : `env:${c.name}`,
          label: safeDetail(c.type === 'credential' ? c.label : c.name, 200),
          type: c.type === 'credential' ? c.method : 'environment',
          needsAuth: c.status?.status === 'needs_auth',
        }));
        const configured = profiles.some((c) => !c.needsAuth),
          requires = i?.methods.some((m) =>
            ['key', 'oauth', 'external', 'command', 'env'].includes(m.type),
          );
        return {
          id,
          name: safeDetail(p?.name || i?.name || names.get(id) || id, 200),
          integrationId: i?.id || null,
          inProject: Boolean(p),
          enabled: p ? p.activation !== 'disabled' : null,
          connected: i ? configured : null,
          auth: configured
            ? 'configured'
            : profiles.some((p) => p.needsAuth) || (requires && (!p || DESCRIBED.has(id)))
              ? 'required'
              : 'unknown',
          methods: (i?.methods || []).map((m) => ({
            id: 'id' in m && typeof m.id === 'string' ? m.id : null,
            type: m.type,
            label: safeDetail(
              'label' in m
                ? m.label || m.type
                : m.type === 'env'
                  ? `Environment / credential chain (${m.names.join(', ')})`
                  : m.type,
              300,
            ),
            ...(m.type === 'key' ? { fields: needed(m) } : {}),
          })),
          profiles,
        } as AgentProviderInfo;
      })
      .sort(compareProviders);
    const favorite = this.repo.setting<string[]>('agent.favorites', []),
      recent = this.repo.setting<Record<string, string>>('agent.recentModels', {});
    this.all.clear();
    const add = (m: PublicModel, native?: ModelInfo) => {
      const p = this.providers.find((p) => p.id === m.providerId);
      if (!p) return;
      const key = this.key(m.providerId, m.id),
        verification = this.verification(workspaceId, m.providerId, m.id),
        enabled = native?.enabled ?? false,
        inProject = Boolean(
          native && p.inProject && p.enabled !== false && enabled && native.status !== 'deprecated',
        );
      const sameConnection =
        verification &&
        (verification.connectionSignature === undefined ||
          verification.connectionSignature === this.signature(p.id));
      const readiness =
        p.enabled === false || (native && !enabled)
          ? 'DISABLED'
          : native?.status === 'deprecated'
            ? 'UNAVAILABLE'
            : p.auth === 'required'
              ? 'AUTH_REQUIRED'
              : sameConnection
                ? readyAs(verification!)
                : inProject
                  ? integrations === null
                    ? 'UNKNOWN'
                    : 'CONFIGURED'
                  : native
                    ? 'UNAVAILABLE'
                    : 'CATALOG_ONLY';
      this.all.set(key, {
        id: m.id,
        providerId: m.providerId,
        name: safeDetail(m.name, 200),
        apiModelId: native?.modelID || m.id,
        inputCost: m.inputCost,
        outputCost: m.outputCost,
        enabled,
        inProject,
        readiness,
        auth: p.auth,
        connected: p.connected,
        variants: native?.variants?.map((v) => v.id).filter((id) => id !== 'default') || [],
        contextLimit:
          native?.limit?.context &&
          Number.isFinite(native.limit.context) &&
          native.limit.context > 0
            ? native.limit.context
            : null,
        capabilities: { tools: m.tools, input: m.input, output: m.output },
        verification,
        error: verification?.error || '',
        favorite: favorite.includes(key),
        recentAt: recent[key] || null,
        source: native ? 'project' : 'models.dev',
        local: Boolean(native && runsHere(native)),
      });
    };
    for (const m of this.seed.models) if (ids.has(m.providerId)) add(m);
    for (const m of models)
      add(
        {
          providerId: m.providerID,
          providerName: m.providerID,
          id: m.id,
          name: m.name,
          inputCost: m.cost?.[0]?.input ?? null,
          outputCost: m.cost?.[0]?.output ?? null,
          tools: m.capabilities?.tools ?? null,
          input: m.capabilities?.input || [],
          output: m.capabilities?.output || [],
        },
        m,
      );
    this.touch();
    return {
      providers: this.providers,
      models: [...this.all.values()].filter((m) => m.source === 'project'),
      agents: agents
        .filter((a) => !a.hidden && a.mode !== 'subagent')
        .map((a) => ({
          id: a.id,
          name: a.name,
          description: safeDetail(a.description, 300),
          mode: a.mode || 'primary',
          modelOverride: a.model
            ? {
                providerId: a.model.providerID,
                modelId: a.model.id,
                variantId: a.model.variant || null,
              }
            : null,
          permissions: ['read', 'glob', 'grep', 'edit', 'shell'].map(
            (action) => `${action}: approval required; existing deny rules retained`,
          ),
        })),
      revision: this.revision,
      source: this.seed.source,
      retrievedAt: this.seed.retrievedAt,
    };
  }
  get(p: string, m: string) {
    return this.all.get(this.key(p, m));
  }
  provider(id: string) {
    return this.providers.find((p) => p.id === id);
  }
  favorite(p: string, m: string, value: boolean) {
    if (!this.get(p, m)) throw Error('Model is not discoverable.');
    const key = this.key(p, m),
      values = new Set(this.repo.setting<string[]>('agent.favorites', []));
    value ? values.add(key) : values.delete(key);
    this.repo.saveSetting('agent.favorites', [...values]);
    this.all.get(key)!.favorite = value;
    this.revision++;
  }
  used(p: string, m: string) {
    const values = this.repo.setting<Record<string, string>>('agent.recentModels', {});
    values[this.key(p, m)] = new Date().toISOString();
    this.repo.saveSetting(
      'agent.recentModels',
      Object.fromEntries(
        Object.entries(values)
          .sort((a, b) => b[1].localeCompare(a[1]))
          .slice(0, 100),
      ),
    );
    const model = this.get(p, m);
    if (model) model.recentAt = values[this.key(p, m)];
  }
  search(input: { query: string; providerId: string; filter: string; offset: number }) {
    const words = input.query.toLowerCase().split(/\s+/).filter(Boolean);
    let items = [...this.all.values()].filter(
      (m) =>
        (!input.providerId || m.providerId === input.providerId) &&
        words.every((w) => `${m.providerId} ${m.name} ${m.id}`.toLowerCase().includes(w)),
    );
    const plans = this.repo.setting<string[]>(FREE_PLANS, []);
    const on = this.repo.setting<FreeOn>(FREE_ON, {});
    if (input.filter === 'free') items = items.filter((m) => m.inProject && freeKind(m, plans, on));
    if (input.filter === 'connected')
      items = items.filter((m) => m.inProject && m.connected === true);
    if (input.filter === 'ready')
      items = items.filter((m) => m.inProject && ['CONFIGURED', 'VERIFIED'].includes(m.readiness));
    if (input.filter === 'setup')
      items = items.filter((m) =>
        ['CATALOG_ONLY', 'AUTH_REQUIRED', 'UNKNOWN'].includes(m.readiness),
      );
    if (input.filter === 'favorites') items = items.filter((m) => m.favorite);
    if (input.filter === 'recent') items = items.filter((m) => m.recentAt);
    if (input.filter === 'project') items = items.filter((m) => m.inProject);
    items.sort(compareModels);
    return {
      items: structuredClone(items.slice(input.offset, input.offset + 60)).map((m) => ({ ...m, free: freeKind(m, plans, on) })),
      total: items.length,
      source: this.seed.source,
      retrievedAt: this.seed.retrievedAt,
    };
  }
}
