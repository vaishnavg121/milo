import type { PostPlace } from '../../shared/posts';

/** The official ways to post. Checked in the services' own pages on 2026-12-30. */
export type Token = { access: string; refresh?: string; /** When it ends, in milliseconds. */ until: number | null; /** The user's number there. */ me: string; name: string };
export type App = { id: string; secret?: string };
export type Picture = { bytes: Buffer; mime: string };
type Fetch = typeof fetch;

/** It did not go out, for sure. `again`: the sign-in is over. */
export class Refused extends Error {
  constructor(message: string, readonly again = false) {
    super(message);
  }
}
const TIME_MS = 30_000;
const form = (o: Record<string, string>) => ({ method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o).toString() });

export class Places {
  constructor(private fetch: Fetch = (...a) => globalThis.fetch(...a)) {}
  private async call(url: string, init: RequestInit = {}) {
    return this.fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(TIME_MS) });
  }
  /** A question that changes nothing there: whatever goes wrong, nothing went out. */
  private async ask(url: string, init: RequestInit, what: string): Promise<{ body: any; headers: Headers }> {
    let r: Response;
    try {
      r = await this.call(url, init);
    } catch {
      throw new Refused(`${what} did not answer. Check your internet connection and try again.`);
    }
    if (!r.ok) throw await refusal(r, what);
    return { body: await r.json().catch(() => ({})), headers: r.headers };
  }

  // ---------- signing in ----------

  signInPage(place: PostPlace, app: App, back: string, state: string, challenge: string) {
    const url = new URL(place === 'x' ? 'https://x.com/i/oauth2/authorize' : 'https://www.linkedin.com/oauth/v2/authorization');
    const q: Record<string, string> = { response_type: 'code', client_id: app.id, redirect_uri: back, state, scope: place === 'x' ? 'tweet.read tweet.write users.read media.write offline.access' : 'openid profile w_member_social' };
    if (place === 'x') Object.assign(q, { code_challenge: challenge, code_challenge_method: 'S256' });
    for (const [k, v] of Object.entries(q)) url.searchParams.set(k, v);
    return url.href;
  }
  async signIn(place: PostPlace, app: App, code: string, back: string, verifier: string, now: number): Promise<Token> {
    if (place === 'x') {
      const { body } = await this.ask('https://api.x.com/2/oauth2/token', form({ grant_type: 'authorization_code', code, redirect_uri: back, client_id: app.id, code_verifier: verifier }), 'X');
      const token = xToken(body, now);
      const me = (await this.ask('https://api.x.com/2/users/me', { headers: { authorization: `Bearer ${token.access}` } }, 'X')).body.data;
      if (!me?.id) throw new Refused('X did not say whose account this is.');
      return { ...token, me: String(me.id), name: me.username ? `@${me.username}` : String(me.name || 'your account') };
    }
    const { body } = await this.ask('https://www.linkedin.com/oauth/v2/accessToken', form({ grant_type: 'authorization_code', code, redirect_uri: back, client_id: app.id, client_secret: app.secret || '' }), 'LinkedIn');
    if (!body.access_token) throw new Refused('LinkedIn gave no sign-in.');
    const me = (await this.ask('https://api.linkedin.com/v2/userinfo', { headers: { authorization: `Bearer ${body.access_token}` } }, 'LinkedIn')).body;
    if (!me?.sub) throw new Refused('LinkedIn did not say whose profile this is. Add the product “Sign In with LinkedIn using OpenID Connect” to your app there.');
    return { access: body.access_token, until: Number(body.expires_in) ? now + Number(body.expires_in) * 1000 : null, me: String(me.sub), name: String(me.name || 'your profile') };
  }
  /** X's sign-ins end after two hours and are renewed without the user. */
  async renew(app: App, old: Token, now: number): Promise<Token> {
    if (!old.refresh) throw new Refused('Sign in to X again.', true);
    const { body } = await this.ask('https://api.x.com/2/oauth2/token', form({ grant_type: 'refresh_token', refresh_token: old.refresh, client_id: app.id }), 'X').catch((e: Refused) => {
      throw /did not answer/.test(e.message) ? e : new Refused('Sign in to X again.', true);
    });
    return { ...old, ...xToken(body, now), refresh: body.refresh_token || old.refresh };
  }

  // ---------- posting ----------

  /** Its address there. Throws `Refused` when it surely did not go out, and anything else when nobody knows. */
  async post(place: PostPlace, token: Token, text: string, picture: Picture | null, key: string): Promise<{ id: string; url: string }> {
    return place === 'x' ? this.onX(token, text, picture, key) : this.onLinkedIn(token, text, picture);
  }
  private async onX(token: Token, text: string, picture: Picture | null, key: string) {
    const headers = { authorization: `Bearer ${token.access}`, 'content-type': 'application/json' };
    let media: string | null = null;
    if (picture) {
      const { body } = await this.ask('https://api.x.com/2/media/upload', { method: 'POST', headers, body: JSON.stringify({ media: picture.bytes.toString('base64'), media_category: 'tweet_image', media_type: picture.mime }) }, 'X');
      media = body.data?.id ? String(body.data.id) : null;
      if (!media) throw new Refused('X did not take the picture.');
    }
    const r = await this.call('https://api.x.com/2/tweets', { method: 'POST', headers: { ...headers, 'idempotency-key': key }, body: JSON.stringify({ text, ...(media ? { media: { media_ids: [media] }, made_with_ai: true } : {}) }) });
    await sent(r, 'X');
    const id = String(((await r.json()) as { data?: { id?: string } }).data?.id || '');
    return { id, url: id ? `https://x.com/i/web/status/${id}` : '' };
  }
  private async onLinkedIn(token: Token, text: string, picture: Picture | null) {
    const headers = { authorization: `Bearer ${token.access}`, 'content-type': 'application/json', 'x-restli-protocol-version': '2.0.0' };
    const author = `urn:li:person:${token.me}`;
    let asset = '';
    if (picture) {
      const { body } = await this.ask('https://api.linkedin.com/v2/assets?action=registerUpload', {
        method: 'POST', headers, body: JSON.stringify({ registerUploadRequest: { recipes: ['urn:li:digitalmediaRecipe:feedshare-image'], owner: author, serviceRelationships: [{ relationshipType: 'OWNER', identifier: 'urn:li:userGeneratedContent' }] } }),
      }, 'LinkedIn');
      const to = String(body.value?.uploadMechanism?.['com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest']?.uploadUrl || '');
      asset = String(body.value?.asset || '');
      // The sign-in goes along, so only to LinkedIn itself.
      if (!asset || !/^https:\/\/([a-z0-9-]+\.)*linkedin\.com\//i.test(to)) throw new Refused('LinkedIn did not take the picture.');
      const up = await this.call(to, { method: 'PUT', headers: { authorization: headers.authorization, 'content-type': picture.mime }, body: new Uint8Array(picture.bytes) }).catch(() => null);
      if (!up?.ok) throw new Refused('LinkedIn did not take the picture.');
    }
    const r = await this.call('https://api.linkedin.com/v2/ugcPosts', {
      method: 'POST', headers,
      body: JSON.stringify({
        author, lifecycleState: 'PUBLISHED',
        specificContent: { 'com.linkedin.ugc.ShareContent': { shareCommentary: { text }, shareMediaCategory: asset ? 'IMAGE' : 'NONE', ...(asset ? { media: [{ status: 'READY', media: asset }] } : {}) } },
        visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' },
      }),
    });
    await sent(r, 'LinkedIn');
    const id = r.headers.get('x-restli-id') || String(((await r.json().catch(() => ({}))) as { id?: string }).id || '');
    return { id, url: id ? `https://www.linkedin.com/feed/update/${id}` : '' };
  }
  /** The user's latest posts on X, to see whether one is there already. LinkedIn does not let an app look. */
  async latest(token: Token): Promise<{ id: string; text: string }[]> {
    const { body } = await this.ask(`https://api.x.com/2/users/${encodeURIComponent(token.me)}/tweets?max_results=5`, { headers: { authorization: `Bearer ${token.access}` } }, 'X');
    return (body.data || []).map((t: { id: string; text: string }) => ({ id: String(t.id), text: String(t.text) }));
  }
}

function xToken(body: any, now: number) {
  if (!body.access_token) throw new Refused('X gave no sign-in.');
  return { access: String(body.access_token), refresh: body.refresh_token ? String(body.refresh_token) : undefined, until: now + (Number(body.expires_in) || 7200) * 1000 };
}
/** A server that broke down may have taken it: only a clear no counts as one. */
async function sent(r: Response, what: string) {
  if (r.ok) return;
  if (r.status >= 500 || r.status === 408) throw new Error(`${what} answered with an error.`);
  throw await refusal(r, what);
}
async function refusal(r: Response, what: string) {
  const body = (await r.json().catch(() => null)) as { detail?: string; message?: string; title?: string; error_description?: string } | null;
  const why = String(body?.detail || body?.message || body?.error_description || body?.title || '').replace(/\s+/g, ' ').slice(0, 200);
  if (r.status === 401) return new Refused(`Your sign-in to ${what} is over. Sign in again.`, true);
  if (r.status === 402) return new Refused(`${what} wants credits for this. Buy some in its developer console, or post it yourself.`);
  if (r.status === 429) return new Refused(`${what} takes no more posts for now. Try again later.`);
  return new Refused(`${what} did not take it${why ? `: ${why}` : ` (${r.status}).`}`);
}
