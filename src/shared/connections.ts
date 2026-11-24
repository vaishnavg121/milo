import type { AcpOption } from './antigravity';
export const LEGACY_CONNECTION = '07200000-0000-4000-8000-000000000001';
export type ConnectionIssue = {
  kind:
    | 'authentication'
    | 'permission'
    | 'rate-limit'
    | 'quota'
    | 'billing'
    | 'unavailable'
    | 'network'
    | 'runtime'
    | 'unknown';
  title: string;
  message: string;
  status: number | null;
  retryAfterSeconds: number | null;
  resetAt: string | null;
};
export type ConnectionProfile = {
  id: string;
  name: string;
  runtime: 'antigravity';
  /**
   * How Milo authorizes this connection with the official ACP server. Both routes are
   * documented by Google for third-party clients. Personal Google sign-in is never used.
   */
  authentication: ConnectionAuthentication;
  credentialVersion?: number;
  removed: boolean;
  createdAt: string;
  defaults: Record<string, string>;
  options: AcpOption[];
  verifiedAt: string | null;
  issue: ConnectionIssue | null;
};
export type ConnectionAuthentication = 'gemini-api-key' | 'oauth-business';
export type ConnectionView = ConnectionProfile & { keyPresent: boolean; isDefault: boolean };
export interface ConnectionOperations {
  'connections.list': { input: undefined; output: ConnectionView[] };
  'connections.add': {
    input: { name: string; authentication?: ConnectionAuthentication };
    output: ConnectionView;
  };
  'connections.saveKey': { input: { id: string; key: string }; output: boolean };
  'connections.update': {
    input: { id: string; name?: string; makeDefault?: boolean; defaults?: Record<string, string> };
    output: ConnectionView;
  };
  'connections.remove': { input: { id: string }; output: boolean };
  'connections.bind': { input: { chatId: string; profileId: string }; output: boolean };
  'connections.current': { input: { chatId: string }; output: string };
}
