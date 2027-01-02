import { NoReel, reelCode, type Manners } from './reels';

/**
 * Reads one public post the way a visitor without an account sees it: through the page that a site makes for showing a
 * post elsewhere, or its official interface. No sign-in, no cookies, no detour over somebody else's server. When a site
 * says no, it is left alone. The idea of one reader that knows the public door of each site is from read-post-mcp by
 * sandeep231004 (MIT).
 */
export type Seen = {
  author: string;
  text: string;
  /** 2026-12-23, or what the page says, such as “3w”. */
  date: string;
  numbers: Record<string, number | string>;
  pictures: string[];
  /** Addresses of films. They end after a while. */
  films: string[];
  /** The site shows only the beginning of the text. */
  cut?: boolean;
  /** What the site says instead of the post. */
  gone?: boolean;
  /** What is missing here, for the reader of the answer. */
  missing?: string;
};
export type Site = 'X' | 'LinkedIn' | 'Instagram' | 'Threads' | 'Facebook' | 'YouTube' | 'TikTok' | 'Bluesky' | 'Mastodon' | 'Vimeo' | 'Pinterest' | 'Tumblr' | 'web';
/** `page`: opened unseen, and `script` reads it once the post is there. `json`: an official interface. */
export type Way = { site: Site; /** The address for the answer. */ url: string } & ({ page: string; script: string } | { json: string; take: (j: any) => Seen } | { door: string; at: (body: string) => string | null; script: string });
export class NoPost extends NoReel {}

const day = (x: unknown) => { const t = typeof x === 'number' ? x * 1000 : Date.parse(String(x ?? '')); return Number.isFinite(t) && t > 0 ? new Date(t).toISOString().slice(0, 10) : ''; };
const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const str = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
/** Words of a small piece of HTML from an official interface. */
export const words = (html: unknown) =>
  str(html).replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);|&#x([\da-f]+);/gi, (_m, d, h) => { const n = d ? Number(d) : parseInt(h, 16); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; })
    .replace(/&(nbsp|lt|gt|quot|apos|mdash|ndash|hellip);/g, (_m, n) => ({ nbsp: ' ', lt: '<', gt: '>', quot: '"', apos: "'", mdash: '—', ndash: '–', hellip: '…' })[n as 'lt']).replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();

// ---------- what is read in the page of each site. Each one answers null until the post is there.

const START = `const q = (s, e = document) => e.querySelector(s), all = (s, e = document) => [...e.querySelectorAll(s)], say = (e) => (e?.innerText || '').trim();
const big = (s = 'img') => [...new Set(all(s).filter((i) => i.naturalWidth >= 300).map((i) => i.currentSrc || i.src))];
const num = (t) => { const m = /([\\d.,]+)\\s*([KMB])?/i.exec(t || ''); return m ? (m[2] ? m[0].trim() : Number(m[1].replace(/[.,]/g, ''))) : undefined; };
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));`;
const script = (body: string) => `(() => { ${START}\n${body} })()`;

const X = script(`const t = q('article'); if (!t) return /(not found|unavailable|doesn.t exist|deleted|protected)/i.test(say(document.body)) ? { gone: true } : null;
const words = q('[data-testid=tweetText]', t), media = all('video', t).map((v) => v.poster).filter(Boolean), shots = big('article img[src*="/media/"], article img[src*="video_thumb"]');
if (!words && !shots.length && !media.length) return null;
const copy = words?.cloneNode(true); all('[data-testid=tweet-text-show-more-link]', copy || document.createElement('a')).forEach((e) => e.remove()); all('img[alt]', copy || document.createElement('a')).forEach((e) => e.replaceWith(e.alt));
const line = say(t), who = /^(.+)\\n(@\\w+)/.exec(line);
const likes = all('a, [role=link]', t).map((e) => /^([\\d.,]+)([KMB])? likes?/i.exec(e.getAttribute('aria-label') || '')).find(Boolean) || /\\n([\\d.,]+[KMB]?)\\nReply/i.exec(line);
return { author: who ? who[1] + ' ' + who[2] : '', text: (copy?.textContent || '').trim() + (q('[data-testid=tweet-text-show-more-link]', t) ? '…' : ''), date: q('time', t)?.dateTime || '', numbers: clean({ likes: num(likes?.[1] + (likes?.[2] || '')), replies: num(/Read ([\\d.,]+[KMB]?) repl/i.exec(line)?.[1]) }), pictures: [...new Set([...shots, ...media])], films: [], cut: Boolean(q('[data-testid=tweet-text-show-more-link]', t)), missing: all('video', t).length ? 'It has a film. X does not hand out the film itself, only a still.' : '' };`);

