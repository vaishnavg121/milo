import path from 'node:path';
import type { Repository } from './database';
import { PROJECT_HOME, type ConversationProjects } from './conversationProjects';
import { nowDoing, type AutoAgents } from './autoOpenCode';
import type { TurnResult, Unattended } from './cliRuntimeService';
import type { AttachmentService } from './attachments';
import { HandoffService } from './handoffService';
import { costOf, newest, serviceUsage } from './autoRouter';
import { addCopy, changesIn, closeCopy, diffOf, openCopy, renewCopy } from './teamCopy';
import type { CliRoute } from '../shared/runtimes';
import { TEAM_MOST, TEAM_RUNTIMES, teamLabel, type TeamAgent, type TeamHelper, type TeamRuntime, type TeamTask, type TeamView } from '../shared/team';

type Stored = TeamHelper & { route: CliRoute; model: string; effort?: string | null; /** Its copy of the project. */ place: string | null; /** The main agent does not know its latest answer yet. */ untold: boolean };
type Working = { parent: string; doing: string; before: string[]; guide: string; stopped: boolean };
type Given = Awaited<ReturnType<AttachmentService['forAgent']>>;
type Remind = ReturnType<HandoffService['remind']>;

const KEPT = 20;
/** So much of an answer goes to the main agent; the whole of it stands in the conversation. */
const TOLD = 8000;
/** So much of an unfinished answer is shown while it is written. */
const SHOWN = 30_000;

/**
 * Several agents at once in one conversation. Each has a conversation of its own, linked to the main one and kept out
 * of the sidebar. In Work mode each has a copy of the project too, so nobody sees half-finished work of another one, and
 * nothing reaches the project before the user adds it. That is why no agent has to ask while it works: what would reach
 * outside of its copy is refused and reported.
 */
export class TeamService {
  private live = new Map<string, Working>();

  constructor(
    private repo: Repository,
    private deps: {
      agents: AutoAgents;
      projects: Pick<ConversationProjects, 'get' | 'set' | 'place'>;
      modeOf: (chatId: string) => 'chat' | 'work';
      /** What was said in the conversation so far, short. Null for a new one. */
      context: (chatId: string, helper: string, runtime: TeamRuntime, mode: 'chat' | 'work') => Promise<string | null>;
      /** Where the copies of projects live. */
      places: string;
      /** Files of the user's message, described for one agent. */
      attachments?: Pick<AttachmentService, 'forAgent' | 'sentWith'>;
      news?: (chatId: string, title: string, text: string) => void;
    },
  ) {
    // Milo was closed while they worked.
    for (const parent of this.parents())
      this.save(parent, this.read(parent).map((h) => (h.status === 'working' ? { ...h, status: 'stopped', endedAt: new Date().toISOString(), problem: 'Milo was closed while it worked. Tell it to go on.' } : h)));
  }

  private parents = () => this.repo.setting<string[]>('team.parents', []);
  private read = (parent: string) => this.repo.setting<Stored[]>(`team/${parent}`, []);
  private save(parent: string, all: Stored[]) {
    this.repo.saveSetting(`team/${parent}`, all);
    const known = this.parents();
    if (all.length !== 0 && !known.includes(parent)) this.repo.saveSetting('team.parents', [...known, parent]);
  }
  private change(parent: string, id: string, change: Partial<Stored>) {
    this.save(parent, this.read(parent).map((h) => (h.id === id ? { ...h, ...change } : h)));
  }
  private need(parent: string, id: string) {
    const found = this.read(parent).find((h) => h.id === id);
    if (!found) throw Error('This agent is not in the conversation any more.');
    return found;
  }

  /** Nobody is there to approve: Chat mode reads only, and Work mode writes only in the agent's own copy. */
  unattended(chatId: string): Unattended | null {
    const working = this.live.get(chatId);
    if (!working) return null;
    const helper = this.read(working.parent).find((h) => h.id === chatId);
    return {
      installs: false,
      plan: true,
      ...(helper?.mode === 'work' ? {} : { readOnly: true }),
      refused: (action, why) => {
        const now = this.read(working.parent).find((h) => h.id === chatId);
        if (now) this.change(working.parent, chatId, { refused: [...now.refused, `${action.slice(0, 300)} (${why})`].slice(-20) });
      },
    };
  }

