import { createHash } from 'node:crypto';
import type { Repository } from './database';
import { executionSummary, normalizeToolEvent, type SavedToolEvent } from '../shared/agentEvents';
import { checkText, type AutoRun } from '../shared/auto';
import { RECIPE_MOST, type Recipe, type RecipeChange, type RecipeReport } from '../shared/notebook';
import { words } from './memoryMatch';

type Row = Omit<Recipe, 'project'> & { project: string; chatId: string; edited: number };
const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
const cut = (s: string, most: number) => (s.length <= most ? s : `${s.slice(0, most - 1).replace(/\s+\S*$/, '')}…`);
const section = (title: string, lines: string[]) => (lines.length ? `${title}:\n${lines.map((l) => `- ${l}`).join('\n')}` : '');
/** Commands that say how something was made. Looking around in the folder does not. */
const MAKES = /\b(?:npm|pnpm|yarn|npx|node|python|pip|pytest|cargo|go|dotnet|gradle|mvn|make|docker|ffmpeg|git (?:init|commit)|build|test)\b/i;

export class Recipes {
  constructor(
    private repo: Repository,
    private deps: {
      clean: (s: string) => string;
      /** The project of a conversation: its id and its name. */
      project: (chatId: string) => { id: string; name: string } | null;
      /** A project that keeps to itself. */
      apart: (project: string) => boolean;
      run: (chatId: string) => AutoRun | null;
      record: (chatId: string) => { kind: string; text: string; state: string }[];
    },
  ) {
    repo.db.exec('CREATE TABLE IF NOT EXISTS recipes(id TEXT PRIMARY KEY, title TEXT NOT NULL, text TEXT NOT NULL, at TEXT NOT NULL, by TEXT NOT NULL, project TEXT NOT NULL, place TEXT NOT NULL, chatId TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, edited INTEGER NOT NULL DEFAULT 0)');
  }
  private all = <T>(sql: string, ...values: (string | number)[]) => this.repo.db.prepare(sql).all(...values) as T[];
  private run = (sql: string, ...values: (string | number)[]) => this.repo.db.prepare(sql).run(...values);
  private rows = () => this.all<Row & { place: string }>('SELECT * FROM recipes ORDER BY at DESC');

  list = (): Recipe[] => this.rows().map(({ id, title, text, at, by, project, used }) => ({ id, title, text, at, by, project, used }));
  change(c: RecipeChange) {
    if (c.action === 'remove') this.run('DELETE FROM recipes WHERE id=?', c.id);
    else this.run('UPDATE recipes SET title=?, text=?, edited=1 WHERE id=?', flat(c.title), c.text.trim(), c.id);
    return this.list();
  }

  /** One recipe for each conversation. Made again, it is written anew, unless the user changed it. */
  make(chatId: string): Recipe {
    const run = this.deps.run(chatId);
    const { chat } = this.repo.chat(chatId);
    const text = cut(this.deps.clean(run ? this.fromRun(run) : this.fromChat(chatId)), RECIPE_MOST);
    if (!text) throw Error('There is nothing to keep here yet.');
    const at = new Date().toISOString();
    const id = createHash('sha256').update(chatId).digest('hex').slice(0, 16);
    const project = this.deps.project(chatId);
    this.run(
      `INSERT INTO recipes(id,title,text,at,by,project,place,chatId) VALUES(?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET text=CASE edited WHEN 1 THEN text ELSE excluded.text END, at=excluded.at, by=excluded.by`,
      id, cut(flat(chat.title), 80), text, at, run ? 'Milo mode' : 'Milo', project?.name || '', project?.id || '', chatId,
    );
    // The agent that made it knows best which settings counted. It is asked with the next message, which is sent anyway.
    if (!run) this.repo.saveSetting(`recipe.ask/${chatId}`, id);
    return this.list().find((r) => r.id === id)!;
  }
  private fromChat(chatId: string) {
    const messages = this.repo.chat(chatId).messages;
    const users = messages.filter((m) => m.role === 'user');
    if (!users.length || !messages.some((m) => m.role === 'assistant')) return '';
    const events = messages.flatMap((m) => (Array.isArray(m.toolEvents) ? (m.toolEvents as SavedToolEvent[]) : []).filter(Boolean).map((t) => normalizeToolEvent(t, m.agentId)));
    const done = executionSummary(events);
    const good = [...new Set(done.commands.filter((c) => c.exitCode === 0 && MAKES.test(c.command)).map((c) => cut(flat(c.command), 120)))];
    const attached = [...new Set(users.flatMap((m) => (Array.isArray(m.contextRefs) ? m.contextRefs : []).map((r: any) => String(r?.name || '')).filter(Boolean)))];
    const holds = (kind: string) => this.deps.record(chatId).filter((p) => p.kind === kind && p.state === 'holds').map((p) => p.text).reverse();
    return [
      section('Goal', [cut(flat(users[0].content), 500)]),
      section('Made from', attached.slice(0, 8)),
      section('What the user asked for on the way', users.slice(1).map((m) => cut(flat(m.content), 200)).filter((t) => t.length > 12).slice(-10)),
      section('What the user corrected', holds('corrected').slice(-8)),
      section('Decided', holds('decided').slice(-8)),
      section('Turned down, or did not work', holds('rejected').slice(-8)),
      section('Files', done.filesChanged.slice(0, 15)),
      section('Commands that worked', good.slice(-8)),
    ].filter(Boolean).join('\n\n');
  }
  private fromRun(run: AutoRun) {
    const build = run.steps.filter((s) => s.kind === 'build' && s.status === 'done');
    if (!build.length) return '';
    return [
      section('Goal', [cut(flat(run.statement), 600)]),
      section('What the user asked for on the way', run.instructions.filter((i) => flat(i) !== flat(run.statement)).map((i) => cut(flat(i), 200)).slice(-8)),
      section('What came out', [...(run.recap?.done || run.features || []).slice(0, 10).map((f) => cut(flat(f), 140))]),
      section('Steps, in this order', build.map((s) => cut(`${flat(s.title)}: ${flat(s.goal)}`, 220)).slice(0, 14)),
      section('Good to know', (run.learned || []).slice(0, 8).map((l) => cut(flat(l), 200))),
      section('Checks', [...new Set(build.flatMap((s) => s.checks).filter((c) => c.type === 'command').map(checkText))].slice(0, 6)),
      section('How to run it', run.howToRun ? [cut(flat(run.howToRun), 240)] : []),
    ].filter(Boolean).join('\n\n');
  }

