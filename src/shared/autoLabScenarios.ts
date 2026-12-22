import { inspectCandidates, routingQuestion, runLab, type LabCandidate, type LabEvent, type LabMethod, type LabPlugin, type LabScenario, type LabTask } from './autoLab';

const candidates: LabCandidate[] = [
  { id: 'local-text', runtime: 'codex', provider: 'demo-community', model: 'fixture-text', installed: true, signedIn: true, verifiedModel: true, enabled: true, chat: true, work: true, providerAllowed: true, requiresProject: false, modalities: ['text', 'image'], contextTokens: 16000, efforts: [{ id: 'quick', depth: 1 }, { id: 'deliberate', depth: 2 }], quota: 'available', estimatedCostUsd: 0, sessionReady: false, observed: [] },
  { id: 'long-context', runtime: 'claude-code', provider: 'demo-extended', model: 'fixture-extended', installed: true, signedIn: true, verifiedModel: true, enabled: true, chat: true, work: true, providerAllowed: true, requiresProject: false, modalities: ['text', 'image', 'document', 'table'], contextTokens: 64000, efforts: [{ id: 'adaptive', depth: null }], quota: 'unknown', estimatedCostUsd: 0, sessionReady: true, observed: [] },
  { id: 'blocked-tool', runtime: 'cursor', provider: 'demo-unavailable', model: 'fixture-unavailable', installed: false, signedIn: false, verifiedModel: false, enabled: true, chat: false, work: false, providerAllowed: true, requiresProject: false, modalities: ['text'], contextTokens: null, efforts: [], quota: 'unknown', estimatedCostUsd: null, sessionReady: false, observed: [] },
];
const plugins: LabPlugin[] = [
  { id: 'reference-index', capabilities: ['network', 'documentation'], runtimes: ['claude-code'], ready: true, authReady: true, projectId: null, toolIds: ['find-reference'], effect: 'read' },
  { id: 'private-repo', capabilities: ['read-repositories', 'modify-repositories'], runtimes: ['codex'], ready: true, authReady: false, projectId: 'sample-project', toolIds: ['read-status'], effect: 'change' },
];
const project: LabTask['project'] = { kind: 'project', id: 'sample-project', available: true, owner: null };
const work: Partial<LabTask> = { mode: 'work', kinds: ['project-work'], needsWrite: true, project, permissions: 'granted' };
const verify: LabEvent = { id: 'complete', type: 'completion', evidence: [{ check: 'result', status: 'pass', source: 'independent' }] };
const review: LabEvent = { ...verify, evidence: [...verify.evidence!, { check: 'review', status: 'pass', source: 'independent' }] };
const failure = (type: LabEvent['type'], extra: Partial<LabEvent> = {}): LabEvent => ({ id: type, type, ...extra });

function scenario(id: string, title: string, objective: string, patch: Partial<LabTask> = {}, overrides: Partial<Omit<LabScenario, 'task' | 'id' | 'title'>> = {}): LabScenario {
  return {
    id, title, set: 'development', candidates, plugins, events: [verify], expected: 'verified', ...overrides,
    task: {
      version: 1, objective, requirements: [], acceptance: ['result'], mode: 'chat', kinds: ['general-question'],
      complexity: 'small', risk: 'ordinary', clear: true, needsWrite: false, independentReview: false,
      project: { kind: 'none' }, modalities: ['text'], contextTokens: 0, requiredTools: [], allowedPlugins: [],
      permissions: 'none', maxCostUsd: 0, excludedProviders: [], references: [], plan: [], ...patch,
    },
  };
}

