import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { PLACES, POST_BACK, POST_PICTURE, POST_PLACES, POST_PORT, X_COST, wrongPost, xCost, type PostAccount, type PostMoney, type PostPlace, type RoutinePost } from '../../shared/posts';
import type { Repository } from '../database';
import type { loopback } from '../pluginOAuth';
import type { PluginSecrets } from '../pluginSecrets';
import { redactSecrets } from '../secretRedaction';
import { Places, Refused, type App, type Picture, type Token } from './places';

/** What the user decided for the routine that wrote it. */
export type PostRules = { post: 'yes' | 'me' | 'self'; unsaid: 'hold' | 'post' | 'drop' };
type Deps = {
  secrets: PluginSecrets;
  /** Shows the service's own sign-in page in the user's browser. */
  open: (url: string) => Promise<unknown>;
  loopback: typeof loopback;
  places?: Places;
  changed: () => void;
  now?: () => Date;
};
/** What the routines do for a post: the rules, the folder and the words to the user are theirs. */
export type PostOwner = {
  rules: (routineId: string) => PostRules | null;
  /** The folder of its run. */
  folder: (post: RoutinePost) => string | null;
  /** It waits for the user. */
  ask: (post: RoutinePost, text: string, tell: boolean) => void;
  /** Nothing about it is open any more. */
  settled: (post: RoutinePost) => void;
  tell: (post: RoutinePost, kind: 'ready' | 'failed', title: string, text: string) => void;
};
const ALL = 'posts.all', KNOWN = 'posts.accounts', MOST = 'posts.money', SPENT = 'posts.spent';
/** Posts that are kept, so that a routine knows what it wrote before. */
const KEPT = 300;
const MINUTE = 60_000, HOUR = 60 * MINUTE;
/** By itself, but never before the user could have looked at it. */
const SELF_MS = 30 * MINUTE;
const UNSAID_MS = { hold: 12 * HOUR, post: 3 * HOUR, drop: 24 * HOUR } as const;
/** What its time was for is over: Milo was closed then. */
const LATE_MS = 6 * HOUR;
const PICTURE_BYTES = 5_000_000;
const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
type Known = { name: string; until: number | null; note: string };
const same = (a: string, b: string) => a.normalize('NFC').replace(/\s+/g, ' ').trim() === b.normalize('NFC').replace(/\s+/g, ' ').trim();
const first = (e: unknown) => ((e as Error).message || String(e)).split('\n')[0].slice(0, 300);

/**
 * Drafts of posts, and posting them. A model wrote the text and sees nothing else: the sign-ins are in Windows' own
 * protection, the rules are the user's, and each post goes out once. When nobody knows whether one is out, the user is asked.
 */
export class PostService {
  private all: RoutinePost[];
  private owner: PostOwner | null = null;
  private places: Places;
  private signing: { place: PostPlace; cancel: () => void } | null = null;
  /** One thing at a time with the services, so that nothing is sent twice and no sign-in is renewed twice. */
  private line: Promise<unknown> = Promise.resolve();
  private apps = new Set<PostPlace>();

  constructor(private repo: Repository, private deps: Deps) {
    this.places = deps.places || new Places();
    this.all = repo.setting<RoutinePost[]>(ALL, []);
  }
  private now = () => this.deps.now?.() ?? new Date();

  async begin(owner: PostOwner) {
    this.owner = owner;
    for (const p of this.all) if (p.state === 'posting') this.unsure(p, 'Milo was closed while it posted this.');
    for (const place of PLACES) if (await this.deps.secrets.has(place, 'app')) this.apps.add(place);
    this.deps.changed();
  }
  close() {
    this.signing?.cancel();
  }
  private save() {
    // The newest are kept, and whatever is still open.
    const old = this.all.slice(KEPT).filter((p) => ['draft', 'posting', 'unsure'].includes(p.state));
    this.all = [...this.all.slice(0, KEPT), ...old];
    this.repo.saveSetting(ALL, this.all);
    this.deps.changed();
  }
  private need(id: string) {
    const p = this.all.find((x) => x.id === id);
    if (!p) throw Error('This post is not there any more.');
    return p;
  }
  view(): { posts: RoutinePost[]; accounts: PostAccount[]; money: PostMoney } {
    return { posts: this.all.filter((p, i) => i < 60 || ['draft', 'posting', 'unsure'].includes(p.state)), accounts: PLACES.map((p) => this.account(p)), money: this.money() };
  }
  /** What this routine wrote before, the newest first, as the user let it go out. */
  before(routineId: string, place: PostPlace) {
    return this.all.filter((p) => p.routineId === routineId && p.place === place && p.state !== 'dropped');
  }

  // ---------- accounts ----------

