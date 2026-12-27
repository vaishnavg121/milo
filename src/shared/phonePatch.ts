/**
 * What changed between two states, as small as is easy to do: text that grew is only its new end, and in lists whose
 * entries have an `id` only the changed entries travel. The phone may be on a slow connection while an answer is written.
 */
export type Patch =
  | ['=', unknown]
  | ['+', string]
  | ['o', Record<string, Patch>, string[]]
  /** The entries in order: a number is an entry the other side has at that place, with its change if there is one. */
  | ['l', (number | [number, Patch] | { new: unknown })[]];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const keyed = (v: unknown): v is { id: string }[] => Array.isArray(v) && v.length > 0 && v.every((e) => isRecord(e) && typeof e.id === 'string') && new Set(v.map((e) => e.id)).size === v.length;

/** null when nothing changed. Both must be plain JSON. */
export function diff(before: unknown, after: unknown): Patch | null {
  if (before === after) return null;
  if (typeof before === 'string' && typeof after === 'string') return before.length > 20 && after.startsWith(before) ? ['+', after.slice(before.length)] : ['=', after];
  if (keyed(before) && keyed(after)) {
    const at = new Map(before.map((e, i) => [e.id, i]));
    let same = before.length === after.length;
    const list = after.map((e, i) => {
      const was = at.get(e.id);
      if (was === undefined) {
        same = false;
        return { new: e };
      }
      const change = diff(before[was], e);
      if (change || was !== i) same = false;
      return change ? ([was, change] as [number, Patch]) : was;
    });
    return same ? null : ['l', list];
  }
  if (Array.isArray(before) && Array.isArray(after)) return JSON.stringify(before) === JSON.stringify(after) ? null : ['=', after];
  if (isRecord(before) && isRecord(after)) {
    const changed: Record<string, Patch> = {};
    for (const key of Object.keys(after)) {
      const change = Object.hasOwn(before, key) ? diff(before[key], after[key]) : (['=', after[key]] as Patch);
      if (change) changed[key] = change;
    }
    const gone = Object.keys(before).filter((key) => !Object.hasOwn(after, key));
    return gone.length || Object.keys(changed).length ? ['o', changed, gone] : null;
  }
  return ['=', after];
}

/** The state after a change. `before` stays as it is. */
export function patched(before: unknown, patch: Patch): unknown {
  switch (patch[0]) {
    case '=':
      return patch[1];
    case '+':
      return String(before) + patch[1];
    case 'l': {
      const list = before as unknown[];
      return patch[1].map((e) => (typeof e === 'number' ? list[e] : Array.isArray(e) ? patched(list[e[0]], e[1]) : e.new));
    }
    case 'o': {
      const next: Record<string, unknown> = { ...(before as Record<string, unknown>) };
      for (const key of patch[2]) delete next[key];
      for (const [key, change] of Object.entries(patch[1])) next[key] = patched(next[key], change);
      return next;
    }
  }
}
