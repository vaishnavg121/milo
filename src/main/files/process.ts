/**
 * Reads files that came from anywhere in a process of its own: a broken or hostile one cannot take Milo down, and
 * a very slow one can be ended.
 */
// PDF.js would take this process for a page and look for a browser's parts.
Object.defineProperty(process, 'type', { value: undefined });
import type { FileReading } from './types';

type Job = { id: number; read: { name: string; data: Uint8Array } } | { id: number; words: { pictures: Uint8Array[]; until: number } };
const buffer = (d: Uint8Array) => Buffer.from(d.buffer, d.byteOffset, d.byteLength);
process.parentPort.on('message', async ({ data: job }: { data: Job }) => {
  try {
    const value: FileReading | null | string[] = 'read' in job
      ? await (await import('./read')).readFileContent(job.read.name, buffer(job.read.data))
      : await (await import('./words')).wordsIn(job.words.pictures.map(buffer), job.words.until);
    process.parentPort.postMessage({ id: job.id, value });
  } catch (e) {
    process.parentPort.postMessage({ id: job.id, error: (e as Error).message || 'Milo could not read this file.' });
  }
});
