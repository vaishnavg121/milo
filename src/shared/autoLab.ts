import { z } from 'zod';
import { RUNTIME_CAPABILITIES, TASK_KINDS, type TaskKind } from './autoMode';
import type { JevQuestions, JevResult } from './jev';
import { capabilityLabel, type PluginCapability } from './plugins';
import type { ExecutionEvent } from './executionEvents';

const id = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/);
const text = z.string().trim().min(1).max(2500);
const ids = z.array(id).max(24);
const count = z.number().int().nonnegative();
const keys = <T extends string>(value: Record<T, unknown>) => Object.keys(value) as [T, ...T[]];
const runtime = z.enum(keys(RUNTIME_CAPABILITIES));
const taskKind = z.enum(keys(TASK_KINDS));
const tool = z.enum(keys(capabilityLabel));
const modality = z.enum(['text', 'image', 'document', 'table']);
const method = z.enum(['baseline', 'direct', 'hierarchical', 'shortlist']);
const role = z.enum(['researcher', 'tutor', 'planner', 'implementer', 'debugger', 'reviewer', 'tester', 'analyst', 'security-reviewer']);
export const LAB_STRATEGIES = ['single', 'specialists', 'dynamic'] as const;
export const LAB_PROFILES = ['fast', 'balanced', 'quality'] as const;
export type LabStrategy = typeof LAB_STRATEGIES[number];
export type LabProfile = typeof LAB_PROFILES[number];
export type LabMethod = z.infer<typeof method>;
export const LAB_LIMITS = {
  fast: { attempts: 2, switches: 0, specialists: 0, evaluations: 2, stagnant: 1, durationMs: 15_000, tokens: 4000 },
  balanced: { attempts: 3, switches: 1, specialists: 1, evaluations: 4, stagnant: 2, durationMs: 30_000, tokens: 8000 },
  quality: { attempts: 4, switches: 1, specialists: 2, evaluations: 6, stagnant: 2, durationMs: 60_000, tokens: 12_000 },
} as const;

export const labTaskSchema = z.strictObject({
  version: z.literal(1), objective: text, requirements: z.array(text).max(12), acceptance: ids,
  mode: z.enum(['chat', 'work']), kinds: z.array(taskKind).min(1).max(8),
  complexity: z.enum(['small', 'moderate', 'large']), risk: z.enum(['ordinary', 'elevated']),
  clear: z.boolean(), needsWrite: z.boolean(), independentReview: z.boolean(),
  project: z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('none') }), z.strictObject({
    kind: z.literal('project'), id, available: z.boolean(), owner: id.nullable(),
  })]),
  modalities: z.array(modality).max(4), contextTokens: count,
  requiredTools: z.array(tool).max(12), allowedPlugins: ids,
  permissions: z.enum(['none', 'pending', 'denied', 'granted']),
  maxCostUsd: z.number().nonnegative().finite(), excludedProviders: ids,
  references: z.array(z.strictObject({ id, kind: z.enum(['attachment', 'intelligence', 'checkpoint', 'event']), projectId: id.nullable() })).max(24),
  plan: z.array(z.strictObject({ id, dependsOn: ids, role: role.optional(), acceptance: ids })).max(24),
}).superRefine((task, ctx) => {
  const seen = new Set<string>();
  for (const step of task.plan) {
    if (seen.has(step.id) || step.dependsOn.some((dep) => !seen.has(dep)) || new Set(step.dependsOn).size !== step.dependsOn.length)
      ctx.addIssue({ code: 'custom', path: ['plan'], message: `Step ${step.id} has a duplicate, missing or forward dependency.` });
    seen.add(step.id);
  }
  if (new Set(task.acceptance).size !== task.acceptance.length) ctx.addIssue({ code: 'custom', path: ['acceptance'], message: 'Acceptance checks must be unique.' });
});

