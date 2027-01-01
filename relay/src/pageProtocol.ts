import { digest } from './shareProtocol';

/** A chat that anybody with its link reads in a browser (page.ts). Shared with the desktop app, so nothing of Cloudflare is in here. */
export const PAGE_VERSION = 1;
export const PAGE_ROUTE = /^\/s\/([0-9a-f]{40})(\/data)?$/;
/** Encrypted, with everything in it. */
export const LARGEST_PAGE = 25 * 1024 * 1024;

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
/** The name of a page: only who holds the owner's private key can prove that it is theirs. */
export const pageOf = async (owner: string, salt: string) => hex(await digest(`milo page 1 ${owner} ${salt}`)).slice(0, 40);
/** What the owner signs to put a page there or to take it away. `at` grows each time, so nothing old can be sent again. */
export const pageText = (what: 'put' | 'end', page: string, at: number, body: string) => new TextEncoder().encode(`milo page ${what} 1 ${page} ${at} ${body}`);
export const PAGE_HEADERS = { key: 'x-milo-key', salt: 'x-milo-salt', at: 'x-milo-at', sig: 'x-milo-sig' } as const;
