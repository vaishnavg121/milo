import { createHash } from 'node:crypto';
import { nameOfService, type TermsNews } from '../shared/freeNotices';
import type { Repository } from './database';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
/**
 * The pages where each service writes its rules. `date`: the page names the day of its last change, and only that day
 * counts. `text`: the page is plain text, so every change of its words counts. Each was read this way on 2026-12-29.
 */
export const TERMS: { service: string; what: TermsNews['what']; url: string; read: 'date' | 'text'; /** The page for people, where that is another one. */ page?: string }[] = [
  { service: 'nvidia', what: 'privacy', url: 'https://www.nvidia.com/en-us/about-nvidia/privacy-policy/', read: 'date' },
  { service: 'zai', what: 'terms', url: 'https://docs.z.ai/legal-agreement/terms-of-use.md', read: 'text', page: 'https://docs.z.ai/legal-agreement/terms-of-use' },
  { service: 'zai', what: 'privacy', url: 'https://docs.z.ai/legal-agreement/privacy-policy.md', read: 'text', page: 'https://docs.z.ai/legal-agreement/privacy-policy' },
  { service: 'openrouter', what: 'terms', url: 'https://openrouter.ai/terms', read: 'date' },
  { service: 'openrouter', what: 'privacy', url: 'https://openrouter.ai/privacy', read: 'date' },
  { service: 'kilo', what: 'terms', url: 'https://kilo.ai/terms', read: 'date' },
  { service: 'kilo', what: 'privacy', url: 'https://kilo.ai/privacy', read: 'date' },
  { service: 'google', what: 'terms', url: 'https://ai.google.dev/gemini-api/terms', read: 'date' },
  { service: 'groq', what: 'terms', url: 'https://console.groq.com/docs/legal/services-agreement', read: 'date' },
  { service: 'groq', what: 'privacy', url: 'https://groq.com/privacy-policy', read: 'date' },
  { service: 'cloudflare-workers-ai', what: 'terms', url: 'https://www.cloudflare.com/service-specific-terms-developer-platform/', read: 'date' },
  { service: 'cloudflare-workers-ai', what: 'privacy', url: 'https://developers.cloudflare.com/workers-ai/platform/data-usage/index.md', read: 'text', page: 'https://developers.cloudflare.com/workers-ai/platform/data-usage/' },
  { service: 'agnes', what: 'terms', url: 'https://agnes-ai.com/doc/terms-of-service', read: 'date' },
  { service: 'freeai', what: 'privacy', url: 'https://www.freeai.com/privacy', read: 'date' },
];
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
const DATE = new RegExp(`(?:last\\s*(?:updated|modified|revised)|effective(?:\\s*date)?)[^a-z0-9]{0,8}(?:on|as of|date)?[^a-z0-9]{0,6}(${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}\\s+${MONTH}\\s+\\d{4}|\\d{4}-\\d{2}-\\d{2})`, 'i');

/** What stays the same as long as the page says the same. Null: this page cannot be read that way now. */
export function markOf(body: string, read: 'date' | 'text'): string | null {
  if (read === 'text') {
    const words = body.replace(/^---\n[\s\S]*?\n---\n/, '').replace(/\s+/g, ' ').trim();
    return words.length < 500 || /^<(?:!doctype|html)/i.test(words) ? null : createHash('sha256').update(words).digest('hex').slice(0, 24);
  }
  const words = body.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');
  const day = DATE.exec(words)?.[1];
  const at = day ? Date.parse(`${day.replace(/(\d)(?:st|nd|rd|th)\b/, '$1').replace('.', '')} UTC`) : NaN;
  return Number.isNaN(at) ? null : new Date(at).toISOString().slice(0, 10);
}

/** Looks once a day whether the services that the user has connected changed their rules. Sends nothing about the user. */
export class TermsWatch {
  constructor(private repo: Pick<Repository, 'setting' | 'saveSetting'>, private deps: { fetch: Fetch; /** The services that the user uses. */ used: () => string[]; tell: (news: TermsNews[]) => void }) {}
  get news() {
    return this.repo.setting<TermsNews[]>('free.termsNews', []);
  }
  read(service?: string) {
    this.repo.saveSetting('free.termsNews', service ? this.news.filter((n) => n.service !== service) : []);
  }
  private async mark(page: (typeof TERMS)[number]) {
    try {
      const r = await this.deps.fetch(page.url, { signal: AbortSignal.timeout(20_000), credentials: 'omit' });
      return r.ok ? markOf((await r.text()).slice(0, 3_000_000), page.read) : null;
    } catch {
      return null;
    }
  }
  async look(now = Date.now()) {
    const used = this.deps.used();
    const marks = this.repo.setting<Record<string, string>>('free.terms', {});
    const fresh: TermsNews[] = [];
    for (const page of TERMS.filter((p) => used.includes(p.service))) {
      const mark = await this.mark(page);
      const before = marks[page.url];
      if (!mark || mark === before) continue;
      // A page can come from a server that is behind: a change counts only when it is there twice.
      if (before && (await this.mark(page)) !== mark) continue;
      // A page that shows an older day than before has not changed its rules.
      if (before && page.read === 'date' && mark < before) continue;
      marks[page.url] = mark;
      if (before) fresh.push({ service: page.service, name: nameOfService(page.service), what: page.what, url: page.page || page.url, at: new Date(now).toISOString() });
    }
    this.repo.saveSetting('free.terms', marks);
    if (!fresh.length) return;
    this.repo.saveSetting('free.termsNews', [...fresh, ...this.news.filter((n) => !fresh.some((f) => f.url === n.url))].slice(0, 20));
    this.deps.tell(fresh);
  }
}