  private known = () => this.repo.setting<Partial<Record<PostPlace, Known>>>(KNOWN, {});
  private remember(place: PostPlace, k: Known | null) {
    this.repo.saveSetting(KNOWN, { ...this.known(), [place]: k || undefined });
    this.deps.changed();
  }
  account(place: PostPlace): PostAccount {
    const k = this.known()[place];
    const over = Boolean(k?.until && k.until <= this.now().getTime());
    return {
      place, app: this.apps.has(place), name: k?.name || '', connected: Boolean(k && !k.note && !over), connecting: this.signing?.place === place,
      until: k?.until ? new Date(k.until).toISOString() : null, note: k?.note || (over ? `Your sign-in to ${POST_PLACES[place].name} is over. Sign in again.` : ''),
    };
  }
  /** The user's own app at the service signs in, so nothing goes through anybody else. Its page opens in the browser. */
  async connect(place: PostPlace, app?: App) {
    if (this.signing) throw Error('A sign-in is open already. Finish it in your browser, or cancel it.');
    if (app) {
      if (place === 'linkedin' && !app.secret) throw Error('LinkedIn needs the client secret too.');
      await this.deps.secrets.set(place, 'app', JSON.stringify(app));
      this.apps.add(place);
    }
    const mine = await this.app(place);
    const verifier = randomBytes(48).toString('base64url');
    const state = randomBytes(24).toString('base64url');
    const back = await this.deps.loopback(5 * MINUTE, POST_PORT).catch(() => {
      throw Error(`Another program uses port ${POST_PORT} on this computer, where the sign-in comes back. Close it and try again.`);
    });
    this.signing = { place, cancel: back.cancel };
    this.deps.changed();
    void (async () => {
      try {
        await this.deps.open(this.places.signInPage(place, mine, POST_BACK[place], state, createHash('sha256').update(verifier).digest('base64url')));
        const answer = await back.result;
        if (answer.get('state') !== state) throw Error('The sign-in came back changed, so Milo did not use it. Try again.');
        const code = answer.get('code');
        if (!code) throw Error(answer.get('error') === 'access_denied' || /cancel/.test(answer.get('error') || '') ? 'You did not allow it.' : `${POST_PLACES[place].name} did not sign you in.`);
        const token = await this.places.signIn(place, mine, code, POST_BACK[place], verifier, this.now().getTime());
        await this.keep(place, token);
      } catch (e) {
        back.cancel();
        const k = this.known()[place];
        // A sign-in from before still counts when only this new one failed.
        this.remember(place, k && !k.note ? k : { name: '', until: null, note: first(e) });
      } finally {
        this.signing = null;
        this.deps.changed();
      }
    })();
  }
  cancel() {
    this.signing?.cancel();
  }
  async disconnect(place: PostPlace) {
    if (this.signing?.place === place) this.signing.cancel();
    await this.deps.secrets.removeAll(place);
    this.apps.delete(place);
    this.remember(place, null);
  }
  private async app(place: PostPlace): Promise<App> {
    const raw = await this.deps.secrets.get(place, 'app');
    if (!raw) throw Error(`Connect ${POST_PLACES[place].name} first.`);
    return JSON.parse(raw) as App;
  }
  private async keep(place: PostPlace, token: Token) {
    await this.deps.secrets.set(place, 'token', JSON.stringify(token));
    // X renews its own by itself, so its end is nothing to tell.
    this.remember(place, { name: token.name, until: token.refresh ? null : token.until, note: '' });
  }
  private async token(place: PostPlace): Promise<Token> {
    const raw = await this.deps.secrets.get(place, 'token');
    if (!raw) throw new Refused(`Connect ${POST_PLACES[place].name} first.`);
    const token = JSON.parse(raw) as Token;
    const now = this.now().getTime();
    if (!token.until || token.until > now + 2 * MINUTE) return token;
    if (!token.refresh) throw new Refused(`Your sign-in to ${POST_PLACES[place].name} is over. Sign in again.`, true);
    const next = await this.places.renew(await this.app(place), token, now);
    // The old one is used up, so the new one is kept before anything else happens.
    await this.keep(place, next);
    return next;
  }

  // ---------- money ----------

  private month = () => this.now().toISOString().slice(0, 7);
  private spent = () => this.repo.setting<Record<string, number>>(SPENT, {})[this.month()] || 0;
  money = (): PostMoney => ({ most: this.repo.setting<number>(MOST, 0), spent: this.spent() });
  setMoney(most: number) {
    this.repo.saveSetting(MOST, Math.max(0, Math.round(most * 100) / 100));
    this.deps.changed();
  }
  /** Counted before it is spent, so a broken answer cannot hide it. */
  private spend(cost: number) {
    const { most, spent } = this.money();
    if (!most) throw new Refused('X takes money for every post, and you set no amount for it. Set one under “Where Milo may post”, or post it yourself.');
    if (spent + cost > most + 1e-9) throw new Refused(`This would cost ${cost.toFixed(3)} dollars and go above your ${most.toFixed(2)} dollars for this month.`);
    this.repo.saveSetting(SPENT, { [this.month()]: Math.round((spent + cost) * 1e6) / 1e6 });
  }
  /** It surely did not go out, so it cost nothing. */
  private unspend(cost: number) {
    this.repo.saveSetting(SPENT, { [this.month()]: Math.max(0, Math.round((this.spent() - cost) * 1e6) / 1e6) });
  }