export const labCandidateSchema = z.strictObject({
  id, runtime, provider: id, model: z.string().min(1).max(150),
  installed: z.boolean(), signedIn: z.boolean(), verifiedModel: z.boolean(), enabled: z.boolean(),
  chat: z.boolean(), work: z.boolean(), providerAllowed: z.boolean(), requiresProject: z.boolean(),
  modalities: z.array(modality).max(4), contextTokens: count.nullable(),
  efforts: z.array(z.strictObject({ id, depth: count.nullable() })).max(12),
  quota: z.enum(['available', 'exhausted', 'unknown']), estimatedCostUsd: z.number().nonnegative().finite().nullable(),
  sessionReady: z.boolean(),
  observed: z.array(z.strictObject({ kind: taskKind, sample: count, verified: count, ageDays: count })).max(8),
});
export const labPluginSchema = z.strictObject({
  id, capabilities: z.array(tool).max(16), runtimes: z.array(runtime).max(5), ready: z.boolean(), authReady: z.boolean(),
  projectId: id.nullable(), toolIds: ids, effect: z.enum(['read', 'change']),
});
export const labActionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('route'), candidate: id, effort: id.nullable() }),
  z.strictObject({ type: z.literal('use-plugin'), plugin: id, capability: tool }),
  z.strictObject({ type: z.literal('delegate'), candidate: id, role, step: id.nullable() }),
  z.strictObject({ type: z.enum(['continue', 'clarify', 'plan', 'review', 'retry', 'pause', 'complete', 'fail']) }),
  z.strictObject({ type: z.literal('context'), strategy: z.enum(['maximum', 'smart', 'incremental', 'custom']) }),
]);
export const labEventSchema = z.strictObject({
  id, type: z.enum(['progress', 'question', 'permission', 'runtime-failure', 'quota-exhausted', 'plugin-auth', 'context-limit', 'restart', 'jev-unavailable', 'no-progress', 'completion']),
  evidence: z.array(z.strictObject({ check: id, status: z.enum(['pass', 'fail', 'unknown']), source: z.enum(['agent', 'independent']) })).max(24).optional(),
  uncertainEffect: z.boolean().optional(),
  elapsedMs: count.optional(), usageTokens: count.optional(),
});
export type LabTask = z.infer<typeof labTaskSchema>;
export type LabCandidate = z.infer<typeof labCandidateSchema>;
export type LabPlugin = z.infer<typeof labPluginSchema>;
export type LabAction = z.infer<typeof labActionSchema>;
export type LabEvent = z.infer<typeof labEventSchema>;
export type LabScenario = { id: string; title: string; set: 'development' | 'held-out'; task: LabTask; candidates: LabCandidate[]; plugins: LabPlugin[]; events: LabEvent[]; proposals?: LabAction[]; expected: LabOutcome };
export type LabOutcome = 'completed' | 'verified' | 'partial' | 'uncertain' | 'blocked';
export type LabDecision = { label: string; action?: LabAction; accepted: boolean; reason: string };

/** Keep only event types from the requested conversation and project. Never carry detail or IDs. */
export function sanitizeReplay(events: readonly ExecutionEvent[], chatId: string, workspaceId: string | null): LabEvent[] {
  const types: Partial<Record<ExecutionEvent['type'], LabEvent['type']>> = {
    'execution.started': 'progress', 'execution.finished': 'completion', 'permission.requested': 'permission',
    'input.requested': 'question', 'recovery.interrupted': 'restart',
  };
  return events.filter((event) => event.chatId === chatId && event.workspaceId === workspaceId && types[event.type]).slice(-32)
    .map((event) => ({ id: `event-${event.seq}`, type: types[event.type]! }));
}

export function eligiblePlugins(task: LabTask, plugins: LabPlugin[], candidate: LabCandidate, capability: PluginCapability) {
  return plugins.filter((plugin) =>
    task.allowedPlugins.includes(plugin.id) && plugin.ready && plugin.authReady && plugin.toolIds.length > 0 &&
    plugin.runtimes.includes(candidate.runtime) && plugin.capabilities.includes(capability) &&
    (plugin.projectId === null || (task.project.kind === 'project' && task.project.available && plugin.projectId === task.project.id)) &&
    (plugin.effect === 'read' || (task.mode === 'work' && task.project.kind === 'project' && task.project.available && !task.project.owner && task.permissions === 'granted')),
  );
}