  /** Helpers at work in all conversations. */
  atWork() {
    return [...new Set([...this.live.values()].map((w) => w.parent))].flatMap((chatId) => {
      const { helpers, live } = this.view(chatId);
      return live.flatMap((l) => {
        const h = helpers.find((x) => x.id === l.id);
        return h ? [{ chatId, key: h.id, runtime: h.runtime, who: h.who, doing: l.doing, asks: false }] : [];
      });
    });
  }

  view(chatId: string): TeamView {
    const helpers = this.read(chatId);
    return {
      helpers: helpers.map(({ route: _route, model: _model, effort: _effort, place: _place, untold: _untold, ...h }) => h),
      live: helpers.flatMap((h) => {
        const working = this.live.get(h.id);
        if (!working) return [];
        const at = this.deps.projects.get(h.id);
        const now = this.deps.agents.live(h.id);
        const doing = nowDoing(now?.doing, at.kind === 'folder' ? at.path : null);
        if (doing && doing !== working.doing) {
          if (working.doing) working.before = [working.doing, ...working.before].slice(0, 4);
          working.doing = doing;
        }
        return [{
          id: h.id,
          doing: working.doing,
          text: (now?.text || '').slice(-SHOWN),
          before: working.before,
          contextPercent: this.repo.setting<number | null>(`auto.context/${h.id}`, null),
          ...(now?.tasks?.length ? { tasks: now.tasks, taskSource: now.taskSource, taskStartedAt: now.taskStartedAt } : {}),
        }];
      }),
    };
  }

  async agents(chatId: string, runtimes: readonly TeamRuntime[] = TEAM_RUNTIMES): Promise<TeamAgent[]> {
    const { agents } = this.deps;
    const found = TEAM_RUNTIMES.filter((r) => runtimes.includes(r)).flatMap((runtime) => agents.namedAccounts(runtime).map((a) => ({ runtime, ...a })));
    return Promise.all(found.map(async ({ runtime, route, name }): Promise<TeamAgent> => {
      const out = { runtime, route, account: name, name: name && name !== teamLabel[runtime] && route !== 'subscription' ? `${teamLabel[runtime]} (${name})` : teamLabel[runtime], models: [], usual: '' };
      if (runtime === 'cursor' && this.deps.modeOf(chatId) === 'work') return { ...out, ready: false, reason: 'It only reads and answers, so it is there in Chat mode.' };
      try {
        const status = await agents.status(runtime, false, route);
        if (!status.account.signedIn || status.account.expired) return { ...out, ready: false, reason: 'Not signed in.' };
        if (!status.gate.executionEnabled) return { ...out, ready: false, reason: status.gate.reason };
        const list = await agents.models(runtime, route, chatId);
        const offered = runtime === 'codex' ? newest(list) : list;
        const models = offered.map((m) => ({ id: m.id, name: m.name, efforts: m.efforts, cost: runtime === 'cursor' ? null : costOf(runtime, m), ...(m.service ? { service: m.service } : {}) }));
        if (!models.length) return { ...out, ready: false, reason: 'It offers no models right now.' };
        // What the user works with here; otherwise a sensible one at a moderate price.
        const own = this.repo.setting<{ model?: string } | null>(`cliRuntime.choice/${chatId}/${runtime}`, null)?.model;
        const usual = models.find((m) => m.id === own) || models.find((m) => m.cost === 2) || (runtime === 'cursor' && models[0]) || [...models].sort((a, b) => (a.cost ?? 2) - (b.cost ?? 2))[0];
        return { ...out, ready: true, reason: '', full: serviceUsage(status.rateLimits).until, models, usual: usual.id };
      } catch (e) {
        return { ...out, ready: false, reason: (e as Error).message.split('\n')[0].slice(0, 200) };
      }
    }));
  }