  // ---------- a draft ----------

  /** What a run wrote. It waits for the user, or for its time when the user wants it to go out by itself. */
  take(routineId: string, runId: string, place: PostPlace, text: string, picture?: string) {
    const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
    if (!clean || this.all.some((p) => p.runId === runId && p.place === place)) return;
    const twin = this.before(routineId, place).find((p) => same(p.text, clean));
    const post: RoutinePost = { id: randomUUID(), routineId, runId, place, text: clean, first: clean, ...(picture ? { picture } : {}), state: 'draft', note: '', at: this.now().toISOString() };
    post.note = wrongPost(clean, place) || (redactSecrets(clean).count ? 'It may hold a password or a key. Look at it before it goes out.' : '') || (twin ? 'The same text was written before.' : '');
    const rules = this.owner?.rules(routineId);
    if (rules?.post === 'self' && !post.note) post.from = new Date(this.now().getTime() + SELF_MS).toISOString();
    this.all.unshift(post);
    this.save();
    this.ask(post, true);
  }
  private ask(p: RoutinePost, tell: boolean) {
    const where = POST_PLACES[p.place].name;
    this.owner?.ask(p, p.state === 'unsure' ? `Is this post on ${where}? ${p.note}` : p.from ? `A post for ${where} goes out by itself ${p.from ? clock(p.from) : 'soon'}. You can still change or stop it.` : `A post for ${where} is ready.${p.note ? ` ${p.note}` : ''}`, tell);
  }
  private settle(p: RoutinePost) {
    delete p.from;
    this.save();
    this.owner?.settled(p);
  }
  private unsure(p: RoutinePost, why: string) {
    Object.assign(p, { state: 'unsure', note: why });
    delete p.from;
    this.save();
    this.ask(p, true);
  }

  edit(id: string, text: string) {
    const p = this.need(id);
    if (p.state !== 'draft') throw Error('This post cannot be changed any more.');
    p.text = text.replace(/\r\n/g, '\n').trim();
    p.note = wrongPost(p.text, p.place);
    if (p.note) delete p.from;
    this.save();
  }
  /** It does not go out by itself; it stays as a draft. */
  hold(id: string) {
    const p = this.need(id);
    if (p.state !== 'draft') return;
    delete p.from;
    // The user has it in hand now, so no rule about an answer that never came touches it.
    p.reminded = true;
    this.save();
    this.ask(p, false);
  }
  drop(id: string) {
    const p = this.need(id);
    if (p.state === 'posting' || p.state === 'posted') throw Error('This post is out already.');
    Object.assign(p, { state: 'dropped', note: '' });
    this.settle(p);
  }
  /** The user posted it, or found it there. */
  done(id: string) {
    const p = this.need(id);
    if (p.state !== 'draft' && p.state !== 'unsure') return;
    Object.assign(p, { ...(p.state === 'draft' ? { byHand: true } : {}), state: 'posted', postedAt: this.now().toISOString(), note: '' });
    this.settle(p);
  }
  /** The user looked: it is not there. */
  notThere(id: string) {
    const p = this.need(id);
    if (p.state !== 'unsure') return;
    Object.assign(p, { state: 'draft', note: '', reminded: true });
    this.save();
    this.ask(p, false);
  }
  /** Milo looks itself, where the service lets it: only X does. */
  look(id: string) {
    const p = this.need(id);
    return this.next(async () => {
      if (p.state !== 'unsure') return;
      if (p.place !== 'x') throw Error('LinkedIn does not let Milo look. See for yourself whether it is there.');
      const token = await this.token('x');
      this.spend(X_COST.look * 5);
      const there = (await this.places.latest(token)).find((t) => alike(t.text, p.text));
      if (!there) return this.notThere(id);
      Object.assign(p, { state: 'posted', postedAt: this.now().toISOString(), url: `https://x.com/i/web/status/${there.id}`, note: '' });
      this.settle(p);
    });
  }

  // ---------- posting ----------