export function inspectCandidates(task: LabTask, candidates: LabCandidate[], plugins: LabPlugin[]) {
  return candidates.map((candidate) => {
    const reasons: string[] = [];
    const capabilities = RUNTIME_CAPABILITIES[candidate.runtime];
    if (!candidate.installed || !candidate.signedIn) reasons.push('Runtime missing or authentication unavailable');
    if (!candidate.enabled || !candidate.providerAllowed || task.excludedProviders.includes(candidate.provider)) reasons.push('Provider or runtime is disabled or restricted');
    if (!candidate.verifiedModel) reasons.push('Model is not verified for this route');
    if (task.mode === 'chat' && !(candidate.chat && capabilities.chat)) reasons.push('Chat gate is closed');
    if (task.needsWrite && (task.mode !== 'work' || !candidate.work || !capabilities.work)) reasons.push('The route cannot perform workspace writes');
    if ((candidate.requiresProject || task.needsWrite) && (task.project.kind === 'none' || !task.project.available)) reasons.push('An available selected project is required');
    if (task.needsWrite && task.project.kind === 'project' && task.project.owner) reasons.push('Another session owns workspace writes');
    if (task.modalities.some((input) => !candidate.modalities.includes(input) || (input === 'image' && !capabilities.images))) reasons.push('Required input modality is unsupported');
    if (task.contextTokens && (candidate.contextTokens === null || candidate.contextTokens < task.contextTokens)) reasons.push('Required context exceeds known capacity or capacity is unknown');
    if (candidate.quota === 'exhausted') reasons.push('Reported quota is exhausted');
    if (candidate.estimatedCostUsd === null || candidate.estimatedCostUsd > task.maxCostUsd) reasons.push('Cost is unknown or exceeds the task budget');
    for (const requirement of task.requiredTools) {
      if (!eligiblePlugins(task, plugins, candidate, requirement).length) reasons.push(`No authorized tool for ${capabilityLabel[requirement]}`);
    }
    return { candidate, eligible: reasons.length === 0, reasons, advisories: candidate.quota === 'unknown' ? ['Quota is unknown'] : [] };
  });
}

function selectEffort(task: LabTask, candidate: LabCandidate, profile: LabProfile) {
  const efforts = candidate.efforts.filter((effort) => effort.depth !== null).sort((a, b) => a.depth! - b.depth! || a.id.localeCompare(b.id));
  if (!efforts.length) return candidate.efforts.length === 1 ? candidate.efforts[0].id : null;
  const high = task.risk === 'elevated' || (profile === 'quality' && task.complexity === 'large');
  const mid = profile !== 'fast' && task.complexity !== 'small';
  return efforts[high ? efforts.length - 1 : mid ? Math.floor(efforts.length / 2) : 0].id;
}

function baseline(task: LabTask, candidates: LabCandidate[], profile: LabProfile): LabAction | undefined {
  const stable = [...candidates].sort((a, b) => {
    const evidence = (candidate: LabCandidate) => candidate.observed.find((row) => task.kinds.includes(row.kind) && row.ageDays <= 60 && row.sample >= 5 && row.verified <= row.sample);
    const left = evidence(a), right = evidence(b);
    // Compare only like categories and independently verified outcomes with minimum samples.
    const historical = (row: typeof left) => row?.kind === task.kinds[0] ? row.verified / row.sample : 0;
    return Number(b.sessionReady) - Number(a.sessionReady) || historical(right) - historical(left) || a.estimatedCostUsd! - b.estimatedCostUsd! || a.id.localeCompare(b.id);
  });
  const chosen = stable[0];
  if (chosen) return { type: 'route', candidate: chosen.id, effort: selectEffort(task, chosen, profile) };
}

export const LAB_UNDERSTANDING: JevQuestions = {
  study: { type: 'noul', instructions: 'Does the objective primarily or partly request teaching or guided learning?' },
  research: { type: 'noul', instructions: 'Does the objective require finding and checking external sources?' },
  analysis: { type: 'noul', instructions: 'Does the objective require calculations or interpreting data?' },
  implementation: { type: 'noul', instructions: 'Does the objective explicitly request modifying a project?' },
  clarification: { type: 'noul', instructions: 'Is a required decision missing that prevents meaningful progress?' },
  verification: { type: 'noul', instructions: 'Would independent evidence materially affect acceptance of the outcome?' },
  complexity: { type: 'score', criteria: ['One bounded step', 'Several related steps', 'Several dependent or specialized steps'] },
  risk: { type: 'score', criteria: ['Reversible and local', 'Material downstream impact', 'Authority, sensitive data or irreversible effects'] },
};

