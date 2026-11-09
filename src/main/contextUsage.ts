import type { SessionMessageInfo } from '@opencode/client';
import type { ContextUsage } from '../shared/agent';

// SessionInfo.tokens is cumulative. Only a completed individual response can be
// used here, and even that is a last-known footprint, not a measurement of drafts.
export function contextUsage(messages: SessionMessageInfo[]): ContextUsage | null {
  const ordered = [...messages].sort((a, b) => b.time.created - a.time.created);
  const latest = ordered.find((m) => m.type === 'assistant' && m.time.completed && m.tokens);
  if (!latest || latest.type !== 'assistant' || !latest.tokens) return null;
  const t = latest.tokens;
  if (
    ![t.input, t.output, t.reasoning, t.cache.read, t.cache.write].every(
      (n) => Number.isFinite(n) && n >= 0,
    )
  )
    return null;
  // These are disjoint token accounting fields in the native TokenUsageInfo.
  const used = t.input + t.output + t.cache.read + t.cache.write;
  if (!used) return null; // Providers sometimes return all-zero unknown counters.
  const compact = ordered.find((m) => m.type === 'compaction');
  const compaction =
    compact?.type === 'compaction'
      ? compact.status === 'completed'
        ? 'completed'
        : compact.status === 'failed'
          ? 'failed'
          : 'started'
      : 'unknown';
  return {
    providerId: latest.model.providerID,
    modelId: latest.model.id,
    messageId: latest.id,
    at: latest.time.completed!,
    input: t.input,
    output: t.output,
    reasoning: t.reasoning,
    cacheRead: t.cache.read,
    cacheWrite: t.cache.write,
    used,
    source: 'last-response',
    compaction,
    stale: ordered.some(
      (m) =>
        m.time.created > latest.time.created &&
        ['user', 'compaction', 'model-switched', 'assistant'].includes(m.type),
    ),
  };
}
