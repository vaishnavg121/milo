import { AtSign, Check, Copy, ExternalLink, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { POST_BACK, POST_PLACES, X_COST, postLength, wrongPost, xCost, type PostAccount, type PostPlace, type RoutinePost } from '../../../shared/posts';
import type { RoutineRules, RoutinesView } from '../../../shared/routines';
import { request } from '../state';
import { Button, Dialog } from './ui';

type Act = (work: Promise<RoutinesView>) => Promise<boolean>;
const time = (at: string) => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const day = (at: string) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
const dollars = (n: number) => `$${n < 0.1 && n > 0 ? n.toFixed(3) : n.toFixed(2)}`;

/** One post that waits: its words can be changed, and it goes out only as they stand here. */
export function PostCard({ post, name, view, rules, act }: { post: RoutinePost; name: string; view: RoutinesView; rules?: RoutineRules; act: Act }) {
  const [text, setText] = useState(post.text);
  const [busy, setBusy] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => setText(post.text), [post.text]);
  const { name: where, most } = POST_PLACES[post.place];
  const account = view.accounts.find((a) => a.place === post.place);
  const long = postLength(text, post.place);
  const wrong = wrongPost(text, post.place);
  const cost = post.place === 'x' ? xCost(text) : 0;
  const poor = post.place === 'x' && (!view.money.most || view.money.spent + cost > view.money.most + 1e-9);
  // Milo can post it only with a sign-in there, and on X with money for it. The user always can.
  const able = Boolean(account?.connected) && !poor && rules?.post !== 'me';
  const run = async (key: string, work: () => Promise<unknown>) => {
    setBusy(key);
    setError('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy('');
  };
  const set = (to: 'hold' | 'drop' | 'done' | 'missing' | 'look' | 'bare') => run(to, () => act(request('posts.set', { id: post.id, to })));
  const saved = async () => text === post.text || act(request('posts.save', { id: post.id, text }));
  if (post.state === 'unsure')
    return (
      <li className="post-card" aria-label={`${name}: post for ${where}`}>
        <p><strong>Is this post on {where}?</strong> {post.note} Milo does not send it again before you know.</p>
        <blockquote>{post.text}</blockquote>
        {error && <p role="alert" className="inline-error">{error}</p>}
        <div className="routine-choices">
          <Button variant="primary" disabled={Boolean(busy)} onClick={() => void set('done')}>Yes, it is there</Button>
          <Button disabled={Boolean(busy)} onClick={() => void set('missing')}>No, it is not</Button>
          {post.place === 'x' && account?.connected && <Button variant="ghost" disabled={Boolean(busy)} onClick={() => void set('look')}>{busy === 'look' ? 'Looking…' : `Let Milo look (up to ${dollars(X_COST.look * 5)})`}</Button>}
        </div>
      </li>
    );
  const sending = post.state === 'posting' || busy === 'send';
  return (
    <li className="post-card" aria-label={`${name}: post for ${where}`}>
      <p><strong>{name}</strong> wrote this for {where}{account?.connected && account.name ? ` (${account.name})` : ''}.{post.from ? ` It goes out by itself at ${time(post.from)}.` : ''}</p>
      <textarea aria-label={`Post for ${where}`} rows={Math.min(14, Math.max(4, text.split('\n').length + 1))} value={text} maxLength={20_000} disabled={sending} onChange={(e) => setText(e.target.value)} onBlur={() => void run('', saved)} />
      <div className="post-facts">
        <span className={long > most ? 'is-over' : ''} aria-live="polite">{long} of {most}</span>
        {post.place === 'x' && able && <span>Costs about {dollars(cost)}</span>}
        {(wrong || post.note) && <span className="is-over"><TriangleAlert size={13} aria-hidden="true" /> {wrong || post.note}</span>}
      </div>
      {post.picture && <PostPicture post={post} without={() => void set('bare')} />}
      {!able && rules?.post !== 'me' && <p className="muted">{!account?.connected ? account?.note || `Milo is not connected to ${where}, so you post it yourself.` : view.money.most ? `This would go above your ${dollars(view.money.most)} for this month.` : 'X takes money for each post, and no amount is set for it.'}</p>}
      {error && <p role="alert" className="inline-error">{error}</p>}
      <div className="routine-choices">
        {able && <Button variant="primary" disabled={Boolean(busy) || Boolean(wrong) || sending} onClick={() => void run('send', () => act(request('posts.send', { id: post.id, text })))}>{sending ? 'Posting…' : post.from ? 'Post it now' : 'Yes, post it'}</Button>}
        <Button variant={able ? 'secondary' : 'primary'} disabled={Boolean(busy) || Boolean(wrong) || sending} onClick={() => void run('page', async () => ((await saved()) && (await request('posts.page', { id: post.id })), setCopied(post.place !== 'x')))}>
          <ExternalLink size={14} aria-hidden="true" /> {post.place === 'x' ? 'Open X with this text' : 'Copy it and open LinkedIn'}
        </Button>
        <Button variant="ghost" disabled={Boolean(busy) || sending} onClick={() => void set('done')}><Check size={14} aria-hidden="true" /> I posted it</Button>
        {post.from && <Button variant="ghost" disabled={Boolean(busy) || sending} onClick={() => void set('hold')}>Wait for me</Button>}
        <Button variant="ghost" disabled={Boolean(busy) || sending} onClick={() => void set('drop')}>Drop it</Button>
      </div>
      {copied && <p role="status" className="muted">The text is copied. Paste it there{post.picture ? ', and add the picture from the routine’s folder' : ''}.</p>}
    </li>
  );
}
function PostPicture({ post, without }: { post: RoutinePost; without: () => void }) {
  const [src, setSrc] = useState<string | null | undefined>();
  useEffect(() => {
    let live = true;
    void request('posts.picture', { id: post.id }).then((s) => live && setSrc(s)).catch(() => live && setSrc(null));
    return () => void (live = false);
  }, [post.id, post.picture]);
  return (
    <figure className="post-picture">
      {src && <img src={src} alt={`Picture for this post: ${post.picture}`} />}
      <figcaption>{src === null ? `With ${post.picture}, which cannot be shown here.` : 'This picture goes with it.'} <Button variant="ghost" onClick={without}>Post without it</Button></figcaption>
    </figure>
  );
}

/** What became of the posts of one run. */
export function PostsOf({ posts }: { posts: RoutinePost[] }) {
  const over = posts.filter((p) => p.state === 'posted' || p.state === 'dropped');
  if (!over.length) return null;
  return (
    <small className="post-went">
      {over.map((p) => (
        <span key={p.id}>
          {p.state === 'dropped' ? `Not posted on ${POST_PLACES[p.place].name}` : `${p.byHand ? 'You posted it' : 'Posted'} on ${POST_PLACES[p.place].name}${p.postedAt ? `, ${day(p.postedAt)} at ${time(p.postedAt)}` : ''}`}
          {p.url && <> <Button variant="ghost" onClick={() => void request('link.open', { url: p.url!, external: true }).catch(() => {})}>See it</Button></>}
        </span>
      ))}
    </small>
  );
}

/** What the services themselves say about posts that a machine wrote. Shown before the user agrees. */
export function PostRulesNote({ places, rules }: { places: PostPlace[]; rules: RoutineRules }) {
  if (!places.length) return null;
  const alone = rules.post === 'self' || (rules.post === 'yes' && rules.unsaid === 'post');
  return (
    <div className="post-note">
      <p>{rules.post === 'me' ? 'Milo writes the posts, and you post them.' : rules.post === 'yes' ? `Milo asks you before each post${rules.unsaid === 'post' ? ', and posts it after 3 hours without an answer' : ''}.` : 'Milo posts by itself, half an hour after you could see each one.'}</p>
      {alone && places.includes('linkedin') && <p className="muted">LinkedIn wants people to look at posts made with AI before they go out. With this rule nobody has to.</p>}
      {alone && places.includes('x') && <p className="muted">X wants accounts that post by themselves to switch on the label “Automated” in their X settings.</p>}
    </div>
  );
}

/** The user's own apps at LinkedIn and X, and the most that X may cost. On the computer only. */
export function PostAccounts({ view, act }: { view: RoutinesView; act: Act }) {
  const [adding, setAdding] = useState<PostPlace | null>(null);
  return (
    <section className="routine-computer post-places" aria-label="Where Milo may post">
      <h2><AtSign size={15} aria-hidden="true" /> Where Milo may post</h2>
      <ul>
        {view.accounts.map((a) => (
          <li key={a.place}>
            <div>
              <strong>{POST_PLACES[a.place].name}</strong>
              <small>{a.connecting ? 'Finish the sign-in in your browser.' : a.connected ? `${a.name}${a.until ? `, until ${day(a.until)}` : ''}` : a.note || 'Not connected. Milo still writes the posts, and you post them yourself.'}</small>
            </div>
            {a.connecting ? <Button onClick={() => void act(request('posts.cancel', undefined))}>Cancel</Button> : (
              <div className="routine-choices">
                {a.connected ? null : a.app ? <Button onClick={() => void act(request('posts.connect', { place: a.place }))}>Sign in{a.name || a.note ? ' again' : ''}</Button> : <Button onClick={() => setAdding(a.place)}>Connect</Button>}
                {a.app && <Button variant="ghost" onClick={() => void act(request('posts.disconnect', { place: a.place }))}>Disconnect</Button>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {view.accounts.some((a) => a.place === 'x' && a.app) && <Money view={view} act={act} />}
      {adding && <Connect account={view.accounts.find((a) => a.place === adding)!} act={act} close={() => setAdding(null)} />}
    </section>
  );
}
function Money({ view, act }: { view: RoutinesView; act: Act }) {
  const [most, setMost] = useState(String(view.money.most || ''));
  const n = Number(most.replace(',', '.') || 0);
  const fine = Number.isFinite(n) && n >= 0 && n <= 500;
  return (
    <form className="post-money" onSubmit={(e) => (e.preventDefault(), fine && void act(request('posts.money', { most: n })))}>
      <label><span>X may cost at most, in dollars a month</span><input inputMode="decimal" value={most} placeholder="0" aria-invalid={!fine} onChange={(e) => setMost(e.target.value)} /></label>
      {n !== view.money.most && <Button type="submit" disabled={!fine}>Save</Button>}
      <small>A post costs {dollars(X_COST.post)}, one with a link {dollars(X_COST.link)}. Milo counted {dollars(view.money.spent)} this month. At 0 it posts nothing there. X’s own console shows what it really took, and you can set a limit there too.</small>
    </form>
  );
}
function Connect({ account, act, close }: { account: PostAccount; act: Act; close: () => void }) {
  const { place } = account;
  const [id, setId] = useState('');
  const [secret, setSecret] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const { name } = POST_PLACES[place];
  const back = <span className="post-back"><code>{POST_BACK[place]}</code><Button type="button" variant="ghost" onClick={() => void navigator.clipboard.writeText(POST_BACK[place]).then(() => setCopied(true)).catch(() => {})}><Copy size={13} aria-hidden="true" /> {copied ? 'Copied' : 'Copy'}</Button></span>;
  const send = async () => {
    setBusy(true);
    if (await act(request('posts.connect', { place, app: { id: id.trim(), ...(secret.trim() ? { secret: secret.trim() } : {}) } }))) close();
    setBusy(false);
  };
  return (
    <Dialog title={`Connect ${name}`} close={close} wide>
      <form className="post-connect" onSubmit={(e) => (e.preventDefault(), void send())}>
        <p>{name} lets only registered apps post. You make your own there once, so your posts go straight from this computer to {name}.</p>
        <ol>
          <li><Button type="button" onClick={() => void request('posts.console', { place }).catch(() => {})}><ExternalLink size={14} aria-hidden="true" /> Open {name}’s page for apps</Button> and make an app.{place === 'linkedin' ? ' It asks for a LinkedIn Page that the app belongs to.' : ' X wants credits for posting, which you buy there.'}</li>
          {place === 'linkedin'
            ? <li>Under “Products”, add <strong>Share on LinkedIn</strong> and <strong>Sign In with LinkedIn using OpenID Connect</strong>.</li>
            : <li>In its settings for signing in, choose <strong>Native App</strong> with the permission to read and write.</li>}
          <li>As the redirect or callback address, enter exactly this: {back}</li>
          <li>Copy the client ID{place === 'linkedin' ? ' and the client secret' : ''} from there to here.</li>
        </ol>
        <label><span>Client ID</span><input value={id} autoComplete="off" spellCheck={false} maxLength={200} onChange={(e) => setId(e.target.value)} /></label>
        {place === 'linkedin' && <label><span>Client secret</span><input type="password" value={secret} autoComplete="off" maxLength={300} onChange={(e) => setSecret(e.target.value)} /></label>}
        <small>They stay on this computer, protected by Windows. No model and no phone ever sees them.</small>
        <div className="skill-answer">
          <Button type="button" onClick={close}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy || id.trim().length < 6 || (place === 'linkedin' && secret.trim().length < 6)}>Sign in in the browser</Button>
        </div>
      </form>
    </Dialog>
  );
}
