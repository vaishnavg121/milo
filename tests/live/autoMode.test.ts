// Opt-in LIVE Auto Mode runs (MILO_LIVE_AUTO=1): the real Codex and Claude Code CLIs on their own main
// sign-ins, and real Jev decisions when MILO_JEV_DATA names a Milo data folder with a saved key. That key is
// used where it is, decrypted only inside JevService, and never copied, printed or changed; the folder's
// database is only read. Each case is a throwaway project in the temp folder. USES PLAN USAGE.
//   MILO_LIVE_AUTO_CASES=tool,web   choose cases (default: all, one after another)
//   MILO_LIVE_AUTO_OPENCODE=1       OpenCode's free models may do steps too
//   MILO_LIVE_AUTO_SHARE=1          free services that may learn from the project may work in it too
//   MILO_LIVE_AUTO_HOURS=8          how long a run may wait for a plan limit to reset
//   MILO_LIVE_AUTO_MINUTES=60       end the run after this time, finished or not
//   MILO_LIVE_AUTO_BUDGET=15        percent of a week's plan the run may use, per service
//   MILO_LIVE_CODEX_ACCOUNT=<home>  use only this added Codex account: its folder, .../codex-accounts/account-xxxxxxxx,
//                                   is used where it is and never copied, read or removed here
//   MILO_LIVE_AUTO_DRY=1            only say whether that account is signed in, sandboxed and what is left; no turn
// Results: evidence/local/auto/<case>/ (ignored by Git).
import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { CliRuntimeService } from '../../src/main/cliRuntimeService';
import { ApprovalMcpServer } from '../../src/main/approvalMcp';
import { ConversationProjects } from '../../src/main/conversationProjects';
import { ExecutionLeases } from '../../src/main/executionLeases';
import { JevService } from '../../src/main/jevService';
import { autoAgents, AutoOpenCode } from '../../src/main/autoOpenCode';
import { AutoService } from '../../src/main/autoService';
import { SkillService } from '../../src/main/skillService';
import { lookOutside } from '../support/lookOutside';

// This file runs under node --test. Its programs must not inherit that: their own "node --test" would skip every test and look as if it passed.
delete process.env.NODE_TEST_CONTEXT;
const live = process.env.MILO_LIVE_AUTO === '1';
const hours = Number(process.env.MILO_LIVE_AUTO_HOURS || 8);
const minutes = Number(process.env.MILO_LIVE_AUTO_MINUTES || 0);
const node = (cwd: string, ...args: string[]) => execFileSync(process.execPath, args, { cwd, encoding: 'utf8', timeout: 60_000 }).trim();
/** Folders that a sandboxed test made can stay closed to this user. */
const readable = (f: string) => {
  try {
    if (statSync(f).isDirectory()) readdirSync(f);
    return true;
  } catch {
    console.log(`Not copied, no access: ${path.basename(f)}`);
    return false;
  }
};
const files = (dir: string, under = ''): string[] =>
  readdirSync(path.join(dir, under)).filter((n) => !/^(node_modules|\.git)$/.test(n) && readable(path.join(dir, under, n))).flatMap((n) => {
    const f = path.join(under, n);
    return statSync(path.join(dir, f)).isDirectory() ? files(dir, f) : [f];
  });

