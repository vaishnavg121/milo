import type { ConnectionIssue } from '../shared/connections';
export function redactConnectionText(value: string) {
  return value
    .replace(/AIza[\w-]+/g, '[redacted]')
    .replace(/(Bearer\s+)[^\s"']+/gi, '$1[redacted]')
    .replace(
      /((?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret)\s*[=:]\s*)[^\s,"'}]+/gi,
      '$1[redacted]',
    )
    .replace(/https?:\/\/[^\s]+/g, (raw) => {
      try {
        const u = new URL(raw);
        u.username = '';
        u.password = '';
        u.search = '';
        u.hash = '';
        return u.href;
      } catch {
        return '[URL]';
      }
    });
}
export function connectionIssue(error: unknown, redact = redactConnectionText): ConnectionIssue {
  const e = (error && typeof error === 'object' ? error : { message: String(error) }) as Record<
    string,
    any
  >;
  const data = e.data && typeof e.data === 'object' ? e.data : {};
  const provider = data.error && typeof data.error === 'object' ? data.error : {};
  const text = redact(
    [e.message, provider.message].filter((v) => typeof v === 'string').join(' · ') ||
      'The native operation failed.',
  ).slice(0, 2000);
  const status = Number(
    e.status ??
      e.statusCode ??
      data.statusCode ??
      provider.code ??
      text.match(/(?:HTTP|Error|status)\s*[:=]?\s*(\d{3})/i)?.[1],
  );
  const headers = e.headers || data.headers || {};
  const headerDelay = headers['retry-after'] ?? headers['Retry-After'];
  const retry =
    data.retryAfterSeconds ??
    e.retryAfterSeconds ??
    (typeof headerDelay === 'string' && /^\d+(?:\.\d+)?$/.test(headerDelay)
      ? Number(headerDelay)
      : undefined);
  const reset = data.resetAt ?? e.resetAt;
  let kind: ConnectionIssue['kind'] = 'unknown';
  if (
    e.code === -32000 ||
    status === 401 ||
    /invalid api key|unauthenticated|authentication required|credential.*(?:expired|revoked)/i.test(
      text,
    )
  )
    kind = 'authentication';
  else if (
    /billing|credit(?:s)? (?:exhausted|depleted)|payment required|insufficient funds/i.test(text) ||
    status === 402
  )
    kind = 'billing';
  else if (
    /quota (?:exceeded|exhausted)|daily (?:limit|quota).*exceed|resource_exhausted.*quota/i.test(
      text,
    )
  )
    kind = 'quota';
  else if (status === 429 || /rate.?limit|too many requests/i.test(text)) kind = 'rate-limit';
  else if (status === 403 || /permission denied|forbidden/i.test(text)) kind = 'permission';
  else if (status === 503 || status === 502 || /unavailable|high demand|overloaded/i.test(text))
    kind = 'unavailable';
  else if (/ECONN|ENOTFOUND|ETIMEDOUT|network|certificate|TLS|fetch failed/i.test(text))
    kind = 'network';
  else if (/process.*(?:exit|crash)|connection.*closed|disconnected|EPIPE/i.test(text))
    kind = 'runtime';
  const titles = {
    authentication: 'Connection needs authentication',
    permission: 'Access was denied',
    'rate-limit': 'Request rate limited',
    quota: 'Provider quota reached',
    billing: 'Billing requires attention',
    unavailable: 'Model temporarily unavailable',
    network: 'Connection interrupted',
    runtime: 'Native runtime disconnected',
    unknown: 'Connection needs attention',
  };
  return {
    kind,
    title: titles[kind],
    message: text,
    status: Number.isInteger(status) && status >= 100 && status < 600 ? status : null,
    retryAfterSeconds:
      typeof retry === 'number' && Number.isFinite(retry) && retry >= 0 ? retry : null,
    resetAt:
      typeof reset === 'string' && Number.isFinite(Date.parse(reset))
        ? new Date(reset).toISOString()
        : null,
  };
}
