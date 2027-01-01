import { execFile } from 'node:child_process';
import { totalmem } from 'node:os';
import path from 'node:path';
import type { MediaPart } from '../../shared/media';

export type Card = { name: string; /** Bytes of the card's own memory. */ memory: number };

const GB = 1024 ** 3;
const DISPLAY = 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}';
/** From what `reg query` says: each card has a key of its own. */
export function largestCard(names: string, memories: string): Card | null {
  const by = (said: string, value: RegExp) => new Map([...said.matchAll(/^HKEY_[^\r\n]*\\(\d{4})\r?\n((?:[ \t]+[^\r\n]*\r?\n?)+)/gm)].flatMap((m) => (value.exec(m[2]) ? [[m[1], value.exec(m[2])![1].trim()] as const] : [])));
  const name = by(names, /DriverDesc\s+REG_SZ\s+([^\r\n]+)/);
  const all = [...by(memories, /qwMemorySize\s+REG_QWORD\s+(0x[0-9a-f]+)/i)].map(([key, size]) => ({ name: name.get(key) || 'Your graphics card', memory: Number(size) }));
  return all.sort((a, b) => b.memory - a.memory)[0] || null;
}
/** The graphics card with the most memory of its own, as Windows knows it. No program of its maker is needed. */
export async function findCard(): Promise<Card | null> {
  const ask = (value: string) =>
    new Promise<string>((resolve) => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'), ['query', DISPLAY, '/s', '/v', value], { windowsHide: true, timeout: 8000 }, (_e, said) => resolve(String(said || ''))));
  return largestCard(await ask('DriverDesc'), await ask('HardwareInformation.qwMemorySize'));
}

/** What the models need, with a little room: a card of “8 GB” often reports slightly less. */
const NEEDS: Partial<Record<MediaPart, { card: number; memory: number }>> = { moods: { card: 4, memory: 8 }, drawing: { card: 4, memory: 8 }, anime: { card: 4, memory: 8 }, video: { card: 8, memory: 16 } };
/** Why this computer cannot do it, or nothing. */
export function tooSmall(part: MediaPart, card: Card | null, memory = totalmem()): string {
  const need = NEEDS[part];
  if (!need) return '';
  if (!card || card.memory < GB) return `This needs a graphics card with at least ${need.card} GB of its own memory. Milo found none on this computer.`;
  if (card.memory < (need.card - 0.5) * GB) return `Your graphics card is too small for this. ${card.name} has ${Math.round(card.memory / GB)} GB, and this needs ${need.card} GB.`;
  if (memory < (need.memory - 1) * GB) return `This needs ${need.memory} GB of memory in the computer. Yours has ${Math.round(memory / GB)} GB.`;
  return '';
}