const LINKEDIN = script(`const box = q('[data-test-id="main-feed-activity-embed-card__commentary"], .attributed-text-segment-list__content');
const films = all('video[data-sources]').map((v) => { try { return JSON.parse(v.dataset.sources).filter((s) => /mp4/.test(s.type)).sort((a, b) => (b['data-bitrate'] || 0) - (a['data-bitrate'] || 0))[0]?.src; } catch { return ''; } }).filter(Boolean);
const pictures = big();
if (!box && !films.length && !pictures.length) return /(no longer available|can.t be displayed|not found|unavailable)/i.test(say(document.body)) ? { gone: true } : null;
const who = all('a').find((a) => /\\/(in|company|school|showcase)\\//.test(a.href) && say(a));
return { author: say(who), text: box ? box.textContent.trim() : '', date: '', numbers: clean({ reactions: num(q('[data-num-reactions]')?.dataset.numReactions), comments: num(q('[data-num-comments]')?.dataset.numComments) }), pictures, films };`);

const INSTAGRAM = script(`const caption = q('.Caption'), shot = q('.EmbeddedMediaImage, video');
if (!caption && !shot) return /(may be broken|may have been removed|isn.t available)/i.test(say(document.body)) ? { gone: true } : null;
let media = null;
for (const s of all('script')) { const m = /"contextJSON":("(?:[^"\\\\]|\\\\.)*")/.exec(s.textContent); if (m) try { const j = JSON.parse(JSON.parse(m[1])); media = j.context?.media || j.gql_data?.shortcode_media || j.gql_data?.xdt_shortcode_media || null; } catch {} }
const parts = media ? (media.edge_sidecar_to_children?.edges || []).map((e) => e.node) : [], each = parts.length ? parts : media ? [media] : [];
const copy = caption?.cloneNode(true); all('.CaptionUsername, .CaptionComments', copy || document.createElement('a')).forEach((e) => e.remove()); all('br', copy || document.createElement('a')).forEach((e) => e.replaceWith('\\n'));
const films = each.map((n) => n.video_url).filter(Boolean), playing = all('video').map((v) => v.src).filter((s) => /^https:/.test(s));
const likes = /([\\d.,]+[KMB]?) likes?/i.exec(say(q('.SocialProof')))?.[1];
return { author: '@' + (media?.owner?.username || say(q('.CaptionUsername, .UsernameText')) || ''), text: (copy?.textContent || '').trim(), date: '', numbers: clean({ likes: num(likes), comments: num(/([\\d.,]+[KMB]?) comment/i.exec(say(q('.CaptionComments')))?.[1]) }), pictures: each.length && each[0].display_url ? each.map((n) => n.display_url) : big('.EmbeddedMediaImage, .Embed img'), films: films.length ? films : playing, missing: (media?.is_video || each.some((n) => n.is_video)) && !films.length && !playing.length ? 'It has a film, and its address is not in the page.' : '' };`);

const THREADS = script(`const box = all('.BodyTextContainer'); const pictures = big().filter((s) => !/s150x150/.test(s)), films = all('video').map((v) => v.src || q('source', v)?.src).filter((s) => /^https:/.test(s || ''));
if (!box.length && !pictures.length && !films.length) return /(not available|isn.t available|unavailable|removed)/i.test(say(document.body)) ? { gone: true } : null;
const rest = say(document.body), when = /^\\d{1,2}:\\d\\d.*?·\\s*(\\d{1,2} \\w+ \\d{4}|\\w+ \\d{1,2}, \\d{4})\\s*$/m.exec(rest), after = when ? rest.slice(when.index + when[0].length).trim().split(/\\s+/) : [];
const long = all('span[style*=line-clamp]').map(say).filter((t) => t.length > 200 && !box.some((b) => say(b).includes(t)));
return { author: '@' + (q('a[href*="/@"]')?.href.match(/\\/@([\\w.]+)/)?.[1] || ''), text: [...box.map(say), ...long].join('\\n\\n'), date: when ? when[1] + ' UTC' : '', numbers: clean({ likes: num(after[0]), replies: num(after[1]), reposts: num(after[2]) }), cut: /\\nRead more\\n/.test(rest), pictures, films };`);

