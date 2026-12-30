import { WebPlugin } from '@capacitor/core';
import type { NewsPlugin, NewsState } from './newsApp';

const KEY = 'milo.news';
/** A browser shows nothing. What would stand among the notifications is kept for tests. */
export class NewsStandIn extends WebPlugin implements NewsPlugin {
  private get now(): NewsState & { shown: { id: string }[] } {
    return { on: false, words: false, allowed: true, kept: '', shown: [], ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  }
  private put(next: object) {
    localStorage.setItem(KEY, JSON.stringify({ ...this.now, ...next }));
  }
  async state() {
    return this.now;
  }
  async set({ on, words }: { on: boolean; words: boolean }) {
    this.put({ on: on && this.now.allowed, words, ...(on ? {} : { kept: '', shown: [] }) });
    return this.now;
  }
  async tell({ kept, show, gone, clear }: Parameters<NewsPlugin['tell']>[0]) {
    this.put({ kept, shown: clear ? [] : [...this.now.shown.filter((n) => !gone.includes(n.id)), ...show] });
  }
}
