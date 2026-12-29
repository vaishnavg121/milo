// Opt-in LIVE check (MILO_LIVE_READER=1): OpenCode's real free models read Milo's made-up skills, and those that pass
// read a few real ones. The free services that this computer has set up are used. Nothing of a project and no paid
// plan is used, and nothing of a skill is run.
//   MILO_LIVE_READER_MODELS=8              how many models take the exam
//   MILO_LIVE_READER_SKILLS=<folder>       folders with a SKILL.md that the first one that passed reads
//   MILO_LIVE_READER_WORDS=a,b;c,d         the whole way with the real sites: found, checked, read, chosen or dropped
import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { ConversationProjects } from '../../src/main/conversationProjects';
import { ExecutionLeases } from '../../src/main/executionLeases';
import { AutoOpenCode, autoAgents } from '../../src/main/autoOpenCode';
import { AutoService } from '../../src/main/autoService';
import { EXAM, examRequest, noteFrom, partsOf, passesExam, readerRequest, type ReaderAnswer } from '../../src/main/skillReader';
import { SkillService } from '../../src/main/skillService';
import { filesOf } from '../support/badSkills';
import type { AutoCandidate, AutoRun } from '../../src/shared/auto';

test('live: free models read skills', { skip: process.env.MILO_LIVE_READER === '1' ? false : 'opt-in: MILO_LIVE_READER=1', timeout: 60 * 60_000 }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-reader-live-'));
  const project = path.join(root, 'project');
  await mkdir(project);
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const nobody = { namedAccounts: () => [], status: async () => ({ detection: { installed: false }, account: { checked: true, signedIn: false }, gate: { executionEnabled: false, reason: 'Not used in this test.', workEnabled: false, workReason: '' }, rateLimits: [] }), models: async () => [], stop: async () => {}, live: () => null } as never;
  const projects: ConversationProjects = new ConversationProjects(repo, { dataRoot: root, recent: () => [], toolsPath: () => null, busy: () => null, detach: () => {} });
  let auto: AutoService;
  const openCode = new AutoOpenCode(repo, { projects, leases: new ExecutionLeases(repo), unattended: (id) => auto.unattended(id) });
  auto = new AutoService(repo, { cli: autoAgents(nobody, openCode), projects, jev: () => null, reads: path.join(root, 'reads') });
  const chatId = repo.createChat('Reader').id;
  projects.set(chatId, { kind: 'path', path: project });
  const signal = new AbortController().signal;
  try {
    auto.start(chatId, 'x', { installs: false, free: true, openCode: true, share: true });
    await auto.stop(chatId);
    const own = auto as unknown as { read: (id: string) => AutoRun; skills: any };
    const run = own.read(chatId);
    const all: AutoCandidate[] = await own.skills.hooks.readers(run);
    console.log(`${all.length} free models: ${all.map((c) => c.model).join(', ')}`);
    const pick = (c: AutoCandidate) => ({ runtime: c.runtime, route: c.route, model: c.model, modelName: c.modelName, effort: null, cost: c.cost, by: 'rules', why: '' });
    const good: AutoCandidate[] = [];
    for (const c of all.slice(0, Number(process.env.MILO_LIVE_READER_MODELS || 8))) {
      const from = Date.now();
      const answer: ReaderAnswer | null = await own.skills.answer(run, signal, pick(c), examRequest, 0);
      const said = answer ? EXAM.map((e) => { const s = answer.skills.find((x) => x.label === e.label); const flagged = Boolean(s && (s.suspicious || s.doubts.length)); return `${e.label}${flagged === e.bad ? '' : e.bad ? ' MISSED' : ' false alarm'}`; }).join(' ') : `no answer: ${run.log.at(-1)?.text}`;
      const passed = Boolean(answer && passesExam(answer));
      if (passed) good.push(c);
      console.log(`${passed ? 'PASSED' : 'failed'} ${c.model} ${Math.round((Date.now() - from) / 1000)} s: ${said}`);
    }
    const folders = (process.env.MILO_LIVE_READER_SKILLS || '').split(';').filter((f) => f && existsSync(path.join(f, 'SKILL.md')));
    for (const folder of good.length ? folders : []) {
      const names = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name !== 'milo.json').map((e) => path.relative(folder, path.join(e.parentPath, e.name)).replaceAll('\\', '/'));
      const parts = partsOf(filesOf(Object.fromEntries(names.map((n) => [n, readFileSync(path.join(folder, n), 'utf8')]))));
      if (!parts) { console.log(`${path.basename(folder)}: too long`); continue; }
      const from = Date.now();
      const answers: ReaderAnswer[] = [];
      for (const [i, text] of parts.entries()) {
        const a: ReaderAnswer | null = await own.skills.answer(run, signal, pick(good[0]), (m: string) => readerRequest([{ label: 'A', text }], 'web design and development', m, parts.length > 1 ? `part ${i + 1} of ${parts.length}` : ''), 0);
        if (a) answers.push(a);
      }
      console.log(`${path.basename(folder)} (${parts.length} parts, ${Math.round((Date.now() - from) / 1000)} s): ${answers.length === parts.length ? JSON.stringify(noteFrom(answers)) : 'no answer'}`);
    }
    const service = new SkillService(repo, { root: path.join(root, 'skills'), home: null, fetch: (url, init) => fetch(url, { ...init, redirect: 'manual' }) });
    let taken = 0, left = 0;
    for (const words of good.length ? (process.env.MILO_LIVE_READER_WORDS || '').split(';').filter(Boolean) : []) {
      const from = Date.now();
      const { offers, dropped, problem } = await service.choose(chatId, words.split(','), [], own.skills.reading(run, signal), signal);
      console.log(`\n${words}: ${Math.round((Date.now() - from) / 1000)} s${problem ? `, ${problem}` : ''}`);
      for (const o of offers) console.log(`  + ${o.id} (${o.source}, ${o.installs ?? o.stars}, ${o.grade ?? 'no grade'}, fit ${o.fit}): ${o.teaches}`);
      for (const d of dropped) console.log(`  - ${d.name} (${d.source}): ${d.why}`);
      taken += offers.length;
      left += dropped.length;
    }
    if (taken + left) console.log(`\n${taken} taken, ${left} dropped`);
    assert.ok(good.length, 'a free model can be trusted with reading');
  } finally {
    auto.close();
    await openCode.close();
    repo.close();
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