  private next<T>(work: () => Promise<T>): Promise<T> {
    const mine = this.line.catch(() => {}).then(work);
    this.line = mine;
    return mine;
  }
  /** Once, whoever asks and however often: whoever comes second finds that it is no draft any more. */
  send(id: string, text?: string, byItself = false): Promise<void> {
    if (text !== undefined && this.need(id).text !== text) this.edit(id, text);
    return this.next(async () => {
      const p = this.need(id);
      if (p.state === 'posted') return;
      if (p.state !== 'draft') throw Error(p.state === 'unsure' ? 'First say whether it is there already.' : 'This post cannot go out any more.');
      // The user stopped it while others were sent.
      if (byItself && !p.from) return;
      const where = POST_PLACES[p.place].name;
      let cost = 0;
      try {
        const wrong = wrongPost(p.text, p.place);
        if (wrong) throw new Refused(wrong);
        const picture = await this.picture(p);
        const token = await this.token(p.place);
        if (p.place === 'x') {
          this.spend(xCost(p.text));
          cost = xCost(p.text);
        }
        // Written down first: if Milo or the computer stops now, nobody posts it a second time.
        Object.assign(p, { state: 'posting', note: '' });
        this.save();
        const { url } = await this.places.post(p.place, token, p.text, picture, p.id);
        Object.assign(p, { state: 'posted', postedAt: this.now().toISOString(), ...(url ? { url } : {}) });
        this.settle(p);
        if (byItself) this.owner?.tell(p, 'ready', `Posted on ${where}`, p.text.replace(/\s+/g, ' ').slice(0, 160));
      } catch (e) {
        if (!(e instanceof Refused)) {
          // `posting` is only set right before it goes out. Anything before that surely sent nothing.
          if ((p.state as RoutinePost['state']) === 'posting') return this.unsure(p, `${where} gave no clear answer.`);
          Object.assign(p, { note: first(e) });
        } else {
          if (cost) this.unspend(cost);
          Object.assign(p, { state: 'draft', note: e.message });
        }
        delete p.from;
        if (e instanceof Refused && e.again) this.remember(p.place, { name: this.known()[p.place]?.name || '', until: null, note: e.message });
        this.save();
        this.ask(p, byItself);
      }
    });
  }
  async picture(p: RoutinePost): Promise<Picture | null> {
    if (!p.picture) return null;
    const folder = this.owner?.folder(p);
    if (!folder || !POST_PICTURE.test(p.picture)) throw new Refused('The picture is not there any more. Send the post without it, or post it yourself.');
    const file = path.join(folder, p.picture);
    const info = await lstat(file).catch(() => null);
    if (!info?.isFile()) throw new Refused('The picture is not there any more. Send the post without it, or post it yourself.');
    if (info.size > PICTURE_BYTES) throw new Refused('The picture is larger than 5 MB.');
    return { bytes: await readFile(file), mime: MIME[path.extname(file).toLowerCase()] };
  }
  async shown(id: string) {
    return this.picture(this.need(id));
  }
  bare(id: string) {
    const p = this.need(id);
    if (p.state !== 'draft') return;
    delete p.picture;
    p.note = wrongPost(p.text, p.place);
    this.save();
  }

  /** The routine is gone: what is not out stays unsent. */
  forget(routineId: string) {
    for (const p of this.all) if (p.routineId === routineId && (p.state === 'draft' || p.state === 'unsure')) Object.assign(p, { state: 'dropped', from: undefined });
    this.save();
  }
  /** Its time, or an answer that never came. */
  async tick(now: Date) {
    const t = now.getTime();
    for (const p of [...this.all]) {
      if (p.state !== 'draft') continue;
      const rules = this.owner?.rules(p.routineId);
      if (!rules) continue;
      if (p.from) {
        const late = t - Date.parse(p.from);
        if (late < 0) continue;
        if (late <= LATE_MS) await this.send(p.id, undefined, true);
        else {
          delete p.from;
          p.note = 'Milo was closed when it should have gone out.';
          this.save();
          this.ask(p, true);
        }
        continue;
      }
      const age = t - Date.parse(p.at);
      if (p.reminded || age < UNSAID_MS[rules.unsaid]) continue;
      if (rules.unsaid === 'drop') this.drop(p.id);
      // What had something wrong with it, and what the user posts themselves, never goes out by itself.
      else if (rules.unsaid === 'post' && rules.post === 'yes' && !p.note && age < UNSAID_MS.post + LATE_MS) {
        p.from = now.toISOString();
        await this.send(p.id, undefined, true);
      } else {
        p.reminded = true;
        this.save();
        this.ask(p, true);
      }
    }
  }
}
const clock = (at: string) => `at ${new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
/** X shortens links and may leave out the end, so the beginning and the words count. */
export function alike(there: string, mine: string) {
  const words = (t: string) => t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
  const [a, b] = [words(there), words(mine)];
  return a === b || (a.length > 40 && b.startsWith(a.replace(/…$/, '').trim()));
}
