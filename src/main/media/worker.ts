import type { UtilityProcess } from 'electron';

type Fault = { error: string };
type Says = { failed: (why: string) => string; gone: string; slow: string };

/**
 * A model in a process of its own, for one job after the other: each already uses many cores. The process ends when it
 * has nothing to do for a while, and gives its memory back.
 */
export class Worker<Job extends object, Answer extends { /** This process ends now: the next job needs a new one. */ last?: boolean }> {
  private child: UtilityProcess | null = null;
  private rest: NodeJS.Timeout | null = null;
  private last: Promise<unknown> = Promise.resolve();
  constructor(private fork: () => UtilityProcess, private says: Says, private restMs: number, private limitMs: number) {}

  run(job: Job, signal: AbortSignal): Promise<Answer> {
    const next = this.last.catch(() => {}).then(() => (signal.throwIfAborted(), this.now(job, signal)));
    this.last = next;
    return next;
  }
  private begin() {
    const child = this.fork();
    child.on('exit', () => this.child === child && (this.child = null));
    return child;
  }
  private now(job: Job, signal: AbortSignal): Promise<Answer> {
    if (this.rest) clearTimeout(this.rest);
    const child = (this.child ||= this.begin());
    return new Promise<Answer>((resolve, reject) => {
      const end = (done: () => void, stop = false) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', stopped);
        child.removeListener('message', heard);
        child.removeListener('exit', gone);
        if (stop) this.close();
        else (this.rest = setTimeout(() => this.close(), this.restMs)).unref?.();
        done();
      };
      const heard = (a: Answer | Fault) => ('error' in a ? end(() => reject(Error(this.says.failed(a.error.slice(0, 200)))), true) : (a.last && this.child === child && (this.child = null), end(() => resolve(a))));
      const gone = () => {
        if (this.child === child) this.child = null;
        end(() => reject(Error(this.says.gone)), true);
      };
      const stopped = () => end(() => reject(Error('It was stopped.')), true);
      const timer = setTimeout(() => end(() => reject(Error(this.says.slow)), true), this.limitMs);
      child.on('message', heard);
      child.on('exit', gone);
      signal.addEventListener('abort', stopped);
      child.postMessage(job);
    });
  }
  close() {
    const child = this.child;
    this.child = null;
    child?.kill();
  }
}