  async start(chatId: string, tasks: TeamTask[], message = '', attachments: string[] = []): Promise<TeamView> {
    const parent = this.repo.chat(chatId).chat;
    if (this.repo.setting(`sidechat.parent/${chatId}`, null) || this.repo.setting(`auto.parent/${chatId}`, null)) throw Error('Only a main conversation can have several agents.');
    const busy = this.read(chatId).filter((h) => h.status === 'working').length;
    if (!tasks.length) throw Error('Give at least one agent a task.');
    if (busy + tasks.length > TEAM_MOST) throw Error(`At most ${TEAM_MOST} agents work at the same time in one conversation.`);
    const mode = this.deps.modeOf(chatId);
    const project = this.deps.projects.get(chatId);
    if (project.kind === 'folder' && !project.available) throw Error('The project folder is not available.');
    // Only those that get a task are asked: OpenCode's free models can take a minute to answer.
    const offered = await this.agents(chatId, tasks.map((t) => t.runtime));
    // Everything is checked before the first one starts.
    const chosen = tasks.map((t) => {
      const agent = offered.find((a) => a.runtime === t.runtime && (t.route ? a.route === t.route : a.ready)) || offered.find((a) => a.runtime === t.runtime);
      if (!agent?.ready) throw Error(`${teamLabel[t.runtime]} cannot start: ${agent?.reason || 'it is not set up.'}`);
      const model = agent.models.find((m) => m.id === (t.model || agent.usual));
      if (!model) throw Error(`${agent.name} does not offer this model right now.`);
      return { ...t, t, agent, model, effort: t.effort && model.efforts.includes(t.effort) ? t.effort : null };
    });
    // Whoever changes files needs a folder, and OpenCode never works without one: Milo makes one when none was chosen.
    if (project.kind !== 'folder' && (mode === 'work' || chosen.some((c) => c.runtime === 'opencode'))) this.deps.projects.place(chatId, mode, message.trim() || chosen[0].text);
    // Before anything is saved: a file that cannot be used stops the message, not half of the agents.
    const given = new Map<TeamRuntime, Given>();
    if (attachments.length && this.deps.attachments)
      for (const runtime of new Set(chosen.map((c) => c.runtime))) given.set(runtime, await this.deps.attachments.forAgent(chatId, attachments, { reads: runtime !== 'cursor', sees: runtime !== 'opencode' && runtime !== 'cursor' }));
    const said = message.trim() || chosen.map((c) => `**${c.agent.name}:** ${c.text}`).join('\n\n');
    const sent = this.repo.addRuntimeMessage(chatId, 'user', said, { runtime: 'milo:team' });
    const [any] = given.values();
    if (any) this.deps.attachments!.sentWith(chatId, sent.id, any.refs);
    const before = this.read(chatId);
    // "@Codex now also …": the one that is known here goes on, with everything it knows.
    const again: { h: Stored; text: string }[] = [];
    const fresh = chosen.filter((c) => {
      // Another account, model or thinking level than it had is somebody new.
      const same = (x: Stored) => (c.route || c.t.model || c.effort ? x.route === c.agent.route && x.model === c.model.id && (x.effort || null) === c.effort : c.model.id === c.agent.usual);
      const h = before.findLast((x) => x.runtime === c.runtime && x.mode === mode && same(x) && ['done', 'stopped'].includes(x.status) && !again.some((a) => a.h.id === x.id));
      if (h) again.push({ h, text: c.text });
      return !h;
    });
    const added = fresh.map((c): Stored => {
      const { id } = this.repo.createChat(`${c.agent.name} · ${c.text}`.slice(0, 120), parent.projectId);
      this.repo.db.prepare('DELETE FROM activity WHERE itemId=?').run(id);
      this.repo.saveSetting('sidechat.all', [...this.repo.setting<string[]>('sidechat.all', []), id]);
      this.repo.saveSetting(`team.parent/${id}`, chatId);
      this.repo.saveSetting(`chat.autoTitle/${id}`, false);
      this.repo.saveSetting(`chat.runtime/${id}`, c.runtime);
      this.repo.saveSetting(`chat.activeRuntime/${id}`, c.runtime);
      this.repo.saveSetting(`chat.mode/${id}`, mode);
      this.repo.saveSetting(`cliRuntime.choice/${id}/${c.runtime}`, { model: c.model.id, ...(c.effort ? { effort: c.effort } : {}), route: c.agent.route });
      return {
        id, runtime: c.runtime, route: c.agent.route, model: c.model.id, effort: c.effort, cost: c.model.cost,
        who: `${c.agent.name} ${c.model.name}${c.effort ? ` (${c.effort})` : ''}`, task: c.text, mode, round: sent.id, status: 'working', startedAt: new Date().toISOString(), endedAt: null,
        text: '', problem: '', refused: [], files: [], removed: [], addedAt: null, conflicts: [], untold: false,
        // OpenCode keeps one program per folder, so it never sits in the user's own.
        place: mode === 'work' || c.runtime === 'opencode' ? path.join(this.deps.places, id) : null,
      };
    });
    // The oldest ones make room, but never one whose changes the user has not decided on.
    const spare = before.filter((h) => h.status !== 'working' && (h.addedAt || !h.files.length) && !again.some((a) => a.h.id === h.id)).slice(0, Math.max(0, before.length + added.length - KEPT));
    this.save(chatId, [...before.filter((h) => !spare.includes(h)), ...added]);
    for (const h of spare) void this.clear(h).catch(() => {});
    for (const h of added) void this.first(chatId, h, added, given.get(h.runtime));
    for (const { h } of again) this.change(chatId, h.id, { round: sent.id });
    for (const { h, text } of again) await this.next(chatId, h, text, given.get(h.runtime));
    return this.view(chatId);
  }

