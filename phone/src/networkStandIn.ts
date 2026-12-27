import { WebPlugin } from '@capacitor/core';
import type { NetworkPlugin } from './network';

/** A browser may always reach the own network. Tests say what is in the way. */
export class NetworkStandIn extends WebPlugin implements NetworkPlugin {
  private get test() {
    return { allowed: true, mobile: false, vpn: false, reach: 'silent' as const, ...JSON.parse(localStorage.getItem('milo.network') || '{}') };
  }
  async check() {
    return this.test;
  }
  async allow() {
    return this.test;
  }
  async settings() {
    localStorage.setItem('milo.network', JSON.stringify({ ...this.test, allowed: true }));
  }
  /** Tests may bring something that can speak UDP. */
  async find(ask: { port: number; question: string }) {
    return { answers: (await (window as { miloFind?: (a: typeof ask) => Promise<{ address: string; bytes: string }[]> }).miloFind?.(ask)) || [] };
  }
  async probe() {
    return this.test;
  }
}
