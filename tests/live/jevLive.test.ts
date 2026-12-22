// Opt-in LIVE Jev verification (MILO_LIVE_JEV=1, MILO_JEV_DATA=<Milo data folder>). Uses the key the
// owner saved in Settings → AI & Agents → Jev of that data folder, through Milo's own JevService: the
// key is decrypted only inside the service (DPAPI, this Windows user) and sent only to the provider the
// owner selected. Never printed or written. About 16 small evaluations (input-priced at $0.042 / Mtok).
// Sanitized example states only. Nothing here starts an agent or acts on an answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { JevService } from '../../src/main/jevService';
import { JEV_TEMPLATES, type JevAnswer, type JevQuestions, type JevResult } from '../../src/shared/jev';

const live = process.env.MILO_LIVE_JEV === '1' && Boolean(process.env.MILO_JEV_DATA);
const evidence = path.resolve('evidence/local/0100/jev-live');
const brief = (a: JevAnswer) =>
  a.type === 'noul' ? { yes: +a.probabilityYes.toFixed(3) } : a.type === 'choice' ? { choice: a.choice, confidence: a.confidence, probabilities: a.probabilities } : { score: +a.score.toFixed(3), confidence: a.confidence, probabilities: a.probabilities };
const row = (label: string, r: JevResult) => ({
  label,
  model: r.model,
  latencyMs: r.latencyMs,
  usage: r.usage,
  cost: r.costUsd,
  valid: r.validation.ok,
  errors: r.validation.errors,
  answers: Object.fromEntries(Object.entries(r.answers).map(([k, v]) => [k, brief(v)])),
});

test('LIVE Jev: connection, question types, templates, stability, restart', { skip: !live, timeout: 600_000 }, async () => {
  const data = process.env.MILO_JEV_DATA!;
  mkdirSync(evidence, { recursive: true });
  const out: Record<string, any> = { at: new Date().toISOString(), runs: [] as any[] };
  let repo = new Repository(path.join(data, 'milo.sqlite3'));
  let jev = new JevService(repo, path.join(data, 'credentials'));
  try {
    await jev.load();
    const before = jev.status();
    out.status = { provider: before.provider, model: before.model, keyPresent: before.keyPresent, verifiedAt: before.verifiedAt };
    assert.equal(before.keyPresent, true, 'Save your key in Settings → AI & Agents → Jev first');

    // 1. Authentication and the models the provider actually offers.
    const t = await jev.test();
    out.test = { models: t.models, result: t.result && row('test', t.result), verifiedModel: t.status.verifiedModel };
    assert.ok(t.result?.validation.ok, 'test evaluation validates');

    // 2. Each question type, then several questions over one shared state.
    const state = 'User objective: "Add CSV export to the reports page, with a test." Project: small Flask app. Agents connected: Codex (Chat and Work), Cursor (Chat only).';
    const single: [string, JevQuestions][] = [
      ['noul', { tested: { type: 'noul', instructions: 'The objective asks for a test.' } }],
      ['choice', { kind: { type: 'choice', instructions: 'What kind of work is this?', criteria: { feature: 'A new feature.', bugfix: 'Fixing a defect.', docs: 'Documentation.' } } }],
      ['score', { size: { type: 'score', instructions: 'How large is the change?', criteria: ['Tiny.', 'Small.', 'Medium.', 'Large.'] } }],
    ];
    for (const [label, questions] of single) out.runs.push(row(label, await jev.evaluate({ requestId: crypto.randomUUID(), state, questions, decisionType: `live-${label}` })));
    const multi = Object.assign({}, ...single.map(([, q]) => q)) as JevQuestions;
    out.runs.push(row('multi', await jev.evaluate({ requestId: crypto.randomUUID(), state, questions: multi, decisionType: 'live-multi' })));

    // 3. The nine experimental templates, with their sanitized example states.
    for (const tpl of JEV_TEMPLATES) {
      const exampleState = tpl.id === 'context-sufficiency'
        ? 'Handoff package to Claude Code. Objective: add CSV export with a test. Instructions: do not change the public API. Project: branch main, M reports.py, ?? test_export.py. Reported: "2 passed". Conversation: user asked for export; Codex added export_csv() and a test.'
        : tpl.exampleState;
      out.runs.push(row(`template:${tpl.id}`, await jev.evaluate({ requestId: crypto.randomUUID(), state: exampleState, questions: tpl.questions, decisionType: tpl.decisionType, templateId: tpl.id, templateVersion: tpl.version })));
    }

    // 4. Stability: the same evaluation three times.
    const complexity = JEV_TEMPLATES.find((x) => x.id === 'task-complexity')!;
    for (let i = 0; i < 2; i++)
      out.runs.push(row(`repeat:task-complexity#${i + 2}`, await jev.evaluate({ requestId: crypto.randomUUID(), state: complexity.exampleState, questions: complexity.questions, decisionType: 'live-repeat', templateId: complexity.id, templateVersion: complexity.version })));

    out.usage = jev.status().usage;
    assert.ok(out.runs.every((r: any) => r.valid), 'every live answer validates');
  } finally {
    repo.close();
  }
  // 5. Restart: a fresh service on the same folder still has the key and its verification.
  repo = new Repository(path.join(data, 'milo.sqlite3'));
  try {
    jev = new JevService(repo, path.join(data, 'credentials'));
    await jev.load();
    const after = jev.status();
    out.afterRestart = { keyPresent: after.keyPresent, verifiedAt: after.verifiedAt, verifiedModel: after.verifiedModel };
    assert.equal(after.keyPresent, true);
    assert.ok(after.verifiedAt);
  } finally {
    repo.close();
    writeFileSync(path.join(evidence, 'jev-live-results.json'), JSON.stringify(out, null, 2));
  }
});