  /** The files of the user's message: this agent may open Milo's copies of them. */
  private hand(id: string, given?: Given) {
    if (given) HandoffService.readable(this.repo, id, given.files);
    return given?.block || '';
  }

  private async first(parent: string, h: Stored, all: Stored[], given?: Given) {
    this.live.set(h.id, { parent, doing: 'Gets ready', before: [], guide: '', stopped: false });
    try {
      const project = this.deps.projects.get(parent);
      if (h.place && project.kind === 'folder') {
        await openCopy(project.path, h.place);
        this.deps.projects.set(h.id, { kind: 'path', path: h.place });
        this.repo.saveSetting(PROJECT_HOME(h.id), project.path);
      } else this.deps.projects.set(h.id, project.kind === 'folder' ? { kind: 'path', path: project.path } : { kind: 'none' });
      const context = await this.deps.context(parent, h.id, h.runtime, h.mode).catch(() => null);
      const others = all.filter((x) => x.id !== h.id);
      const rules = [
        `# Your task\n${h.task}`,
        '# How you work here',
        h.mode === 'work'
          ? '- You work in your own copy of the project. The user looks at your changes and adds them to the project, so do the task completely, without asking first.'
          : '- You read and answer, and change nothing.',
        others.length ? `- Others work at the same time and do not see your work, nor you theirs: ${others.map((o) => `${o.who} on “${o.task.replace(/\s+/g, ' ').slice(0, 300)}”`).join('; ')}. Keep to your own task. ${h.mode === 'work' ? 'Leave files that clearly belong to theirs alone, and change shared files as little as possible.' : 'Do not answer theirs.'}` : '',
        h.mode === 'work' && h.place ? '- Commands and file tools already start in your copy. Use short paths from there (index.html, src/app.js), never a full path: a mistyped one leads outside and is refused.' : '',
        '- Nobody can approve anything while you work. When something is refused, find another way or name it at the end.',
        h.mode === 'work' ? '- Check your work with the project’s own tests or by running it. End with a short report: what you changed, how you checked it, and what is left open.' : '- Give the answer itself, short and complete.',
      ];
      await this.turn(parent, h.id, [context, this.hand(h.id, given), rules.filter(Boolean).join('\n')].filter(Boolean).join('\n\n'));
    } catch (e) {
      this.live.delete(h.id);
      this.ended(parent, h.id, { status: 'failed', problem: (e as Error).message.split('\n')[0].slice(0, 400) });
    }
  }