type Case = { statement: string; installs?: boolean; /** Discuss first: what the user answers, one after another, before they ask for the plan. */ answers?: string[]; /** Free models only. */ free?: boolean; /** Skills from the real sites, found and checked as in a Quick project. False: none at all. */ skills?: boolean; feedback?: string; before?: (dir: string) => void; accept?: (dir: string) => void };
/** `accept` is the harness's own check: no agent has seen it. */
const SEMESTER = 'I am a college student. I want one beautiful web page that runs my semester: my week, my deadlines, my grades and a focus timer.';
const SEMESTER_DETAILS = `It is for me and my friends, engineering students with five or six courses. It opens by double-clicking index.html, no server, and it remembers everything.
The first thing I want to see is today: which class is now and next, what is due soon, and one button to start focusing.
The week is a real timetable with coloured blocks per course that I can add, move and edit. Deadlines have a course, a type, a date and how much they count. Grades: I enter marks per course and see what I need in the final to reach the grade I want. The focus timer is tied to a course and shows how much I studied this week.
The look: warm and confident, like a well-designed print magazine, not like a dashboard template. Big type, lots of character, light by default and a dark version that is just as good. No purple gradients. It must also be great on my phone. Fill it with a believable example semester that I can clear.`;
const CASES: Record<string, Case> = {
  semester: { statement: SEMESTER, answers: [SEMESTER_DETAILS] },
  'semester-free': { statement: SEMESTER, answers: [SEMESTER_DETAILS], free: true },
  /** Small, and with parts that do not depend on each other: model scores, agents at once and joining their work. */
  'tools-free': {
    free: true,
    statement: 'Build three small helpers in plain Node.js without packages, each in its own file, exported by its name, with its own tests for "node --test". split.js exports splitBill(totalCents, people): an array of whole cents that adds up exactly, larger shares first. slug.js exports slug(text): lower case, words joined with "-", no other signs, accents removed. duration.js exports duration(seconds): "1h 2m 3s", without parts that are zero, and "0s" for 0. Then index.html, which opens by double-clicking and has a small form for each of the three.',
    accept: (dir) => {
      const run = (code: string) => JSON.parse(node(dir, '-e', `console.log(JSON.stringify(${code}))`));
      assert.deepEqual(run("require('./split.js').splitBill(10000, 3)"), [3334, 3333, 3333]);
      assert.equal(run("require('./slug.js').slug('  Crème Brûlée & Tea! ')"), 'creme-brulee-tea');
      assert.deepEqual(run("[0, 59, 3600, 3723].map(require('./duration.js').duration)"), ['0s', '59s', '1h', '1h 2m 3s']);
    },
  },
  tool: {
    statement: 'Build a command line tool "split.js" in plain Node.js, without packages. "node split.js 100 4" prints how much each of 4 people pays, with 2 decimals. The amounts must add up to the bill exactly to the cent, so "node split.js 100 3" prints 33.34, 33.33 and 33.33, one per line. Wrong input prints a short message to stderr and exits with code 1.',
    feedback: 'Please add an optional --tip 10 that adds a tip in percent before splitting.',
    accept: (dir) => {
      assert.deepEqual(node(dir, 'split.js', '100', '3').split(/\r?\n/), ['33.34', '33.33', '33.33']);
      assert.throws(() => node(dir, 'split.js', 'abc', '3'));
      assert.throws(() => node(dir, 'split.js', '10', '0'));
      assert.deepEqual(node(dir, 'split.js', '100', '2', '--tip', '10').split(/\r?\n/), ['55.00', '55.00']);
    },
  },
  web: {
    statement: 'Make a small kanban board as a web page I can open by double-clicking index.html, no build and no server. Columns To do, Doing, Done. Add, edit, delete and move cards, also with the keyboard. Everything is still there after a reload. It should look clean and modern.',
    accept: (dir) => {
      const html = readFileSync(path.join(dir, 'index.html'), 'utf8');
      assert.ok(!/type="module"[^>]*src=/.test(html), 'modules do not load from file://');
      assert.match(files(dir).map((f) => (/\.(js|html)$/.test(f) ? readFileSync(path.join(dir, f), 'utf8') : '')).join('\n'), /localStorage/);
    },
  },
  vague: { statement: 'i want something to track my college assignments and warn me before deadlines, keep it simple' },
  bug: {
    statement: 'The tests in this project fail. Find out why and fix the program, not the tests. Also add support for parentheses to the calculator, with tests.',
    before: (dir) => {
      writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'calc', version: '1.0.0', scripts: { test: 'node --test' } }, null, 2));
      writeFileSync(path.join(dir, 'calc.js'), "// Evaluates + - * / with the usual precedence.\nfunction evaluate(text) {\n  const tokens = text.match(/\\d+|[-+*/]/g);\n  let result = Number(tokens[0]);\n  for (let i = 1; i < tokens.length; i += 2) {\n    const n = Number(tokens[i + 1]);\n    if (tokens[i] === '+') result += n;\n    if (tokens[i] === '-') result -= n;\n    if (tokens[i] === '*') result *= n;\n    if (tokens[i] === '/') result /= n;\n  }\n  return result;\n}\nmodule.exports = { evaluate };\n");
      writeFileSync(path.join(dir, 'calc.test.js'), "const { test } = require('node:test');\nconst assert = require('node:assert');\nconst { evaluate } = require('./calc.js');\ntest('precedence', () => assert.equal(evaluate('2+3*4'), 14));\ntest('decimals', () => assert.equal(evaluate('1.5+1'), 2.5));\ntest('left to right', () => assert.equal(evaluate('10-4-3'), 3));\n");
    },
    accept: (dir) => {
      const run = (e: string) => Number(node(dir, '-e', `console.log(require('./calc.js').evaluate(${JSON.stringify(e)}))`));
      assert.deepEqual(['2+3*4', '1.5+1', '10-4-3', '(2+3)*4', '2*(3-(1+1))'].map(run), [14, 2.5, 3, 20, 2]);
      assert.match(readFileSync(path.join(dir, 'calc.test.js'), 'utf8'), /evaluate\('10-4-3'\), 3/);
    },
  },
  python: { statement: 'Python 3 standard library only: a module inventory.py with a class Inventory that saves items (name, quantity, price) in a SQLite file, and a command line "python cli.py add|remove|list|total". Include unit tests with unittest.' },
  packages: {
    installs: true,
    statement: 'A small React and TypeScript app with Vite: a unit converter for length, weight and temperature, with tests for the conversion functions. "npm run build" must work.',
    accept: (dir) => {
      const build = files(dir).find((f) => /(^|[\\/])dist[\\/]index\.html$/.test(f));
      assert.ok(build, 'a production build exists');
    },
  },
};