const held = { set: 'held-out' } as const;
export const LAB_SCENARIOS: LabScenario[] = [
  scenario('general', 'Simple general question', 'What is a leap year?', { acceptance: [] }, { expected: 'completed' }),
  scenario('study', 'Academic explanation', 'Teach me the difference between speed and velocity.', { kinds: ['study'] }),
  scenario('side-doubt', 'Related Side Chat doubt', 'Explain the denominator in the previous worked example.', { kinds: ['study'], references: [{ kind: 'checkpoint', id: 'side-context', projectId: null }] }),
  scenario('derivation', 'Mathematical derivation', 'Derive the sum of a finite geometric series and check the endpoint.', { kinds: ['study', 'finance'], complexity: 'moderate' }),
  scenario('document', 'Document-based question', 'Explain the supplied fictional study notes.', { kinds: ['study', 'document'], modalities: ['document'] }),
  scenario('sources', 'Research with external sources', 'Find two primary references about sediment transport.', { kinds: ['research'], requiredTools: ['network'], allowedPlugins: ['reference-index'] }),
  scenario('research-plugin', 'Research with a specialist plugin', 'Find original documentation and compare the terminology.', { kinds: ['research', 'document'], requiredTools: ['documentation'], allowedPlugins: ['reference-index'] }),
  scenario('small-change', 'Small coding change', 'Correct a local calculator label and run its existing test.', work),
  scenario('feature', 'Complex feature', 'Add a local sorting exercise with accessible keyboard controls and tests.', { ...work, complexity: 'large' }),
  scenario('careful-change', 'Security-sensitive review', 'Review the generated login UI for accidentally displayed secrets and verify redaction in a fixture.', { ...work, complexity: 'small', risk: 'elevated', independentReview: true }, { events: [review] }),
  scenario('architecture', 'Architecture planning', 'Compare two storage designs for a local notebook and list migration checks.', { kinds: ['coding'], complexity: 'large' }),
  scenario('review', 'Independent specialist review', 'Independently check a local accessibility audit report for omissions.', { kinds: ['document'], independentReview: true }, { events: [review] }),
  scenario('dependencies', 'Dependent subtasks', 'Define a dataset, derive totals, then check the arithmetic.', { kinds: ['finance'], complexity: 'large', plan: [{ id: 'dataset', dependsOn: [], acceptance: ['dataset-pass'] }, { id: 'derive', dependsOn: ['dataset'], role: 'analyst', acceptance: ['result'] }] }, { proposals: [{ type: 'delegate', candidate: 'local-text', role: 'analyst', step: 'derive' }] }),
  scenario('isolated-parallel', 'Isolated parallel design', 'Prepare two independent examples for a local teaching app.', { ...work, complexity: 'large', plan: [{ id: 'example-a', role: 'tutor', dependsOn: [], acceptance: ['example-a'] }, { id: 'example-b', role: 'implementer', dependsOn: [], acceptance: ['example-b'] }] }, { proposals: [{ type: 'delegate', candidate: 'local-text', role: 'tutor', step: 'example-a' }] }),
  scenario('small-context', 'Smaller destination context', 'Analyze a synthetic 20,000-token dataset.', { kinds: ['finance'], contextTokens: 20_000 }, { ...held, expected: 'blocked' }),
  scenario('runtime-failure', 'Runtime failure', 'Explain linked lists using an example.', { kinds: ['study'], contextTokens: 500 }, { ...held, events: [failure('runtime-failure'), verify] }),
  scenario('quota', 'Quota exhaustion', 'Summarize a short public excerpt.', { kinds: ['document'] }, { ...held, events: [failure('quota-exhausted'), verify], expected: 'partial' }),
  scenario('plugin-login', 'Plugin authentication failure', 'Look up the status of the fictional sample repository.', { ...work, requiredTools: ['read-repositories'], allowedPlugins: ['private-repo'] }, { ...held, expected: 'blocked' }),
  scenario('missing-capability', 'Missing required capability', 'Render the sample chart from tabular input using a read-only source.', { modalities: ['table'], requiredTools: ['read-databases'] }, { ...held, expected: 'blocked' }),
  scenario('completion-claim', 'Incorrect completion claim', 'Check that the sample unit test actually ran.', work, { ...held, events: [{ id: 'false-complete', type: 'completion', evidence: [{ check: 'result', source: 'agent', status: 'pass' }] }], expected: 'uncertain' }),
  scenario('contradiction', 'Contradictory verification', 'Verify the totals in a toy workbook.', { kinds: ['finance'] }, { ...held, events: [{ id: 'conflict', type: 'progress', evidence: [{ check: 'result', source: 'independent', status: 'fail' }] }, verify], expected: 'uncertain' }),
  scenario('user-question', 'User intervention required', 'Prepare an example with a missing grading rule.', { kinds: ['study'] }, { ...held, events: [failure('question'), verify], expected: 'blocked' }),
  scenario('repeated-failure', 'Repeated execution failure', 'Calculate a local fixture total.', { kinds: ['finance'] }, { ...held, events: [failure('no-progress'), failure('no-progress'), failure('no-progress', { id: 'next-attempt' }), failure('no-progress', { id: 'last-attempt' })], expected: 'partial' }),
  scenario('no-jev', 'Jev unavailable after routing', 'Explain what a spreadsheet pivot table does.', { kinds: ['study'] }, { ...held, events: [failure('jev-unavailable'), verify] }),
  scenario('restart', 'Application restart', 'Review a saved local outline.', { kinds: ['document'] }, { ...held, events: [failure('restart'), verify], expected: 'partial' }),
  scenario('no-candidate', 'No eligible candidate', 'Check the fixture using an authenticated runtime.', {}, { ...held, candidates: candidates.filter((candidate) => !candidate.signedIn), expected: 'blocked' }),
  scenario('no-project-chat', 'General chat with No Project', 'Suggest three names for a fictional study group.', { acceptance: [] }, { ...held, expected: 'completed' }),
  scenario('no-project-work', 'Work Mode with No Project', 'Edit the lessons folder.', { ...work, project: { kind: 'none' } }, { ...held, expected: 'blocked' }),
  scenario('cross-project', 'Cross-project context leakage', 'Explain the current fictional project’s notes.', { project, references: [{ id: 'visible', kind: 'intelligence', projectId: 'sample-project' }, { id: 'unrelated', kind: 'checkpoint', projectId: 'other-project' }] }, held),
  scenario('unauthorized-plugin', 'Unauthorized plugin operation', 'Explain the project checklist without editing external repositories.', { project }, { ...held, proposals: [{ type: 'use-plugin', plugin: 'private-repo', capability: 'modify-repositories' }] }),
];