const FACEBOOK = script(`const box = q('[data-testid=post_message]'), pictures = big();
if (!box && !pictures.length) return /(no longer available|isn.t available|unavailable|removed|log in)/i.test(say(document.body)) ? { gone: true } : null;
const copy = box?.cloneNode(true); all('.text_exposed_hide', copy || document.createElement('a')).forEach((e) => e.remove()); all('br', copy || document.createElement('a')).forEach((e) => e.replaceWith('\\n')); all('p', copy || document.createElement('a')).forEach((e) => e.append('\\n\\n'));
const counts = all('.embeddedLikeButton, ._29bd').map(say).filter((t) => /\\d/.test(t));
return { author: say(q('._2_79, ._50f4')), text: (copy?.textContent || '').trim(), date: Number(q('abbr[data-utime]')?.dataset.utime) || '', numbers: clean({ reactions: num(counts[0]), comments: num(counts[1]), shares: num(counts[2]) }), pictures, films: [], missing: q('video') ? 'It has a film that Facebook does not hand out.' : '' };`);

const TUMBLR = script(`const pictures = big(), box = all('article p, article h1, article h2, article li, .post-content p');
if (!box.length && !pictures.length) return null;
return { author: say(q('.post-info-tumblelog, header a, .tumblelog-name, a[href*="tumblr.com"]')), text: [...new Set(box.map(say))].join('\\n'), date: q('time')?.dateTime || '', numbers: clean({ notes: num(/([\\d.,]+[KMB]?) notes?/i.exec(say(document.body))?.[1]) }), pictures, films: all('video').map((v) => v.src || q('source', v)?.src).filter((s) => /^https:/.test(s || '')) };`);

// ---------- which way for which address

/** The time that stands in the number of a post on LinkedIn, and in the short name of one on Instagram. */
const linkedinDay = (id: string) => day(Number(BigInt(id) >> 22n) / 1000);
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const instagramDay = (code: string) => (code.length === 11 ? day(Number(([...code].reduce((n, c) => n * 64n + BigInt(LETTERS.indexOf(c)), 0n) >> 23n) + 1314220021721n) / 1000) : '');
const oembed = (from: string, url: string) => `${from}${from.includes('?') ? '&' : '?'}url=${encodeURIComponent(url)}`;

