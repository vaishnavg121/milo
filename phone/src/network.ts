import { registerPlugin } from '@capacitor/core';
import { useEffect, useState } from 'react';
import { fromBase64url } from '../../src/shared/phone';
import { question } from '../../src/shared/phoneFind';
import { retry, usePlace } from './bridge';

type Now = { /** May reach the own network. Android asks for that since version 17. */ allowed: boolean; mobile: boolean; vpn: boolean };
/** MiloNetwork.java */
export interface NetworkPlugin {
  check(): Promise<Now>;
  allow(): Promise<Now>;
  settings(): Promise<void>;
  /** Asks everyone on this phone's networks, and gives what came back within two seconds. Bytes are base64. */
  find(ask: { port: number; question: string }): Promise<{ answers: { address: string; bytes: string }[] }>;
  probe(at: { addresses: string[] }): Promise<{ reach: 'open' | 'closed' | 'silent' }>;
}
const native = registerPlugin<NetworkPlugin>('MiloNetwork', { web: () => import('./networkStandIn').then((m) => new m.NetworkStandIn()) });

/** What keeps the phone from its computer on the own network. `closed`: the computer answers, Milo there does not. */
export type Trouble = { why: 'permission' | 'mobile' | 'closed' | 'silent' | 'open'; vpn: boolean };
const AGAIN_MS = 8000;

export async function usingMobileData() {
  const { mobile, vpn } = await native.check();
  return mobile && !vpn;
}
/** Android asks before the first connection. */
export async function askForNetwork() {
  if ((await native.check()).allowed) return;
  if ((await native.allow()).allowed) retry();
}
/** The user wants to allow it now. Android may not show its question again. */
export async function allowNetwork() {
  if ((await native.allow()).allowed) retry();
  else await native.settings();
}

const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
/** Where the computer is now, when it is on this network but not where it was. */
export async function findComputer(key: string, near: string[]): Promise<string | null> {
  for (const port of new Set(near.map((a) => Number(a.slice(a.lastIndexOf(':') + 1))))) {
    const { bytes, isAnswer } = question(fromBase64url(key));
    const { answers } = await native.find({ port, question: base64(bytes) });
    const right = answers.find((a) => isAnswer(Uint8Array.from(atob(a.bytes), (c) => c.charCodeAt(0))));
    if (right) return `${right.address}:${port}`;
  }
  return null;
}

async function look(addresses: string[]): Promise<Trouble> {
  const { allowed, mobile, vpn } = await native.check();
  if (!allowed) return { why: 'permission', vpn };
  const { reach } = await native.probe({ addresses });
  // On mobile data the computer can still be there: when this phone is its hotspot.
  return { why: reach === 'silent' && mobile ? 'mobile' : reach, vpn };
}
/** Looks for the reason while the computer does not answer, and again every few seconds, because the user may be fixing it. */
export function useTrouble(): Trouble | null {
  const { host, link } = usePlace();
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  // With a relay the way over the own network is only the faster one.
  const at = link.at === 'away' && host && !host.relay && host.near.length ? host.near.join() : '';
  useEffect(() => {
    setTrouble(null);
    if (!at) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const next = () =>
      void look(at.split(','))
        .then((found) => live && setTrouble(found))
        .catch(() => {})
        .finally(() => live && (timer = setTimeout(next, AGAIN_MS)));
    next();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [at]);
  return trouble;
}
