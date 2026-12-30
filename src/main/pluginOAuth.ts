import { randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { OAuthClientProvider } from '@modelcontextprotocol/client';
import type { PluginSecrets } from './pluginSecrets';

type Stored = { savedAt: number; tokens: Record<string, unknown> };

/**
 * OAuth for remote MCP servers, as MCP authorization defines it (discovery, client registration and
 * PKCE are done by the official SDK). Sign-in happens in your system browser on the service's own
 * page; the result returns to a one-time loopback address on this computer. Tokens and client
 * registrations are kept with Windows DPAPI (PluginSecrets) and never leave main except as the
 * Authorization header of the plugin's own requests.
 */
export class MiloOAuthProvider implements OAuthClientProvider {
  private verifier = '';
  private expectedState = randomBytes(16).toString('hex');
  constructor(
    private pluginId: string,
    private secrets: PluginSecrets,
    private redirect: string | null,
    /** Opens the sign-in page; absent when no interactive sign-in may happen (agent turns, tests of a connection). */
    private open?: (url: URL) => Promise<void>,
  ) {}

  get redirectUrl() {
    return this.redirect || 'http://127.0.0.1/callback';
  }
  get clientMetadata() {
    return {
      client_name: 'Milo',
      redirect_uris: [this.redirectUrl],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    } as never;
  }
  state() {
    return this.expectedState;
  }
  checkState(state: string | null) {
    return state === this.expectedState;
  }
  async clientInformation() {
    const raw = await this.secrets.get(this.pluginId, 'oauth:client');
    if (!raw) return undefined;
    const info = JSON.parse(raw) as { redirect?: string; info: never };
    // A registration made for another loopback address is not reused.
    return this.redirect && info.redirect && info.redirect !== this.redirect ? undefined : info.info;
  }
  async saveClientInformation(info: unknown) {
    await this.secrets.set(this.pluginId, 'oauth:client', JSON.stringify({ redirect: this.redirect, info }));
  }
  async tokens() {
    const raw = await this.secrets.get(this.pluginId, 'oauth:tokens');
    return raw ? ((JSON.parse(raw) as Stored).tokens as never) : undefined;
  }
  async saveTokens(tokens: unknown) {
    await this.secrets.set(this.pluginId, 'oauth:tokens', JSON.stringify({ savedAt: Date.now(), tokens }));
  }
  async redirectToAuthorization(url: URL) {
    if (!this.open) {
      const e = new Error('Sign in to this service from the Plugins page.') as Error & { state: string };
      e.state = 'auth-required';
      throw e;
    }
    await this.open(url);
  }
  saveCodeVerifier(v: string) {
    this.verifier = v;
  }
  codeVerifier() {
    return this.verifier;
  }

  /** Token facts for display (never the token). */
  static async status(secrets: PluginSecrets, pluginId: string) {
    const raw = await secrets.get(pluginId, 'oauth:tokens');
    if (!raw) return { signedIn: false, expiresAt: null as string | null, refreshable: false };
    const s = JSON.parse(raw) as Stored;
    const expiresIn = Number((s.tokens as { expires_in?: number }).expires_in) || 0;
    return { signedIn: true, expiresAt: expiresIn ? new Date(s.savedAt + expiresIn * 1000).toISOString() : null, refreshable: Boolean((s.tokens as { refresh_token?: string }).refresh_token) };
  }
  static async accessToken(secrets: PluginSecrets, pluginId: string) {
    const raw = await secrets.get(pluginId, 'oauth:tokens');
    if (!raw) return null;
    const s = JSON.parse(raw) as Stored;
    return { token: String((s.tokens as { access_token?: string }).access_token || ''), expiresAt: (s.tokens as { expires_in?: number }).expires_in ? s.savedAt + Number((s.tokens as { expires_in?: number }).expires_in) * 1000 : null };
  }
  static async signOut(secrets: PluginSecrets, pluginId: string) {
    await secrets.remove(pluginId, 'oauth:tokens');
    await secrets.remove(pluginId, 'oauth:client');
  }
}

/**
 * A one-time loopback receiver for the sign-in result: 127.0.0.1 only, one request, closed after
 * it or after the timeout. The page it shows contains no data from the request.
 */
export async function loopback(timeoutMs = 5 * 60 * 1000, /** For services where the address is entered beforehand. */ at = 0) {
  let server: Server;
  let settle: (v: URLSearchParams) => void;
  let fail: (e: Error) => void;
  const result = new Promise<URLSearchParams>((resolve, reject) => {
    settle = resolve;
    fail = reject;
  });
  server = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (url.pathname !== '/callback') return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end('<!doctype html><title>Milo</title><p style="font-family:sans-serif">You can close this tab and return to Milo.</p>');
    settle(url.searchParams);
    server.close();
  });
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(at, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const timer = setTimeout(() => {
    fail(new Error('Sign-in was not finished in time.'));
    server.close();
  }, timeoutMs);
  result.finally(() => clearTimeout(timer)).catch(() => {});
  return { redirect: `http://127.0.0.1:${port}/callback`, result, cancel: () => (fail(new Error('Sign-in was cancelled.')), server.close()) };
}
