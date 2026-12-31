/** Where Claude Code may send the user to sign in. */
const CLAUDE_HOSTS = new Set(['claude.ai', 'claude.com', 'platform.claude.com', 'console.anthropic.com']);

export function validClaudeLoginUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    return CLAUDE_HOSTS.has(url.hostname) && url.pathname.endsWith('/oauth/authorize') ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * The sign-in link that Claude Code shows in its terminal, whole again after line wraps.
 * It comes as a terminal hyperlink; if Windows drops that, it is the text between "visit:" and the prompt.
 */
export function claudeSignInLink(output: string) {
  const links = [...output.matchAll(/\x1b\]8;[^;\x07\x1b]*;(https:[^\x07\x1b]+)(?:\x07|\x1b\\)/g)].map((m) => m[1]);
  const plain = output.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '').replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '');
  // Only a link that is followed by the prompt is complete.
  const texts = [...plain.matchAll(/(?:visit|Sign in at):\s*(https:[\s\S]*?)\s*Paste code/g)].map((m) => m[1].replace(/\s+/g, ''));
  for (const candidate of [...links.reverse(), ...texts.reverse()]) {
    const url = validClaudeLoginUrl(candidate);
    if (url) return url;
  }
  return null;
}

/** Cursor's own link, which it writes down when it is asked not to open a browser. It works on any device. */
export function cursorSignInLink(output: string) {
  const plain = output.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '').replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '');
  const found = plain.match(/this link:\s*(https:\S+)(?=\s)/)?.[1];
  try {
    const url = new URL(found || '');
    return url.protocol === 'https:' && !url.username && !url.port && /^(www\.)?cursor\.com$/.test(url.hostname) && url.pathname === '/loginDeepControl' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Ask until the CLI has its link. `read` throws when that sign-in has ended. */
export async function waitForLink(read: () => string | null, timeoutMs = 20_000) {
  for (const end = Date.now() + timeoutMs; ; ) {
    const link = read();
    if (link) return link;
    if (Date.now() > end) throw Error('The sign-in link did not arrive. Try again in a moment.');
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}