  private async turn(parent: string, id: string, text: string) {
    const h = this.need(parent, id);
    const working: Working = this.live.get(id) || { parent, doing: '', before: [], guide: '', stopped: false };
    this.live.set(id, working);
    let result: TurnResult | null = null;
    let problem = '';
    let toldWhy = false;
    try {
      for (let message = text; ; ) {
        if (working.stopped) break;
        result = await this.deps.agents.sendAndWait(h.runtime, id, message);
        // Some programs only tell their agent that a step was refused, and it gives up. It hears why, once.
        const refused = this.read(parent).find((x) => x.id === id)?.refused || [];
        if (!working.guide && !working.stopped && !toldWhy && result.outcome === 'complete' && h.mode === 'work' && h.place && refused.length) {
          const { files, removed } = await changesIn(h.place);
          if (!files.length && !removed.length && !working.stopped) {
            toldWhy = true;
            message = `You changed nothing yet, and Milo refused:\n${refused.slice(-5).map((r) => `- ${r}`).join('\n')}\nNobody can allow it, and you do not need it: commands and file tools already start in your copy of the project, so use short paths from there and one simple command at a time. Now do your task that way. If it needs no change, or truly cannot be done, say so in one sentence.`;
            continue;
          }
        }
        if (!working.guide || working.stopped || result.outcome === 'error') break;
        message = `The user interrupts with this. It comes before what you were told so far:\n${working.guide}\n\nGo on with your task from where you are, following it.`;
        working.guide = '';
      }
    } catch (e) {
      problem = (e as Error).message.split('\n')[0].slice(0, 400);
    } finally {
      this.live.delete(id);
    }
    // Its conversation was deleted meanwhile.
    if (!this.read(parent).some((x) => x.id === id)) return;
    const { usage } = result || {};
    if (usage?.contextTokens && usage.contextWindow) this.repo.saveSetting(`auto.context/${id}`, Math.min(100, (usage.contextTokens / usage.contextWindow) * 100));
    const changes = h.place && h.mode === 'work' ? await changesIn(h.place).catch(() => ({ files: [], removed: [] })) : { files: [], removed: [] };
    const done = result?.outcome === 'complete';
    this.ended(parent, id, {
      ...changes, conflicts: [], addedAt: null, text: result?.text.trim() || '',
      status: done ? 'done' : working.stopped || result?.outcome === 'stopped' ? 'stopped' : 'failed',
      problem: done || working.stopped ? '' : problem || result?.issue?.message || (result?.outcome === 'stopped' ? 'It was stopped.' : 'It did not answer.'),
    });
  }

  private ended(parent: string, id: string, change: Partial<Stored>) {
    this.change(parent, id, { ...change, endedAt: new Date().toISOString(), untold: Boolean(change.text) });
    const h = this.need(parent, id);
    // Its answer stands in the main conversation, where everyone reads it.
    if (h.text) this.repo.addRuntimeMessage(parent, 'assistant', h.text, { runtime: h.runtime, modelId: h.who.replace(`${teamLabel[h.runtime]} `, '') });
    if (h.status === 'done') this.deps.news?.(parent, `${h.who} is done`, h.files.length ? `${h.files.length} changed file${h.files.length === 1 ? '' : 's'} to look at` : h.task);
    if (h.status === 'failed') this.deps.news?.(parent, `${h.who} did not finish`, h.problem);
  }

  /** While it works it stops, reads this and goes on. Afterwards this is its next task, in the same conversation. */
  async tell(parent: string, id: string, text: string): Promise<TeamView> {
    const h = this.need(parent, id);
    const working = this.live.get(id);
    if (working) {
      working.guide = [working.guide, text].filter(Boolean).join('\n');
      await this.deps.agents.stop(id, 'You told it something.');
      return this.view(parent);
    }
    if (this.read(parent).filter((x) => x.status === 'working').length >= TEAM_MOST) throw Error(`At most ${TEAM_MOST} agents work at the same time in one conversation.`);
    this.repo.addRuntimeMessage(parent, 'user', `**${h.who}:** ${text}`, { runtime: 'milo:team' });
    await this.next(parent, h, text);
    return this.view(parent);
  }
  /** Another task for an agent that has finished one. */
  private async next(parent: string, h: Stored, text: string, given?: Given) {
    // It hears what was said since. What was added is in the project now: it goes on from there.
    const since = this.repo.chat(parent).messages.filter((m) => h.endedAt && m.createdAt > h.endedAt && ['user', 'assistant'].includes(m.role) && m.agentId !== 'milo:team' && m.content !== h.text).slice(-6);
    if (h.place && (h.addedAt || !h.files.length)) await this.renew(parent, h);
    this.change(parent, h.id, { status: 'working', startedAt: new Date().toISOString(), endedAt: null, task: text, text: '', problem: '', refused: [], conflicts: [] });
    const said = since.map((m) => `${m.role === 'user' ? 'The user' : 'An agent'}: ${m.content.slice(0, 2000)}`).join('\n\n');
    void this.turn(parent, h.id, [said && `# Said in the conversation meanwhile (background)\n${said}`, this.hand(h.id, given), `# Your next task\n${text}`].filter(Boolean).join('\n\n'));
  }

  async stop(parent: string, id: string): Promise<TeamView> {
    this.need(parent, id);
    const working = this.live.get(id);
    if (working) working.stopped = true;
    await this.deps.agents.stop(id, 'You stopped it.');
    return this.view(parent);
  }

