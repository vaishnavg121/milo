import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
type Entry = { at: string; code: 'startup' | 'operation-failed'; operation: string };
// Deliberately structured: no payloads, exceptions, paths or provider log streams.
export class ApplicationLogs {
  private events: Entry[] = [];
  readonly directory: string;
  private file: string;
  constructor(
    data: string,
    private operations: ReadonlySet<string>,
  ) {
    this.directory = path.join(data, 'logs');
    this.file = path.join(this.directory, 'application-events.json');
    try {
      mkdirSync(this.directory, { recursive: true });
      if (statSync(this.file).size < 65536) {
        const old = JSON.parse(readFileSync(this.file, 'utf8'));
        if (Array.isArray(old))
          this.events = old
            .filter(
              (e) =>
                e &&
                typeof e.at === 'string' &&
                Number.isFinite(Date.parse(e.at)) &&
                ['startup', 'operation-failed'].includes(e.code) &&
                (e.operation === 'app.start' || operations.has(e.operation)),
            )
            .slice(-99)
            .map((e) => ({ at: e.at, code: e.code, operation: e.operation }));
      }
    } catch {}
    this.record('startup', 'app.start');
  }
  record(code: Entry['code'], operation: string) {
    if (operation !== 'app.start' && !this.operations.has(operation)) return;
    this.events = [...this.events, { at: new Date().toISOString(), code, operation }].slice(-100);
    try {
      writeFileSync(this.file, JSON.stringify(this.events, null, 2));
    } catch {
      /* Diagnostic I/O must not interrupt application work. */
    }
  }
  snapshot() {
    return this.events.map((e) => ({ ...e }));
  }
}