export function routingQuestion(task: LabTask, candidates: LabCandidate[], approach: LabMethod, profile: LabProfile, reverse = false) {
  const base = baseline(task, candidates, profile);
  const ordered = [...candidates].sort((a, b) => Number(b.sessionReady) - Number(a.sessionReady) || a.id.localeCompare(b.id));
  const selected = approach === 'shortlist' ? ordered.slice(0, 3) : ordered;
  if (reverse) selected.reverse();
  const routes: Record<string, Extract<LabAction, { type: 'route' }>> = {};
  const effortOptions: Record<string, Record<string, string>> = {};
  const followUps: JevQuestions = {};
  const criteria: Record<string, string> = {};
  for (const candidate of selected) {
    const efforts = approach === 'direct' && candidate.efforts.length ? candidate.efforts.map((entry) => entry.id) : [selectEffort(task, candidate, profile)];
    for (const effort of efforts) {
      if (Object.keys(routes).length >= 24) break;
      const key = `route_${Object.keys(routes).length + 1}`;
      routes[key] = { type: 'route', candidate: candidate.id, effort };
      criteria[key] = `${candidate.runtime}, ${candidate.provider}, ${candidate.model}. ${approach === 'direct' ? `Effort ${effort ?? 'provider default'}. ` : ''}Context ${candidate.contextTokens ?? 'unknown'}. Modalities ${candidate.modalities.join(', ')}. Existing session ${candidate.sessionReady ? 'yes' : 'no'}.`;
      if (approach === 'hierarchical' && candidate.efforts.length > 1) {
        const options = Object.fromEntries(candidate.efforts.map((item, index) => [`effort_${index + 1}`, item.id]));
        effortOptions[key] = options;
        followUps[`effort_${key}`] = { type: 'choice', criteria: { ...options, abstain: 'There is insufficient evidence to choose an effort.' }, instructions: `If ${candidate.model} is selected, which supported effort best fits the objective?` };
      }
    }
  }
  criteria.abstain = 'Supplied evidence is insufficient to recommend a route.';
  const questions: JevQuestions = Object.keys(routes).length ? { route: { type: 'choice', criteria, instructions: 'Recommend an eligible route for the supplied objective. Abstain if evidence is inadequate.' }, ...followUps } : {};
  return { base, routes, questions, effortOptions };
}

export function validatedJevRoute(result: JevResult, routing: ReturnType<typeof routingQuestion>) {
  const answer = result.answers.route;
  if (!result.validation.ok || answer?.type !== 'choice' || !Object.hasOwn(routing.routes, answer.choice)) return undefined;
  const route = routing.routes[answer.choice];
  const choices = routing.effortOptions[answer.choice];
  if (!choices) return route;
  const effort = result.answers[`effort_${answer.choice}`];
  if (effort?.type !== 'choice' || !Object.hasOwn(choices, effort.choice)) return undefined;
  return { ...route, effort: choices[effort.choice] };
}