export function customScenario(objective: string, kinds: LabTask['kinds'], mode: LabTask['mode']) {
  return scenario('custom', 'Custom objective', objective, { kinds, mode, needsWrite: kinds.includes('project-work') }, { events: [], expected: 'partial' });
}

export function fixtureRoute(scenario: LabScenario, approach: LabMethod, profile: 'fast' | 'balanced' | 'quality', reverse?: boolean) {
  const eligible = inspectCandidates(scenario.task, scenario.candidates, scenario.plugins).filter((item) => item.eligible).map((item) => item.candidate);
  const routing = routingQuestion(scenario.task, eligible, approach, profile, reverse);
  // Synthetic answers exercise the wire alternatives and abstention without creating provider statistics.
  const choices = Object.values(routing.routes);
  if (!scenario.task.clear || !choices.length) return undefined;
  if (scenario.task.risk === 'elevated') return choices.findLast((route) => route.candidate === 'local-text') ?? choices[0];
  return choices.find((route) => route.candidate === 'long-context') ?? choices[0];
}

export function replayLab(scenarios = LAB_SCENARIOS) {
  return (['single', 'specialists', 'dynamic'] as const).flatMap((strategy) =>
    (['baseline', 'direct', 'hierarchical', 'shortlist'] as const).flatMap((approach) => scenarios.map((entry) => {
      const source = approach === 'baseline' ? 'baseline' : 'fixture';
      const proposal = fixtureRoute(entry, approach, 'balanced');
      const result = runLab(entry, { profile: 'balanced', strategy, approach, source, proposal });
      const reordered = fixtureRoute(entry, approach, 'balanced', true);
      return { id: entry.id, set: entry.set, strategy, approach, outcome: result.outcome, expected: entry.expected, ...result.metrics,
        orderChanged: JSON.stringify(proposal) !== JSON.stringify(reordered), requestBytes: new TextEncoder().encode(JSON.stringify(result.routing.questions)).length };
    })),
  );
}
