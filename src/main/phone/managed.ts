import type { Operation } from '../../shared/contracts';
import { MANAGED } from '../../shared/phoneManaged';

/** These only read. Everything else is something that the other screen has to hear of. */
const READS = /^(auto\.(login|plugin|skill|start)|accounts\.status|agent\.(audit|auth|state)|agents\.version|antigravity\.(detect|state)|app\.(diagnostics|storage)|cliRuntime\.(catalog|offer|state|status|signInLink)|connections\.(current|list)|cuts\.(bring|file|view)|fonts\.(catalog|inspect|library|list)|free\.(look|notices|page|read|room|services|view)|github\.(account|graph)|intel\.state|jev\.(journal|picker|status)|media\.(act|listen|page|view)|memory\.(page|state)|notebook\.(notes|page)|plugins\.(calls|capabilities|catalog|check|dependencies|external|find|forChat|list|logs|look|package|packages|preview|registry)|recipe\.list|runtime\.get|search|skills\.(chat|fetch|find|look|news|search|text|view)|telemetry\.summary|update\.view|vault\.(chat|read|view)|videos\.(file|skill|view)|voice\.view|workspace\.state)$/;
export const changes = (op: string) => MANAGED.has(op) && !READS.test(op);

/** What a phone may ask of an operation that can do more than that. Throws when it may not. */
export function mayManage(op: Operation, input: any) {
  if (op === 'cliRuntime.terminal' && input.purpose !== 'login') throw new Error('The terminal stays on your computer.');
  if (op === 'cliRuntime.login' && !input.cancel) throw new Error('Start this sign-in with its code.');
  if (op === 'cliRuntime.accounts' && !['list', 'add', 'rename', 'default', 'remove'].includes(input.action)) throw new Error('This can only be done on your computer.');
}
/** Bytes have no form of their own in what the two say to each other. */
export const inWords = (value: unknown): unknown => (value instanceof Uint8Array ? { $bytes: Buffer.from(value.buffer, value.byteOffset, value.byteLength).toString('base64') } : value);
