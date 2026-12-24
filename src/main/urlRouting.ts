import { externalURL } from './policy';
/** What a new browser tab shows. */
export const BROWSER_HOME = 'https://www.google.com/';
/** What was typed in the address bar: an address, or words to search for. */
export function browserAddress(value: string) {
  const address = value.trim();
  if (!address || (/^[a-z][a-z\d+.-]*:\/\//i.test(address) || /^(?:javascript|data|file|about|blob|mailto|vbscript):/i.test(address))) return address;
  const words = /\s/.test(address);
  // This computer and the local network rarely have a certificate.
  if (!words && /^(?:localhost|\d{1,3}(?:\.\d{1,3}){3}|\[[\da-f:]+\]|[\w-]+(?=:\d))(?::\d{1,5})?(?:[/?#]|$)/i.test(address)) return `http://${address}`;
  // A file name such as app.tsx is a search, although it looks like a host.
  if (!words && /^[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?::\d{1,5})?(?:[/?#]|$)/i.test(address) && !/^[\w.-]+\.(?:jsx?|tsx?|json|css|html?|txt|ya?ml|exe|dll)$/i.test(address)) return `https://${address}`;
  return `https://www.google.com/search?q=${encodeURIComponent(address)}`;
}
export function authenticationURL(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return host === 'accounts.google.com' || host === 'login.microsoftonline.com' || host === 'login.live.com' ||
    (host === 'github.com' && /^\/(login|sessions)(\/|$)/.test(url.pathname)) ||
    ((url.searchParams.has('client_id') || url.searchParams.has('code_challenge')) && /oauth|authorize|login|signin|device/i.test(url.pathname));
}
/** A site's sign-in address, or its own one for "Continue with Google", such as /start_google_sso. */
export function signInWindow(value: string): boolean {
  const url = new URL(value);
  return authenticationURL(url) || /(?:^|[/_.-])(?:sso|o?auth2?|log-?in|sign-?in)(?:[/_.-]|$)/i.test(url.pathname);
}
/**
 * Checks an address and says how to open it. For a link inside Milo, any sign-in page goes to the
 * system browser: it often belongs to an agent's own sign-in. Pages in the browser (`browsing`) may
 * sign in there, to Google too, and may use the long addresses that sign-in and search pages have.
 * Milo gives its real name to every site: Google accepts that, and refuses an app that says it is Chrome.
 * Google also refuses while Chromium's debugging port is open, so its sign-in cannot be tried in the Electron tests.
 */
export function applicationURL(value: string, browsing = false) {
  if (value.length > (browsing ? 32_768 : 2048) || /[\u0000-\u001f\u007f]/.test(value)) throw Error('This address contains unsupported characters.');
  let url: URL;
  try { url = new URL(externalURL(value)); } catch { throw Error('Enter an HTTP or HTTPS address. Credentials and file/application URLs are blocked.'); }
  const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  return { url: url.href, kind: !browsing && authenticationURL(url) ? 'authentication' as const : url.protocol === 'http:' && !local ? 'insecure' as const : 'ordinary' as const };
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