/** One page, built by free models with and without skills, to see whether they help. */
const PAGE: Case = {
  free: true,
  skills: false,
  statement: 'One web page for me: I write down how many glasses of water I drank and how long I slept each day, and it shows the last 30 days as charts with my average and my best streak. Plain HTML, CSS and JavaScript without packages; it opens by double-clicking index.html, remembers everything, and shows example data the first time. It must look great on a phone and on a big screen, light and dark.',
  accept: (dir) => {
    const text = files(dir).filter((f) => /\.(js|html)$/.test(f)).map((f) => readFileSync(path.join(dir, f), 'utf8')).join('\n');
    assert.ok(existsSync(path.join(dir, 'index.html')));
    assert.match(text, /localStorage/);
    assert.ok(!/<script[^>]+src=["']https?:/.test(text), 'nothing is loaded from elsewhere');
  },
};
CASES['page-free'] = PAGE;
CASES['page-free-skills'] = { ...PAGE, skills: true };
/** The same project with the plans allowed, to compare what it uses. */
CASES['tools-plans'] = { ...CASES['tools-free'], free: false };

/** The provider and model the owner chose, read without changing that database. */
function jevChoice(data: string) {
  const db = new DatabaseSync(path.join(data, 'milo.sqlite3'), { readOnly: true });
  try {
    return db.prepare("SELECT key,value FROM settings WHERE key IN ('jev.provider','jev.model')").all() as { key: string; value: string }[];
  } finally {
    db.close();
  }
}

for (const name of (process.env.MILO_LIVE_AUTO_CASES || Object.keys(CASES).join(',')).split(',')) {
  test(`LIVE Auto Mode: ${name}`, { skip: !live, timeout: (hours + 3) * 3600_000 }, async () => {
    const c = CASES[name];
    assert.ok(c, `unknown case ${name}`);
    const evidence = path.resolve('evidence/local/auto', name);
    mkdirSync(evidence, { recursive: true });
    const root = await mkdtemp(path.join(os.tmpdir(), `milo-auto-live-${name}-`));
    const project = path.join(root, `${name} project`);
    mkdirSync(project);
    c.before?.(project);
    const repo = new Repository(path.join(root, 'milo.sqlite3'));
    const data = process.env.MILO_JEV_DATA;
    let jev: JevService | null = null;
    if (data) {
      for (const { key, value } of jevChoice(data)) repo.saveSetting(key, JSON.parse(value));
      jev = new JevService(repo, path.join(data, 'credentials'));
      await jev.load();
      assert.ok(jev.status().keyPresent, 'No Jev key is saved in that Milo folder.');
    }
    const leases = new ExecutionLeases(repo);
    let projects: ConversationProjects;
    let auto: AutoService;
    const approvals = new ApprovalMcpServer();
    const cli = new CliRuntimeService(
      repo,
      { root: () => project, snapshot: () => ({ recent: [], activeId: null }) } as never,
      { has: () => false, get: async () => null, set: async () => {}, remove: async () => {} },
      { approvals, dataRoot: path.join(root, 'cli'), openUrl: async () => {}, leases, projects: () => projects, unattended: (id) => auto.unattended(id) },
    );
    const home = process.env.MILO_LIVE_CODEX_ACCOUNT;
    const route = home ? (path.basename(home) as `account-${string}`) : null;
    if (home && route) {
      assert.ok(/^account-[0-9a-f]{8}$/.test(route) && existsSync(home), 'MILO_LIVE_CODEX_ACCOUNT is not the folder of an added account.');
      repo.saveSetting('cliRuntime.accounts/codex', [{ route, name: 'Second account' }]);
      const own = cli as unknown as { accountHome: (runtime: string, r: string) => string };
      const usual = own.accountHome.bind(cli);
      own.accountHome = (runtime, r) => (runtime === 'codex' && r === route ? home : usual(runtime, r));
      const s = await cli.status('codex', true, route);
      console.log(`[${name}] second Codex account: signed in ${s.account.signedIn}, may work ${s.gate.workEnabled} ${s.gate.workReason}, limits ${JSON.stringify(s.rateLimits)}`);
      assert.ok(s.account.signedIn, 'The second Codex account is not signed in.');
    }
    if (process.env.MILO_LIVE_AUTO_DRY === '1') {
      const c = await cli.status('claude-code', true, 'subscription');
      console.log(`[${name}] Claude: signed in ${c.account.signedIn}, limits ${JSON.stringify(c.rateLimits)}`);
      cli.close();
      approvals.close();
      return repo.close();
    }
    projects = new ConversationProjects(repo, { dataRoot: path.join(root, 'cli'), recent: () => [], toolsPath: () => null, busy: (id) => cli.busy(id), detach: (id) => repo.forgetRuntimeSessions(id) });
    const openCode = new AutoOpenCode(repo, { projects, leases, unattended: (id) => auto.unattended(id) });
    auto = new AutoService(repo, { cli: autoAgents(cli, openCode), projects, jev: () => (jev ? (input) => jev!.evaluate(input) : null), ...(c.skills ? { skills: new SkillService(repo, { root: path.join(root, 'skills'), home: null, fetch: (url, init) => fetch(url, { ...init, redirect: 'manual' }) }), reads: path.join(root, 'reads') } : {}), look: lookOutside(), places: path.join(root, 'places'), tryouts: path.join(root, 'model-tests') });
    const chatId = repo.createChat(name).id;
    projects.set(chatId, { kind: 'path', path: project });
    const started = Date.now();
    let shown = 0;
    let together = 0;
    const save = () => {
      const run = auto.view(chatId).run!;
      together = Math.max(together, run.steps.filter((s) => s.phase && s.status !== 'done').length);
      const all = [...run.log];
      for (const l of all.slice(shown)) console.log(`[${name}] ${l.at.slice(11, 19)} ${l.text}`);
      shown = all.length;
      const talks = repo.setting<string[]>(`auto.children/${chatId}`, []).map((id) => ({ title: repo.chat(id).chat.title, messages: repo.chat(id).messages.map((m) => ({ role: m.role, by: m.agentId, model: m.modelId, state: m.state, content: m.content })) }));
      const text = JSON.stringify({ case: name, minutes: Math.round((Date.now() - started) / 6000) / 10, jev: jev?.status().usage || null, stepsAtOnce: together, scores: repo.setting('auto.scores', null), run, said: repo.chat(chatId).messages.map((m) => ({ role: m.role, content: m.content })), talks }, null, 2);
      // Shared evidence never carries this computer's user folder.
      writeFileSync(path.join(evidence, 'run.json'), [JSON.stringify(os.homedir()).slice(1, -1), os.homedir(), os.homedir().replaceAll('\\', '/')].reduce((t, home) => t.split(home).join('~'), text));
      return run;
    };
    const settle = async () => {
      for (;;) {
        const run = save();
        if (!['working', 'waiting'].includes(run.status)) return run;
        assert.ok(Date.now() - started < (hours + 2) * 3600_000, `still ${run.status} after ${hours + 2} hours`);
        if (minutes && Date.now() - started > minutes * 60_000) assert.fail(`The time for this run is over (${minutes} minutes); it was ${run.status}.`);
        await new Promise((r) => setTimeout(r, 3000));
      }
    };
    try {
      auto.start(chatId, c.statement, { installs: Boolean(c.installs), openCode: process.env.MILO_LIVE_AUTO_OPENCODE === '1' || Boolean(c.free), free: Boolean(c.free), share: process.env.MILO_LIVE_AUTO_SHARE === '1', discuss: Boolean(c.answers), git: true, budget: Number(process.env.MILO_LIVE_AUTO_BUDGET || 15) });
      if (route) auto.account(chatId, 'codex', route);
      let run = await settle();
      const answers = [...(c.answers || [])];
      while (run.awaiting) {
        console.log(`[${name}] the user's turn: ${run.awaiting}`);
        assert.notEqual(run.awaiting, 'budget', 'It reached its budget; nobody allows more here.');
        const answer = run.awaiting === 'reply' ? answers.shift() : undefined;
        if (answer) auto.say(chatId, answer);
        else auto.next(chatId);
        run = await settle();
      }
      assert.equal(run.status, 'finished', run.note);
      if (c.feedback) {
        auto.say(chatId, c.feedback);
        run = await settle();
        assert.equal(run.status, 'finished', run.note);
      }
      c.accept?.(project);
      assert.ok(files(project).length, 'something was built');
    } finally {
      save();
      if (existsSync(project)) cpSync(project, path.join(evidence, 'project'), { recursive: true, filter: (f) => !/node_modules|\.git([\\/]|$)/.test(f) && readable(f) });
      try {
        writeFileSync(path.join(evidence, 'git.txt'), execFileSync('git', ['log', '--stat', '--format=%h %s'], { cwd: project, encoding: 'utf8' }));
      } catch {}
      auto.close();
      await openCode.close();
      cli.close();
      approvals.close();
      await new Promise((r) => setTimeout(r, 500));
      repo.close();
    }
  });
}