  /** One line for the agent that made it, with the next message of the user. */
  ask(chatId: string): { text: string; delivered: () => void } | null {
    const id = this.repo.setting<string | null>(`recipe.ask/${chatId}`, null);
    const recipe = id ? this.rows().find((r) => r.id === id) : null;
    if (!recipe || recipe.edited) return null;
    return {
      text: `[Milo: the user liked what you made here and keeps it as a recipe, “${recipe.title}”. With this answer, add to the milo-memory block: "recipe":{"goal":"","settings":["exact final values"],"steps":[],"style":[],"rejected":["what was turned down, and why"]}. Short lines, only what someone needs to make the same again.]`,
      delivered: () => this.repo.saveSetting(`recipe.ask/${chatId}`, null),
    };
  }
  /** The agent's own words come first; what Milo recorded stays below them. */
  learn(chatId: string, by: string, r: RecipeReport) {
    const row = this.rows().find((x) => x.chatId === chatId);
    if (!row || row.edited || row.by === by) return;
    const said = [section('Goal', r.goal ? [r.goal] : []), section('Settings', r.settings), section('Steps', r.steps), section('Style', r.style), section('Turned down', r.rejected)].filter(Boolean).join('\n\n');
    if (!said) return;
    const kept = row.text.split(/\n\n(?=[A-Z][^\n]*:\n)/).filter((p) => !(r.goal && p.startsWith('Goal:')));
    this.run('UPDATE recipes SET text=?, by=? WHERE id=?', cut(this.deps.clean([said, ...kept].join('\n\n')), RECIPE_MOST), by, row.id);
  }

  /** The recipe that fits what is asked, if one clearly does: most words of its title, or several of its goal. */
  fit(asked: string, project: string, known: string[]): { id: string; text: string } | null {
    const wanted = words(asked);
    if (!wanted.size) return null;
    const apart = project ? this.deps.apart(project) : false;
    let best: { row: Row; score: number } | null = null;
    for (const row of this.rows()) {
      if (known.includes(`r:${row.id}`) || (row.place !== project && (apart || (row.place && this.deps.apart(row.place))))) continue;
      const title = [...words(row.title)];
      const inTitle = title.filter((w) => wanted.has(w)).length / Math.max(1, title.length);
      const goal = [...words(row.text.split('\n\n')[0].replace(/^Goal:/, ''))];
      const inGoal = goal.filter((w) => wanted.has(w)).length;
      const score = (title.length > 1 && inTitle >= 0.6 ? inTitle : 0) + (inGoal >= 3 && inGoal / Math.min(goal.length, wanted.size) >= 0.3 ? inGoal / goal.length : 0);
      if (score > (best?.score || 0)) best = { row, score };
    }
    if (!best) return null;
    return { id: `r:${best.row.id}`, text: `[Milo recipe “${best.row.title}”: how something similar was made before, and the user liked it. Use what fits this task. What the user says now counts more.]\n${cut(best.row.text, 2800)}` };
  }
  used(id: string) {
    this.run('UPDATE recipes SET used=used+1 WHERE id=?', id.slice(2));
  }
}