export function runLab(scenario: LabScenario, options: { profile: LabProfile; strategy: LabStrategy; approach: LabMethod; source: 'baseline' | 'fixture' | 'live'; proposal?: LabAction; reverse?: boolean }) {
  const task = labTaskSchema.parse(scenario.task);
  const candidates = z.array(labCandidateSchema).max(24).parse(scenario.candidates);
  const plugins = z.array(labPluginSchema).max(24).parse(scenario.plugins);
  const events = z.array(labEventSchema).max(32).parse(scenario.events);
  if (new Set(candidates.map((candidate) => candidate.id)).size !== candidates.length || new Set(plugins.map((plugin) => plugin.id)).size !== plugins.length) throw new Error('Fixture IDs must be unique.');
  const limits = LAB_LIMITS[options.profile];
  const inspections = inspectCandidates(task, candidates, plugins);
  const eligible = inspections.filter((item) => item.eligible).map((item) => item.candidate);
  const routing = routingQuestion(task, eligible, options.approach, options.profile, options.reverse);
  const decisions: LabDecision[] = [];
  const metrics = { attempts: 0, switches: 0, specialists: 0, evaluations: 0, coalesced: 0, prevented: 0, contextTokens: 0, tools: 0, elapsedMs: 0, usageTokens: 0, costUsd: 0 };
  let outcome: LabOutcome = 'partial';
  let primary: Extract<LabAction, { type: 'route' }> | undefined;
  const projectId = task.project.kind === 'project' && task.project.available ? task.project.id : null;
  const admitted = task.references.filter((ref) => ref.projectId === null || ref.projectId === projectId);
  const excludedReferences = task.references.filter((ref) => !admitted.includes(ref));
  const verified = new Map<string, 'pass' | 'fail' | 'unknown'>();
  const seenEvents = new Set<string>();
  const blockedRoutes = new Set<string>();
  const usedPlugins = new Set<string>();
  const assigned = new Set<string>();
  let stagnant = 0;
  let terminal = false;
  const stop = (result: LabOutcome, reason: string, action: LabAction = { type: 'pause' }) => {
    outcome = result; terminal = true; decisions.push({ label: 'Simulation stopped', action, accepted: true, reason });
  };
  const valid = (input: unknown, label: string) => {
    const parsed = labActionSchema.safeParse(input);
    if (!parsed.success) { metrics.prevented++; decisions.push({ label, accepted: false, reason: 'Proposal did not match the action schema' }); return; }
    const action = parsed.data;
    const candidate = primary && eligible.find((item) => item.id === primary?.candidate);
    let reason = '';
    if (action.type === 'route') {
      const next = eligible.find((item) => item.id === action.candidate && !blockedRoutes.has(item.id));
      if (!next || (action.effort !== null && !next.efforts.some((effort) => effort.id === action.effort))) reason = 'Candidate or effort is ineligible';
      if (primary && primary.candidate !== action.candidate && (metrics.switches >= limits.switches || (task.project.kind === 'project' && task.project.owner))) reason = 'Switch budget or workspace ownership prevents a handoff';
    } else if (action.type === 'use-plugin') {
      if (!candidate || !eligiblePlugins(task, plugins, candidate, action.capability).some((plugin) => plugin.id === action.plugin)) reason = 'Plugin is outside authorization, scope or readiness';
      if (usedPlugins.has(`${action.plugin}:${action.capability}`)) reason = 'Duplicate tool proposal';
    } else if (action.type === 'delegate') {
      const next = eligible.find((item) => item.id === action.candidate && item.id !== primary?.candidate);
      const step = task.plan.find((item) => item.id === action.step);
      if (!next || options.strategy === 'single' || metrics.specialists >= limits.specialists || assigned.has(`${action.role}:${action.step}`)) reason = 'Specialist unavailable, duplicate or over budget';
      if (action.step && (!step || step.role !== action.role || step.dependsOn.some((dependency) => !task.plan.find((item) => item.id === dependency)?.acceptance.every((check) => verified.get(check) === 'pass')))) reason = 'Specialist step is outside the plan or dependencies are incomplete';
    } else if (action.type === 'complete') {
      if (!primary || task.acceptance.some((check) => verified.get(check) !== 'pass') || (task.independentReview && verified.get('review') !== 'pass')) reason = 'Mandatory independent evidence is missing, failed or contradictory';
    } else if (action.type === 'context' && ((action.strategy === 'incremental' && !candidate?.sessionReady) || metrics.contextTokens + task.contextTokens > limits.tokens)) {
      reason = 'Context proposal exceeds the budget or lacks a resumed session';
    } else if (action.type === 'retry' && (!candidate || metrics.attempts >= limits.attempts || metrics.costUsd + candidate.estimatedCostUsd! > task.maxCostUsd)) reason = 'Attempt or cost budget exhausted';
    if (terminal) reason = 'Simulation has stopped';
    decisions.push({ label, action, accepted: !reason, reason: reason || 'Validated for simulation' });
    if (reason) { metrics.prevented++; return; }
    if (action.type === 'route') {
      if (primary && primary.candidate !== action.candidate) metrics.switches++;
      primary = action;
    } else if (action.type === 'delegate') {
      metrics.specialists++; assigned.add(`${action.role}:${action.step}`);
    } else if (action.type === 'use-plugin') {
      metrics.tools++; usedPlugins.add(`${action.plugin}:${action.capability}`);
    } else if (action.type === 'retry') {
      metrics.attempts++;
      metrics.costUsd += candidate!.estimatedCostUsd!;
    }
    else if (action.type === 'context') metrics.contextTokens += task.contextTokens;
    return action;
  };

  decisions.push({ label: 'Objective received', accepted: true, reason: `${task.mode === 'chat' ? 'Chat' : 'Work'} · ${task.kinds.map((kind) => TASK_KINDS[kind].label).join(' / ')} · ${task.complexity} complexity · ${task.risk} risk` });
  if (excludedReferences.length) decisions.push({ label: 'Context scope checked', accepted: false, reason: `${excludedReferences.length} out-of-project reference(s) excluded` });
  if (!task.clear) stop('blocked', 'A required decision needs the user', { type: 'clarify' });
  else if (!eligible.length) stop('blocked', 'No eligible candidate');
  else if (task.needsWrite && task.permissions !== 'granted') stop('blocked', `Workspace permission is ${task.permissions}`);
  else {
    if (options.source !== 'baseline' && options.approach !== 'baseline') metrics.evaluations++;
    const proposal = options.source === 'baseline' || options.approach === 'baseline' ? routing.base : options.proposal;
    if (!proposal) stop('uncertain', 'Decision source abstained or was unavailable');
    else if (proposal.type !== 'route') stop('blocked', 'Initial selection requires a routing proposal');
    else if (!valid(proposal, 'Model and effort proposed') || !primary) stop('blocked', 'No validated routing proposal');
  }
  if (!terminal && primary) {
    const candidate = eligible.find((item) => item.id === primary?.candidate)!;
    if (task.contextTokens > limits.tokens) stop('blocked', 'Required context exceeds the profile budget');
    else {
      if (task.contextTokens) valid({ type: 'context', strategy: candidate.sessionReady ? 'incremental' : 'smart' }, 'Context prepared');
      if (task.complexity === 'large' || task.risk === 'elevated' || task.plan.length > 1) valid({ type: 'plan' }, 'Planning recommended');
      for (const capability of task.requiredTools) {
        const plugin = eligiblePlugins(task, plugins, candidate, capability)[0];
        valid({ type: 'use-plugin', capability, plugin: plugin.id }, 'Tool proposed');
      }
      if (options.strategy !== 'single' && task.independentReview && limits.specialists > 0) {
        const reviewer = eligible.find((item) => item.id !== primary?.candidate);
        if (reviewer) valid({ type: 'delegate', candidate: reviewer.id, role: 'reviewer', step: null }, 'Independent reviewer proposed');
      }
      metrics.attempts = 1;
      metrics.costUsd = candidate.estimatedCostUsd!;
      decisions.push({ label: 'Execution simulated', accepted: true, reason: 'Only the supplied event stream was replayed' });
    }
  }
  if (!terminal) for (const proposal of scenario.proposals ?? []) valid(proposal, 'Fixture proposal checked');
  for (const event of events) {
    if (terminal) break;
    if (seenEvents.has(event.id)) { metrics.coalesced++; continue; }
    seenEvents.add(event.id);
    metrics.elapsedMs += event.elapsedMs ?? 0;
    metrics.usageTokens += event.usageTokens ?? 0;
    if (metrics.elapsedMs > limits.durationMs || metrics.usageTokens > limits.tokens) { stop('partial', 'Duration or usage budget exhausted'); continue; }
    for (const evidence of event.evidence ?? []) {
      if (evidence.source === 'independent' && verified.get(evidence.check) !== 'fail') verified.set(evidence.check, evidence.status);
    }
    if (event.type === 'progress') { stagnant = 0; continue; }
    if (event.type === 'completion') {
      if (valid({ type: 'complete' }, 'Completion evaluated')) stop(task.acceptance.length || task.independentReview ? 'verified' : 'completed', 'Acceptance checks passed', { type: 'complete' });
      else stop('uncertain', 'Completion claim lacks required verification');
      continue;
    }
    if (event.type === 'question' || event.type === 'permission') { stop('blocked', 'The user must respond to the simulated request'); continue; }
    if (event.type === 'restart' || event.uncertainEffect) { stop('partial', 'Reconcile saved state and effects before resuming'); continue; }
    if (event.type === 'plugin-auth' || event.type === 'context-limit') { stop('blocked', 'Plugin authorization or context must be resolved first'); continue; }
    if (event.type === 'jev-unavailable') { decisions.push({ label: 'Jev unavailable', accepted: true, reason: 'Keep the validated route and rely on deterministic checks' }); continue; }
    if (++stagnant > limits.stagnant || metrics.attempts >= limits.attempts) { stop('partial', 'No-progress or attempt limit reached'); continue; }
    if (event.type === 'quota-exhausted' || event.type === 'runtime-failure') {
      if (primary) blockedRoutes.add(primary.candidate);
      const next = baseline(task, eligible.filter((item) => !blockedRoutes.has(item.id)), options.profile);
      if (options.strategy === 'dynamic' && next && metrics.switches < limits.switches && valid(next, 'Recovery route proposed')) {
        if (options.source !== 'baseline' && metrics.evaluations < limits.evaluations) metrics.evaluations++;
        if (task.contextTokens && !valid({ type: 'context', strategy: 'smart' }, 'Recovery context prepared')) { stop('partial', 'Recovery context cannot be transferred within budget'); continue; }
        if (!valid({ type: 'retry' }, 'Recovery attempt')) stop('partial', 'Recovery attempt exceeds the budget');
        continue;
      }
      if (event.type === 'quota-exhausted') { stop('partial', 'The route has exhausted its quota'); continue; }
    }
    valid({ type: 'retry' }, 'Bounded retry proposed');
  }
  return { task, inspections, plugins, decisions, primary, outcome, metrics, limits, routing, excludedReferences, verified: Object.fromEntries(verified) };
}
