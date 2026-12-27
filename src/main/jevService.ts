import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import type { Repository } from './database';
import { decryptWindowsSecret, encryptWindowsSecret, isWindowsSecret } from './windowsSecrets';
import { redactSecrets } from './secretRedaction';
import {
  JEV_INPUT_USD_PER_MTOK,
  JEV_PROVIDERS,
  type JevAnswer,
  type JevJournalEntry,
  type JevProvider,
  type JevQuestions,
  type JevResult,
  type JevStatus,
  type Picker,
} from '../shared/jev';

const QUESTION_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** Default per-request context is 64k tokens (state plus all questions); stay well inside it. */
const MAX_STATE_CHARS = 200_000;
const TIMEOUT_MS = 30_000;
const isProbability = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;

/** Check a request before anything is sent (and billed). */
export function validateQuestions(questions: JevQuestions): string[] {
  const errors: string[] = [];
  const ids = Object.keys(questions);
  if (!ids.length) errors.push('Add at least one question.');
  for (const id of ids) {
    const q = questions[id];
    if (!QUESTION_ID.test(id)) errors.push(`Question name "${id}" may use letters, digits, _ and - (up to 64).`);
    if (q.type === 'noul') {
      if (!q.instructions?.trim()) errors.push(`${id}: a yes/no question needs instructions.`);
    } else if (q.type === 'choice') {
      const options = Object.keys(q.criteria || {});
      if (options.length < 1 || options.length > 255) errors.push(`${id}: a choice needs 1 to 255 options.`);
      if (options.some((o) => !o.trim())) errors.push(`${id}: option names cannot be empty.`);
      if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) errors.push(`${id}: option names must be unique.`);
    } else if (q.type === 'score') {
      if (!Array.isArray(q.criteria) || q.criteria.length < 2 || q.criteria.length > 10) errors.push(`${id}: a score needs 2 to 10 levels.`);
      if ((q.criteria || []).some((c) => !String(c).trim())) errors.push(`${id}: score levels cannot be empty.`);
    } else errors.push(`${id}: unsupported question type.`);
  }
  return errors;
}

/** Normalize and validate one provider response against the questions that were asked. */
export function normalizeAnswers(questions: JevQuestions, body: any): { answers: Record<string, JevAnswer>; errors: string[] } {
  const errors: string[] = [];
  const answers: Record<string, JevAnswer> = {};
  const raw = body?.answers;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { answers, errors: ['The response has no answers object.'] };
  for (const extra of Object.keys(raw)) if (!(extra in questions)) errors.push(`Unexpected answer "${extra}".`);
  for (const [id, q] of Object.entries(questions)) {
    const a = raw[id];
    if (!a) {
      errors.push(`No answer for "${id}".`);
      continue;
    }
    if (a.type !== q.type) {
      errors.push(`"${id}" answered as ${a.type}, asked as ${q.type}.`);
      continue;
    }
    if (q.type === 'noul') {
      if (!isProbability(a.noul)) errors.push(`"${id}": probability ${a.noul} is not between 0 and 1.`);
      else answers[id] = { type: 'noul', probabilityYes: a.noul };
    } else {
      const probabilities = a.probabilities && typeof a.probabilities === 'object' ? (a.probabilities as Record<string, number>) : null;
      if (!probabilities || Object.values(probabilities).some((p) => !isProbability(p))) {
        errors.push(`"${id}": probabilities are missing or out of range.`);
        continue;
      }
      const total = Object.values(probabilities).reduce((s, p) => s + p, 0);
      if (Math.abs(total - 1) > 0.02) errors.push(`"${id}": probabilities add up to ${total.toFixed(3)}, not 1.`);
      const confidence = a.confidence === null || a.confidence === undefined ? null : isProbability(a.confidence) ? a.confidence : NaN;
      if (Number.isNaN(confidence)) errors.push(`"${id}": confidence is out of range.`);
      if (q.type === 'choice') {
        const options = Object.keys(q.criteria);
        if (!options.includes(a.choice)) errors.push(`"${id}": "${a.choice}" is not one of the options.`);
        if (Object.keys(probabilities).some((k) => !options.includes(k))) errors.push(`"${id}": probabilities name unknown options.`);
        answers[id] = { type: 'choice', choice: String(a.choice), confidence: Number.isNaN(confidence) ? null : confidence, probabilities };
      } else {
        const levels = q.criteria.length;
        if (typeof a.score !== 'number' || a.score < 0 || a.score > levels - 1) errors.push(`"${id}": score ${a.score} is outside 0–${levels - 1}.`);
        if (Object.keys(probabilities).some((k) => !/^\d+$/.test(k) || Number(k) >= levels)) errors.push(`"${id}": probabilities name unknown levels.`);
        answers[id] = { type: 'score', score: Number(a.score), confidence: Number.isNaN(confidence) ? null : confidence, probabilities, legend: a.legend && typeof a.legend === 'object' ? a.legend : {} };
      }
    }
  }
  return { answers, errors };
}

