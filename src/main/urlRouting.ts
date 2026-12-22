import { externalURL } from './policy';
export function browserAddress(value: string) {
  const address = value.trim();
  if (/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(address)) return `http://${address}`;
  if (/^[\w.-]+\.[a-z]{2,}(?::\d+)?(?:\/|$)/i.test(address)) return `https://${address}`;
  return address;
}
export function authenticationURL(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return host === 'accounts.google.com' || host === 'login.microsoftonline.com' || host === 'login.live.com' ||
    (host === 'github.com' && /^\/(login|sessions)(\/|$)/.test(url.pathname)) ||
    ((url.searchParams.has('client_id') || url.searchParams.has('code_challenge')) && /oauth|authorize|login|signin|device/i.test(url.pathname));
}
export function applicationURL(value: string) {
  if (value.length > 2048 || /[\u0000-\u001f\u007f]/.test(value)) throw Error('This address contains unsupported characters.');
  let url: URL;
  try { url = new URL(externalURL(value)); } catch { throw Error('Enter an HTTP or HTTPS address. Credentials and file/application URLs are blocked.'); }
  const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  return { url: url.href, kind: authenticationURL(url) ? 'authentication' as const : url.protocol === 'http:' && !local ? 'insecure' as const : 'ordinary' as const };
}
export function restorableBrowserURL(value: string): string | null {
  try {
    const route = applicationURL(value);
    if (route.kind !== 'ordinary') return null;
    const url = new URL(route.url);
    url.search = ''; url.hash = '';
    return url.href;
  } catch { return null; }
}