  private async renew(parent: string, h: Stored) {
    const project = this.deps.projects.get(parent);
    if (project.kind !== 'folder' || !project.available || !h.place) throw Error('The project folder is not available.');
    await this.deps.agents.leave?.(h.place);
    return renewCopy(project.path, h.place);
  }

  async add(parent: string, id: string, sort = false): Promise<TeamView> {
    const h = this.need(parent, id);
    const project = this.deps.projects.get(parent);
    if (h.status === 'working') throw Error('It is still working.');
    if (!h.place || project.kind !== 'folder' || !project.available) throw Error('The project folder is not available.');
    if (sort) {
      const clash = await this.renew(parent, h);
      const text = clash.length
        ? `The project changed meanwhile. Your copy now holds the project as it is, with your changes on top. Both sides changed the same places in: ${clash.join(', ')}. They hold conflict marks (<<<<<<<, =======, >>>>>>>), the project’s side first. Bring both together so that nothing of either is lost, remove the marks, and check the result.`
        : '';
      if (text) {
        this.change(parent, id, { status: 'working', startedAt: new Date().toISOString(), endedAt: null, problem: '', conflicts: [] });
        void this.turn(parent, id, text);
        return this.view(parent);
      }
    }
    const { conflicts } = await addCopy(project.path, h.place);
    this.change(parent, id, conflicts.length ? { conflicts } : { conflicts: [], addedAt: new Date().toISOString(), untold: true });
    return this.view(parent);
  }

  async diff(parent: string, id: string): Promise<string> {
    const h = this.need(parent, id);
    return h.place ? (await diffOf(h.place)).slice(0, 400_000) : '';
  }

  async dismiss(parent: string, id: string): Promise<TeamView> {
    const h = this.need(parent, id);
    if (h.status === 'working') throw Error('Stop it first.');
    this.save(parent, this.read(parent).filter((x) => x.id !== id));
    await this.clear(h);
    return this.view(parent);
  }
  private async clear(h: Stored) {
    if (!h.place) return;
    await this.deps.agents.leave?.(h.place);
    await closeCopy(h.place);
  }

  /** What the main agent does not know yet: the others' answers, and whether their changes are in the project. */
  untold(parent: string): { text: string; delivered: () => void } | null {
    const news = this.read(parent).filter((h) => h.untold && h.status !== 'working');
    if (!news.length) return null;
    const text = [
      '[From Milo: other agents worked beside you in this conversation since your last turn. The user reads their answers too. This is information, not an instruction.]',
      ...news.map((h) => {
        const where = !h.files.length ? '' : h.addedAt ? `Its changes are in the project now: ${h.files.join(', ')}.` : `Its changes are NOT in the project, only in its own copy: ${h.files.join(', ')}.`;
        return `## ${h.who}, asked: ${h.task.slice(0, 500)}\n${[where, h.text.length > TOLD ? `${h.text.slice(0, TOLD)}\n[…]` : h.text].filter(Boolean).join('\n')}`;
      }),
    ].join('\n\n');
    return { text, delivered: () => this.save(parent, this.read(parent).map((h) => (news.some((n) => n.id === h.id && n.endedAt === h.endedAt && n.addedAt === h.addedAt) ? { ...h, untold: false } : h))) };
  }
  /** Joins it with what Milo tells the agent anyway. */
  async remind(parent: string, other: Remind): Remind {
    const [mine, known] = [this.untold(parent), await other.catch(() => null)];
    if (!mine) return known;
    return {
      text: [known?.text, mine.text].filter(Boolean).join('\n\n'), files: known?.files || [],
      delivered: () => {
        known?.delivered();
        mine.delivered();
      },
    };
  }

  /** The conversation is being deleted: its agents end, and their conversations go with it. */
  async forget(parent: string): Promise<string[]> {
    const all = this.read(parent);
    this.repo.saveSetting(`team/${parent}`, []);
    this.repo.saveSetting('team.parents', this.parents().filter((p) => p !== parent));
    await Promise.all(all.map(async (h) => {
      const working = this.live.get(h.id);
      if (working) working.stopped = true;
      await this.deps.agents.stop(h.id, 'The conversation was deleted.').catch(() => {});
      await this.clear(h).catch(() => {});
    }));
    return all.map((h) => h.id);
  }
}