class JevError extends Error {
  constructor(message: string, readonly kind: 'auth' | 'billing' | 'rate' | 'overloaded' | 'invalid' | 'timeout' | 'network' | 'cancelled' | 'config') {
    super(message);
  }
}

type Fetch = typeof fetch;

/**
 * The decision service: one configured provider, its key in DPAPI storage, typed evaluations,
 * validation, bounded retries and a journal. It never executes anything.
 */
export class JevService {
  private keyPresent = false;
  private inflight = new Map<string, AbortController>();

  constructor(
    private repo: Repository,
    private folder: string,
    // Looked up per call so the journey tests can stand in for the network in the main process.
    private fetchImpl: Fetch = (input, init) => globalThis.fetch(input, init),
    private sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  private get keyFile() {
    return path.join(this.folder, 'jev.key');
  }

  async load() {
    try {
      this.keyPresent = isWindowsSecret(await readFile(this.keyFile));
    } catch {
      this.keyPresent = false;
    }
  }

  private config() {
    const provider = this.repo.setting<JevProvider>('jev.provider', 'typesafe');
    const model = this.repo.setting<string>('jev.model', JEV_PROVIDERS[provider].defaultModel);
    return { provider, model };
  }

  status(): JevStatus {
    const { provider, model } = this.config();
    const verified = this.repo.setting<{ at: string; model: string; provider: JevProvider } | null>('jev.verified', null);
    const usage = this.repo.db
      .prepare("SELECT count(*) AS n, coalesce(sum(json_extract(usage, '$.inputTokens')),0) AS tokens, coalesce(sum(json_extract(cost, '$.value')),0) AS cost FROM jev_journal WHERE usage IS NOT NULL")
      .get() as { n: number; tokens: number; cost: number };
    return {
      provider,
      model,
      keyPresent: this.keyPresent,
      picker: this.keyPresent ? this.repo.setting<Picker>('jev.picker', 'jev') : 'milo',
      verifiedAt: verified?.provider === provider ? verified.at : null,
      verifiedModel: verified?.provider === provider ? verified.model : null,
      lastError: this.repo.setting<string>('jev.lastError', ''),
      usage: { evaluations: usage.n, inputTokens: usage.tokens, costUsd: usage.cost },
    };
  }

  configure(provider: JevProvider, model: string) {
    if (!(provider in JEV_PROVIDERS)) throw Error('Unknown Jev provider.');
    if (!/^[\w./-]{1,80}$/.test(model)) throw Error('That model name is not valid.');
    const before = this.config();
    this.repo.saveSetting('jev.provider', provider);
    this.repo.saveSetting('jev.model', model);
    // A key belongs to one issuer: changing provider requires entering that provider's key.
    if (before.provider !== provider) {
      this.repo.saveSetting('jev.verified', null);
      void this.removeKey();
    }
    return this.status();
  }

  /** The choice outlives the key: whoever chose Milo keeps him when a key is saved again. */
  choose(picker: Picker) {
    if (picker === 'jev' && !this.keyPresent) throw Error('Jev needs a key first. Add it in Settings > AI & Agents > Jev.');
    this.repo.saveSetting('jev.picker', picker);
    return this.status();
  }

  async saveKey(key: string) {
    const clean = key.trim();
    if (!/^[\x21-\x7e]{16,512}$/.test(clean)) throw Error('That does not look like an API key.');
    await mkdir(this.folder, { recursive: true });
    const temporary = `${this.keyFile}.${randomUUID()}.tmp`;
    await writeFile(temporary, await encryptWindowsSecret(clean), { mode: 0o600, flag: 'wx' });
    await rename(temporary, this.keyFile);
    this.keyPresent = true;
    this.repo.saveSetting('jev.verified', null);
    this.repo.saveSetting('jev.lastError', '');
    return this.status();
  }

  async removeKey() {
    await unlink(this.keyFile).catch(() => {});
    this.keyPresent = false;
    this.repo.saveSetting('jev.verified', null);
    return this.status();
  }

  private async key() {
    if (!this.keyPresent) throw new JevError('Add your Jev API key in Settings → AI & Agents → Jev first.', 'config');
    try {
      return await decryptWindowsSecret(await readFile(this.keyFile));
    } catch {
      throw new JevError('The saved Jev key could not be decrypted for this Windows user. Add it again.', 'config');
    }
  }

  /** One HTTP call to the configured provider only. Retries only 429/529 (not processed), at most twice. */
  private async call(pathname: string, init: { method: 'GET' | 'POST'; body?: unknown }, signal: AbortSignal) {
    const { provider } = this.config();
    const url = `${JEV_PROVIDERS[provider].baseUrl}${pathname}`;
    const key = await this.key();
    for (let attempt = 0; ; attempt++) {
      // Cancelled (or timed out) before sending: nothing goes out.
      if (signal.aborted) throw new JevError((signal.reason as Error)?.message === 'timeout' ? 'Timed out before sending.' : 'Cancelled.', (signal.reason as Error)?.message === 'timeout' ? 'timeout' : 'cancelled');
      let response: Response;
      try {
        response = await this.fetchImpl(url, {
          method: init.method,
          headers: { Authorization: `Bearer ${key}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
          ...(init.body ? { body: JSON.stringify(init.body) } : {}),
          signal,
        });
      } catch (e) {
        if (signal.aborted) throw new JevError((signal.reason as Error)?.message === 'timeout' ? `No answer from ${JEV_PROVIDERS[provider].label} within ${TIMEOUT_MS / 1000} s.` : 'Cancelled.', (signal.reason as Error)?.message === 'timeout' ? 'timeout' : 'cancelled');
        // Not retried: the request may have been processed (and billed).
        throw new JevError(`Could not reach ${JEV_PROVIDERS[provider].label}: ${(e as Error).message}`, 'network');
      }
      const text = await response.text();
      let body: any = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        body = null;
      }
      if (response.ok) {
        if (!body) throw new JevError('The provider returned a response that is not JSON.', 'invalid');
        return { body, text };
      }
      const detail = redactSecrets(String(body?.detail ? (typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)) : body?.error?.message || body?.message || text || response.statusText).slice(0, 600)).text;
      if ((response.status === 429 || response.status === 529) && attempt < 2) {
        const after = Number(response.headers.get('retry-after'));
        await this.sleep(Math.min(Number.isFinite(after) && after > 0 ? after * 1000 : 1000 * 2 ** attempt, 10_000));
        if (signal.aborted) throw new JevError('Cancelled.', 'cancelled');
        continue;
      }
      if (response.status === 401 || response.status === 403 || body?.error_type === 'authentication_error' || body?.error?.type === 'authentication_error')
        throw new JevError(`${JEV_PROVIDERS[provider].label} refused the key (${response.status}). Check that it was issued by ${JEV_PROVIDERS[provider].label}, or replace it.`, 'auth');
      if (response.status === 402 || /credit|billing|payment/i.test(detail)) throw new JevError(`Billing: ${detail}`, 'billing');
      if (response.status === 429) throw new JevError(`Rate limited by ${JEV_PROVIDERS[provider].label}. Try again shortly.`, 'rate');
      if (response.status === 529 || response.status >= 500) throw new JevError(`${JEV_PROVIDERS[provider].label} is unavailable right now (${response.status}).`, 'overloaded');
      throw new JevError(`The request was refused (${response.status}): ${detail}`, 'invalid');
    }
  }

  private abortable(requestId: string) {
    const controller = new AbortController();
    this.inflight.set(requestId, controller);
    const timer = setTimeout(() => controller.abort(new Error('timeout')), TIMEOUT_MS);
    return { signal: controller.signal, done: () => { clearTimeout(timer); this.inflight.delete(requestId); } };
  }

  cancel(requestId: string) {
    const c = this.inflight.get(requestId);
    if (!c) return false;
    c.abort(new Error('cancelled'));
    return true;
  }

  async models(): Promise<string[]> {
    const { signal, done } = this.abortable(randomUUID());
    try {
      const { body } = await this.call('/v1/models', { method: 'GET' }, signal);
      return Array.isArray(body?.models) ? body.models.map((m: any) => String(m?.name || '')).filter(Boolean) : [];
    } finally {
      done();
    }
  }

  async evaluate(input: { requestId: string; state: string; questions: JevQuestions; decisionType?: string; templateId?: string; templateVersion?: number; saveState?: boolean }): Promise<JevResult> {
    const { provider, model } = this.config();
    const errors = validateQuestions(input.questions);
    if (errors.length) throw new JevError(errors.join(' '), 'invalid');
    // Jev sees only what Milo sends: secret-looking values never leave.
    const state = redactSecrets(input.state).text;
    if (!state.trim()) throw new JevError('Describe the state to evaluate.', 'invalid');
    if (state.length > MAX_STATE_CHARS) throw new JevError(`The state is too long (${state.length} characters). Shorten it below ${MAX_STATE_CHARS}.`, 'invalid');
    // Checked before sending, so an oversized request is never billed. Estimate: characters ÷ 4.
    const estimated = Math.ceil((state.length + JSON.stringify(input.questions).length) / 4);
    const limit = JEV_PROVIDERS[provider].contextTokens;
    if (estimated > limit)
      throw new JevError(`About ${estimated.toLocaleString('en-US')} tokens is above ${JEV_PROVIDERS[provider].label}’s ${limit.toLocaleString('en-US')}-token limit per request. Shorten the state.`, 'invalid');
    const started = Date.now();
    const { signal, done } = this.abortable(input.requestId);
    const id = randomUUID();
    const entry = (fields: Partial<JevJournalEntry>): JevJournalEntry => ({
      id, at: new Date().toISOString(), provider, model, decisionType: input.decisionType || 'custom', templateId: input.templateId || null, templateVersion: input.templateVersion ?? null,
      stateRef: { sha256: createHash('sha256').update(state).digest('hex'), chars: state.length, saved: input.saveState ? state : null },
      questions: input.questions, answers: null, usage: null, costUsd: null, latencyMs: null, valid: false, error: '', ...fields,
    });
    try {
      const { body, text } = await this.call('/v1/systemone', { method: 'POST', body: { model, state, questions: input.questions } }, signal);
      const { answers, errors: problems } = normalizeAnswers(input.questions, body);
      const inputTokens = typeof body?.usage?.input_tokens === 'number' ? body.usage.input_tokens : null;
      const reported = Number(body?.provider_metadata?.gateway?.cost);
      const result: JevResult = {
        id,
        at: new Date().toISOString(),
        provider,
        model: String(body?.model || model),
        answers,
        usage: { inputTokens, outputTokens: typeof body?.usage?.output_tokens === 'number' ? body.usage.output_tokens : null },
        costUsd: Number.isFinite(reported) && reported >= 0 ? { value: reported, source: 'provider' } : inputTokens !== null ? { value: (inputTokens / 1e6) * JEV_INPUT_USD_PER_MTOK, source: 'estimate' } : null,
        latencyMs: Date.now() - started,
        validation: { ok: problems.length === 0, errors: problems },
        raw: redactSecrets(text.slice(0, 50_000)).text,
        templateId: input.templateId || null,
        templateVersion: input.templateVersion ?? null,
      };
      this.record(entry({ model: result.model, answers, usage: result.usage, costUsd: result.costUsd, latencyMs: result.latencyMs, valid: result.validation.ok, error: problems.join(' ') }));
      this.repo.saveSetting('jev.lastError', '');
      return result;
    } catch (e) {
      const message = (e as Error).message;
      this.record(entry({ latencyMs: Date.now() - started, error: message }));
      if (!(e instanceof JevError) || e.kind !== 'cancelled') this.repo.saveSetting('jev.lastError', message);
      throw e;
    } finally {
      done();
    }
  }

  /** A real, harmless evaluation that proves the key, provider and model work. */
  async test() {
    const models = await this.models().catch(() => [] as string[]);
    const result = await this.evaluate({
      requestId: randomUUID(),
      state: 'Connection check from Milo. The sky is blue.',
      questions: { check: { type: 'noul', instructions: 'The statement says the sky is blue.' } },
      decisionType: 'connection-test',
    });
    if (result.validation.ok) this.repo.saveSetting('jev.verified', { at: result.at, model: result.model, provider: result.provider });
    return { status: this.status(), result, models };
  }

  private record(e: JevJournalEntry) {
    this.repo.db
      .prepare('INSERT INTO jev_journal(id,at,provider,model,decisionType,templateId,templateVersion,stateRef,questions,answers,usage,cost,latencyMs,valid,error) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(e.id, e.at, e.provider, e.model, e.decisionType, e.templateId, e.templateVersion, JSON.stringify(e.stateRef), JSON.stringify(e.questions), e.answers ? JSON.stringify(e.answers) : null, e.usage ? JSON.stringify(e.usage) : null, e.costUsd ? JSON.stringify(e.costUsd) : null, e.latencyMs, e.valid ? 1 : 0, e.error);
    // Bounded: keep the latest 1000 entries.
    this.repo.db.prepare('DELETE FROM jev_journal WHERE id NOT IN (SELECT id FROM jev_journal ORDER BY at DESC LIMIT 1000)').run();
  }

  journal(action: { action: 'list' } | { action: 'delete'; id: string } | { action: 'clear' }): JevJournalEntry[] {
    if (action.action === 'delete') this.repo.db.prepare('DELETE FROM jev_journal WHERE id=?').run(action.id);
    if (action.action === 'clear') this.repo.db.prepare('DELETE FROM jev_journal').run();
    return (this.repo.db.prepare('SELECT * FROM jev_journal ORDER BY at DESC LIMIT 200').all() as any[]).map((r) => ({
      id: r.id, at: r.at, provider: r.provider, model: r.model, decisionType: r.decisionType, templateId: r.templateId, templateVersion: r.templateVersion,
      stateRef: JSON.parse(r.stateRef), questions: JSON.parse(r.questions), answers: r.answers ? JSON.parse(r.answers) : null,
      usage: r.usage ? JSON.parse(r.usage) : null, costUsd: r.cost ? JSON.parse(r.cost) : null, latencyMs: r.latencyMs, valid: Boolean(r.valid), error: r.error,
    }));
  }
}
