import type { ToolLaunch } from '../shared/tools';
export class ToolLaunches {
  private pending: ToolLaunch[] = [];
  add(launch: ToolLaunch) {
    if (this.pending.length >= 8) throw Error('Open the pending tools before starting another.');
    this.pending.push(launch);
  }
  take() { return this.pending.shift() || null; }
}
