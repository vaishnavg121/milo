import type { UtilityProcess } from 'electron';
import type { FileReading } from './types';

/** What the attachments need: reading files, and the words in pictures. */
export type FileReader = {
  read(name: string, data: Buffer): Promise<FileReading | null>;
  words(pictures: Buffer[], until: number): Promise<string[]>;
};

/** Reads in this process: for tests and scripts. */
export const directReader: FileReader = {
  read: async (name, data) => (await import('./read')).readFileContent(name, data),
  words: async (pictures, until) => (await import('./words')).wordsIn(pictures, until),
};

const LIMIT_MS = 3 * 60_000;
const REST_MS = 60_000;

/** Reads in a process of its own that ends when it has nothing to do. One file at a time. */
export class SeparateReader implements FileReader {
  private child: UtilityProcess | null = null;
  private line: Promise<unknown> = Promise.resolve();
  private rest: NodeJS.Timeout | null = null;
  private last = 0;
  constructor(private start: () => UtilityProcess, private limit = LIMIT_MS) {}

  read = (name: string, data: Buffer) => this.next<FileReading | null>({ read: { name, data } }).then((r) => r && {
    ...r,
    pictures: r.pictures.map((p) => ({ ...p, data: Buffer.from(p.data) })),
    ...(r.image ? { image: { ...r.image, data: Buffer.from(r.image.data) } } : {}),
  });
  words = (pictures: Buffer[], until: number) => this.next<string[]>({ words: { pictures, until } });

  private next<T>(job: object): Promise<T> {
    const mine = this.line.then(() => this.run<T>(job));
    this.line = mine.catch(() => {});
    return mine;
  }
  private run<T>(job: object): Promise<T> {
    if (this.rest) clearTimeout(this.rest);
    const child = (this.child ||= this.start());
    const id = ++this.last;
    return new Promise<T>((resolve, reject) => {
      const end = () => {
        clearTimeout(timer);
        child.off('message', heard);
        child.off('exit', gone);
        this.rest = setTimeout(() => this.close(), REST_MS);
        this.rest.unref?.();
      };
      const heard = (m: { id: number; value: T; error?: string }) => {
        if (m.id !== id) return;
        end();
        m.error ? reject(Error(m.error)) : resolve(m.value);
      };
      const gone = () => {
        end();
        this.child = null;
        reject(Error('Milo could not read this file.'));
      };
      const timer = setTimeout(() => {
        end();
        this.close();
        reject(Error('Reading this file took too long.'));
      }, this.limit);
      child.on('message', heard);
      child.on('exit', gone);
      child.postMessage({ id, ...job });
    });
  }
  close() {
    this.child?.kill();
    this.child = null;
  }
}
