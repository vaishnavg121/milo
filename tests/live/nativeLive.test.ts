// Opt-in LIVE native-experience checks (MILO_LIVE_NATIVE=1): real Codex and Cursor, Milo's real
// service, a disposable folder. About 4 short prompts. Records what each runtime actually emits:
// Codex requestUserInput questions and plan updates; Markdown structure in Codex and Cursor replies.
// Claude Code is not used here (this test may run inside a Claude Code session).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { CliRuntimeService } from '../../src/main/cliRuntimeService';

const live = process.env.MILO_LIVE_NATIVE === '1';
const evidence = path.resolve('artifacts/native-agent-experience/live');
const scrub = (s: string) => s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/g, '<email>');

test('LIVE native experience: Codex questions and plans, Markdown from Codex and Cursor', { skip: !live, timeout: 1_800_000 }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-native-live-'));
  const project = path.join(root, 'demo');
  mkdirSync(project);
  writeFileSync(path.join(project, 'README.md'), '# Demo\n');
  mkdirSync(evidence, { recursive: true });
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const service = new CliRuntimeService(
    repo,
    { root: () => project } as never,
    { has: () => false, get: async () => null, set: async () => {}, remove: async () => {} },
    { approvals: {} as never, dataRoot: path.join(root, 'cli'), openUrl: async () => {} },
  );
  const out: Record<string, any> = {};
  const chat = () => {
    const id = randomUUID();
    const at = new Date().toISOString();
    repo.db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run(id, 'native live', null, 0, at, at);
    return id;
  };
  const turn = async (runtime: 'codex' | 'cursor', id: string, text: string, onQuestion?: (q: any) => Record<string, string[]> | null) => {
    await service.send(runtime, id, 'ws', text);
    const seen: any[] = [];
    for (let i = 0; i < 2400; i++) {
      const s = await service.state(runtime, id);
      for (const q of s.questions) {
        if (seen.some((x) => x.id === q.id)) continue;
        seen.push(q);
        service.answer(runtime, id, q.id, onQuestion ? onQuestion(q) : null);
      }
      for (const a of s.approvals) await service.approve(runtime, id, a.id, 'decline');
      if (s.turn !== 'running' && s.turn !== 'stopping') return { state: s, questions: seen };
      await new Promise((r) => setTimeout(r, 500));
    }
    throw Error('turn did not finish');
  };
  try {
    await service.status('codex', true);
    await service.status('cursor', true);
    const models = await service.models('codex', 'subscription');
    const m = models.find((x) => x.isDefault) || models[0];

    const only = process.env.MILO_LIVE_NATIVE_ONLY;
    if (only !== 'cursor') {
    // 1. Codex: a structured question through its documented tool.
    const c1 = chat();
    await service.configure('codex', c1, { model: m.id, ...(m.efforts.includes('low') ? { effort: 'low' } : {}) });
    const q = await turn('codex', c1, 'Use your request_user_input tool (not plain text) to ask me exactly one question: which colour the app should use, with the options Red and Blue. After I answer, reply with only the colour I chose.', (question) => {
      const item = question.items[0];
      const blue = item.options.find((o: any) => /blue/i.test(o.label));
      return { [item.id]: [blue ? blue.label : 'Blue'] };
    });
    out.codexQuestion = {
      asked: q.questions.length,
      items: q.questions.map((x: any) => x.items),
      reply: scrub(q.state.text).slice(0, 300),
      turn: q.state.turn,
      issue: q.state.issue?.message || null,
    };

    // 2. Codex: a plan through its documented plan updates, and Markdown structure.
    const c2 = chat();
    await service.configure('codex', c2, { model: m.id, ...(m.efforts.includes('low') ? { effort: 'low' } : {}) });
    const p = await turn('codex', c2, 'Do not run any commands or change files. First update your plan with three short steps for writing a hello-world CLI, then answer with: a markdown table with two rows (step, purpose), and a ```mermaid flowchart with three nodes.');
    out.codexPlan = { steps: p.state.activity.find((a) => a.kind === 'plan')?.steps || null, hasTable: /\|.*\|\n\|\s*-/.test(p.state.text), hasMermaid: /```mermaid/.test(p.state.text), turn: p.state.turn };

    }
    // 3. Cursor (Ask mode): Markdown structure.
    const c3 = chat();
    await service.configure('cursor', c3, { model: 'default[]' });
    const r = await turn('cursor', c3, 'Answer only with: a markdown table with two rows comparing SQLite and PostgreSQL, then a ```mermaid pie chart with two slices. Do not read or change files.');
    out.cursor = { hasTable: /\|.*\|\n\|\s*:?-/.test(r.state.text), hasMermaid: /```mermaid/.test(r.state.text), plan: r.state.activity.find((a) => a.kind === 'plan')?.steps || null, turn: r.state.turn, issue: r.state.issue?.message || null, sample: scrub(r.state.text).slice(0, 400) };
    assert.equal(r.state.turn, 'complete');
  } finally {
    writeFileSync(path.join(evidence, 'native-live.json'), scrub(JSON.stringify(out, null, 2)));
    service.close();
    repo.close();
    await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }).catch(() => {});
  }
});