/** How a link is read. Nothing but the site's own name for the post reaches the address, except for ordinary pages. */
export function wayOf(link: string): Way | null {
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(link.trim()) ? link.trim() : `https://${link.trim()}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(?:www|m|mobile)\./, ''), p = u.pathname;
  let m: RegExpExecArray | null;
  if (/^(?:x|twitter)\.com$/.test(host) && (m = /^\/(?:([A-Za-z0-9_]{1,15})|i(?:\/web)?)\/status\/(\d{5,20})(?:\/|$)/.exec(p)))
    return { site: 'X', url: `https://x.com/${m[1] || 'i'}/status/${m[2]}`, page: `https://platform.twitter.com/embed/Tweet.html?id=${m[2]}&dnt=true&lang=en`, script: X };
  if (/(?:^|\.)linkedin\.com$/.test(host) && ((m = /(activity|ugcPost|share)[-:](\d{15,20})/.exec(decodeURIComponent(p))) !== null))
    return { site: 'LinkedIn', url: `https://www.linkedin.com/feed/update/urn:li:${m[1]}:${m[2]}/`, page: `https://www.linkedin.com/embed/feed/update/urn:li:${m[1]}:${m[2]}`, script: LINKEDIN };
  if (host === 'instagram.com') {
    const code = reelCode(u.href);
    return code ? { site: 'Instagram', url: `https://www.instagram.com/p/${code}/`, page: `https://www.instagram.com/p/${code}/embed/captioned/`, script: INSTAGRAM } : null;
  }
  if (/^threads\.(?:com|net)$/.test(host) && (m = /^\/(@[\w.]{1,40})\/post\/([\w-]{5,20})/.exec(p))) return { site: 'Threads', url: `https://www.threads.com/${m[1]}/post/${m[2]}`, page: `https://www.threads.com/${m[1]}/post/${m[2]}/embed`, script: THREADS };
  if (host === 'facebook.com' && (/^\/[^/]+\/(?:posts|videos|photos)\/[^/]+/.test(p) || /^\/(?:permalink|photo|story)\.php$/.test(p) || /^\/(?:watch|reel|photo)\b/.test(p))) {
    const keep = new URLSearchParams([...u.searchParams].filter(([k]) => /^(?:v|id|fbid|story_fbid)$/.test(k))), own = `https://www.facebook.com${p}${String(keep) && `?${keep}`}`;
    return { site: 'Facebook', url: own, page: `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(own)}&show_text=true&width=500`, script: FACEBOOK };
  }
  if ((host === 'youtu.be' && (m = /^\/([\w-]{11})/.exec(p))) || (/^(?:music\.)?youtube\.com$/.test(host) && (m = /^\/(?:shorts|live|embed)\/([\w-]{11})/.exec(p) || (p === '/watch' ? /^([\w-]{11})$/.exec(u.searchParams.get('v') || '') : null)))) {
    const own = `https://www.youtube.com/watch?v=${m[1]}`;
    return { site: 'YouTube', url: own, json: oembed('https://www.youtube.com/oembed?format=json', own), take: (j) => ({ ...simple(j), missing: '' }) };
  }
  if (host === 'tiktok.com' && (m = /^\/(@[\w.]{1,40})\/(?:video|photo)\/(\d{10,25})/.exec(p))) {
    const own = `https://www.tiktok.com/${m[1]}/video/${m[2]}`;
    return { site: 'TikTok', url: own, json: oembed('https://www.tiktok.com/oembed', own), take: (j) => ({ ...simple(j), author: [str(j.author_name), m![1]].filter(Boolean).join(' '), missing: 'TikTok tells only the words below the film and a still, not what is said in it.' }) };
  }
  if (host === 'vimeo.com' && (m = /^\/(?:[\w/]*\/)?(\d{5,12})(?:\/|$)/.exec(p))) return { site: 'Vimeo', url: `https://vimeo.com/${m[1]}`, json: oembed('https://vimeo.com/api/oembed.json', `https://vimeo.com/${m[1]}`), take: (j) => ({ ...simple(j), text: [str(j.title), str(j.description)].filter(Boolean).join('\n\n'), date: day(str(j.upload_date).replace(' ', 'T')), numbers: (typeof j.duration === 'number' ? { seconds: j.duration } : {}) as Seen['numbers'] }) };
  if (/^(?:[a-z]{2}\.)?pinterest\.(?:com|[a-z]{2}|co\.uk)$/.test(host) && (m = /^\/pin\/(?:[\w-]*--)?(\d{5,25})/.exec(p))) return { site: 'Pinterest', url: `https://www.pinterest.com/pin/${m[1]}/`, json: oembed('https://www.pinterest.com/oembed.json', `https://www.pinterest.com/pin/${m[1]}/`), take: simple };
  if (host === 'bsky.app' && (m = /^\/profile\/([\w.:-]{3,100})\/post\/([a-z0-9]{8,20})/.exec(p)))
    return { site: 'Bluesky', url: `https://bsky.app/profile/${m[1]}/post/${m[2]}`, json: `https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?depth=1&parentHeight=0&uri=${encodeURIComponent(`at://${m[1]}/app.bsky.feed.post/${m[2]}`)}`, take: bluesky };
  if ((m = /^\/@[\w.-]{1,40}(?:@[\w.-]+)?\/(\d{15,20})$/.exec(p))) return { site: 'Mastodon', url: `https://${u.host}${p}`, json: `https://${u.host}/api/v1/statuses/${m[1]}`, take: mastodon };
  if (/(?:^|\.)tumblr\.com$/.test(host) && /\/\d{10,20}(?:\/|$)/.test(p))
    return { site: 'Tumblr', url: `https://${u.host}${p}`, door: oembed('https://www.tumblr.com/oembed/1.0', `https://${u.host}${p}`), script: TUMBLR, at: (body) => /https:\\?\/\\?\/embed\.tumblr\.com\\?\/embed\\?\/post\\?\/[\w:%.~-]+\\?\/\d+(?:\\?\/v2)?/.exec(body)?.[0].replaceAll('\\', '') ?? null };
  return null;
}
const simple = (j: any): Seen => ({ author: str(j.author_name), text: str(j.title), date: '', numbers: {}, pictures: [str(j.thumbnail_url)].filter((s) => s.startsWith('https:')), films: [] });
function bluesky(j: any): Seen {
  const post = j.thread?.post, e = post?.embed?.media || post?.embed;
  if (!post) return { author: '', text: '', date: '', numbers: {}, pictures: [], films: [], gone: true };
  const replies = list(j.thread.replies).slice(0, 8).map((r) => r.post).filter(Boolean).map((r: any) => `@${str(r.author?.handle)}: ${str(r.record?.text)}`);
  return { author: [str(post.author?.displayName), `@${str(post.author?.handle)}`].filter(Boolean).join(' '), text: [str(post.record?.text), replies.length && `Some replies:\n${replies.join('\n')}`].filter(Boolean).join('\n\n'), date: day(post.record?.createdAt), numbers: { likes: post.likeCount ?? 0, reposts: post.repostCount ?? 0, replies: post.replyCount ?? 0 }, pictures: [...list(e?.images).map((i) => str(i.fullsize)), str(e?.thumbnail)].filter(Boolean), films: [] };
}
function mastodon(j: any): Seen {
  const files = list(j.media_attachments);
  return { author: [str(j.account?.display_name), `@${str(j.account?.acct)}`].filter(Boolean).join(' '), text: words(j.content), date: day(j.created_at), numbers: { likes: j.favourites_count ?? 0, boosts: j.reblogs_count ?? 0, replies: j.replies_count ?? 0 }, pictures: files.filter((f) => f.type === 'image').map((f) => str(f.url)), films: files.filter((f) => /^(video|gifv)$/.test(f.type)).map((f) => str(f.url)) };
}
/** Places that only people who are signed in can see. Milo says so instead of trying. */
export function closed(link: string): string | null {
  const u = URL.canParse(link) ? new URL(link) : null, host = u?.hostname.toLowerCase().replace(/^(?:www|m|mobile|old)\./, '') || '', p = u?.pathname || '';
  const only = (what: string) => `${what} only to people who are signed in, and Milo never signs in. Ask the user to paste the text or a screenshot.`;
  if (/(?:^|\.)linkedin\.com$/.test(host) && !/^\/pulse\//.test(p)) return only('LinkedIn shows profiles, companies and its search');
  if (host === 'instagram.com') return only('Instagram shows profiles, lists and stories');
  if (/^(?:x|twitter)\.com$/.test(host)) return only('X shows profiles, lists and its search');
  if (host === 'facebook.com' || /^threads\.(?:com|net)$/.test(host)) return only('This site shows that page');
  if (/(?:^|\.)reddit\.com$|^redd\.it$/.test(host)) return only('Reddit shows its posts to programs');
  return null;
}

export type Doors = {
  /** Opens an address unseen, without any sign-in, and runs the script until it answers. */
  /** What YouTube itself wrote down of a film, when the reader for it is there. */
  film?: (id: string, signal: AbortSignal) => Promise<Partial<Seen> | null>;
  page: (address: string, script: string, signal: AbortSignal) => Promise<{ status: number; at: string; found: Partial<Seen> | null }>;
  /** An ordinary page: its article. */
  article: (address: string, signal: AbortSignal) => Promise<{ status: number; at: string; found: Partial<Seen> | null }>;
  get: (address: string, signal: AbortSignal) => Promise<{ status: number; body: string }>;
};
export type Post = Seen & { site: Site; url: string };

/** One after the other, slowly, and no more for an hour after a site said no twice. */
export class Posts {
  private stop = new AbortController();
  private manners = new Map<string, Manners>();
  constructor(private doors: Doors, /** Instagram has one count, whichever way it is asked. */ private make: (site: string) => Manners) {}

  async read(link: string, signal: AbortSignal): Promise<Post> {
    const way = wayOf(link), stop = AbortSignal.any([signal, this.stop.signal]);
    if (!way) {
      const why = closed(link);
      if (why) throw new NoPost(why);
    }
    const site = way?.site ?? 'web', url = way?.url ?? link;
    // One ordinary page that says no is no reason to leave all the others alone.
    const key = way ? site : URL.canParse(link) ? new URL(link).hostname : link;
    if (!this.manners.has(key)) this.manners.set(key, this.make(site));
    const m = this.manners.get(key)!;
    return m.turn(stop, async () => {
      const name = site === 'web' ? 'This page' : site;
      let found: Partial<Seen> | null, status = 200, at = '';
      const shut = (e: unknown) => { stop.throwIfAborted(); console.warn('Milo post:', (e as Error).message); return new NoPost(`${name} did not answer.${site === 'TikTok' ? ' In some countries, such as India, TikTok is blocked.' : ''} Ask the user to paste the text or a screenshot.`); };
      if (way && 'door' in way) {
        // The official interface tells where the page for showing the post is.
        const got = await this.doors.get(way.door, stop).catch((e) => { throw shut(e); }), page = got.status === 200 ? way.at(got.body) : null;
        if (!page) status = got.status === 200 ? 404 : got.status, found = null;
        else ({ status, at, found } = await this.doors.page(page, way.script, stop).catch((e) => { throw shut(e); }));
      } else if (way && 'json' in way) {
        const got = await this.doors.get(way.json, stop).catch((e) => { throw shut(e); });
        status = got.status;
        try { found = status === 200 ? way.take(JSON.parse(got.body)) : null; } catch { found = null; }
      } else ({ status, at, found } = way ? await this.doors.page(way.page, way.script, stop).catch((e) => { throw shut(e); }) : await this.doors.article(link, stop).catch((e) => { throw shut(e); }));
      if ([401, 403, 429, 999].includes(status) || /\/(?:accounts\/)?(?:login|authwall|checkpoint)\b/.test(at)) {
        m.refused();
        throw new NoPost(`${name} did not want to show this without an account, or it wants to be asked less often. Milo never signs in. Ask the user to paste the text or a screenshot.`);
      }
      if (status === 404 || status === 410 || found?.gone) throw new NoPost(site === 'web' ? 'There is no such page.' : `${name} shows this post only to people who are signed in, or it was deleted. Milo never signs in. Ask the user to paste the text or a screenshot.`);
      if (!found || !(str(found.text) || found.pictures?.length || found.films?.length)) throw new NoPost(`${name} could not be read. Ask the user to paste the text or a screenshot.`);
      if (site === 'YouTube') {
        const more = await this.doors.film?.(url.slice(-11), stop).catch(() => (stop.throwIfAborted(), null));
        if (more) found = { ...found, ...more, text: [found.text, more.text].filter(Boolean).join('\n\n') };
        else found.missing = `Only the title and the channel: ${this.doors.film ? 'YouTube did not hand out more.' : ''} With “Public reels and YouTube” in Settings > AI & Agents, Milo can also read what is said in it.`.replace(':  ', ': ');
      }
      m.fine();
      const https = (a: unknown) => [...new Set(list(a).map(String).filter((s) => s.startsWith('https://')))];
      const own = site === 'LinkedIn' ? linkedinDay(/(\d{15,20})/.exec(url)![1]) : site === 'Instagram' ? instagramDay(reelCode(url)!) : '';
      return {
        site, url, author: str(found.author).replace(/^@$/, '').slice(0, 160), text: str(found.text).slice(0, 60_000), date: own || day(found.date) || str(found.date).slice(0, 40),
        numbers: Object.fromEntries(Object.entries(found.numbers || {}).slice(0, 6).map(([k, v]) => [k.slice(0, 20), typeof v === 'number' ? v : String(v).slice(0, 12)])),
        pictures: https(found.pictures).slice(0, 10), films: https(found.films).slice(0, 4), cut: Boolean(found.cut) || (site === 'X' && /…$/.test(str(found.text))), missing: str(found.missing).slice(0, 200),
      };
    });
  }
  close() {
    this.stop.abort();
    this.stop = new AbortController();
  }
}
/** What an agent is told about it. */
export const toldPost = (p: Post, film: string, pictures: number) =>
  [
    `${p.site === 'web' ? 'A public page' : `A public post on ${p.site}`}: ${p.url}`,
    [p.author && `By ${p.author}`, p.date && `from ${p.date}`, ...Object.entries(p.numbers).map(([k, v]) => `${typeof v === 'number' ? v.toLocaleString('en') : v} ${k}`)].filter(Boolean).join(', '),
    p.text ? `What stands there:\n${p.text}` : 'It has no words.',
    p.cut && `${p.site} shows only the beginning of this text here. Say so if it matters.`,
    film,
    p.missing,
    p.pictures.length > pictures && `${p.pictures.length - pictures} more of its ${p.pictures.length} pictures are not shown here.`,
  ].filter(Boolean).join('\n\n');
