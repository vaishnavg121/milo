import { randomUUID } from 'node:crypto';
import type { Repository } from './database';
import {
  LEGACY_CONNECTION,
  type ConnectionAuthentication,
  type ConnectionProfile,
  type ConnectionView,
  type ConnectionIssue,
} from '../shared/connections';
import type { AcpOption } from '../shared/antigravity';
export class ConnectionProfiles {
  constructor(
    private repo: Pick<Repository, 'setting' | 'saveSetting'>,
    private keyPresent: (id: string) => boolean,
  ) {}
  private records(): ConnectionProfile[] {
    return (
      this.repo.setting<ConnectionProfile[]>('connections.v1', null as any) || [
        {
          id: LEGACY_CONNECTION,
          name: 'Existing Gemini API connection',
          runtime: 'antigravity',
          authentication: 'gemini-api-key',
          removed: false,
          createdAt: new Date().toISOString(),
          defaults: {},
          options: [],
          verifiedAt: null,
          issue: null,
        },
      ]
    );
  }
  private save(records: ConnectionProfile[]) {
    this.repo.saveSetting('connections.v1', records);
  }
  get(id: string) {
    const p = this.records().find((p) => p.id === id && !p.removed);
    if (!p)
      throw Error(
        'This connection was removed or is unavailable. Its conversations are preserved.',
      );
    return p;
  }
  defaultId() {
    const id = this.repo.setting('connections.default', LEGACY_CONNECTION);
    return (
      this.records().find((p) => p.id === id && !p.removed)?.id ||
      this.records().find((p) => !p.removed)?.id ||
      null
    );
  }
  list(): ConnectionView[] {
    const d = this.defaultId();
    return this.records()
      .filter((p) => !p.removed)
      .map((p) => ({
        ...p,
        authentication: p.authentication || 'gemini-api-key',
        keyPresent: p.authentication === 'oauth-business' ? false : this.keyPresent(p.id),
        isDefault: p.id === d,
      }));
  }
  add(name: string, authentication: ConnectionAuthentication = 'gemini-api-key') {
    if (this.list().length >= 12)
      throw Error('Remove a connection before adding another (maximum twelve).');
    // The official CLI keeps one Google sign-in per Windows user, so one Enterprise connection.
    if (authentication === 'oauth-business') {
      const existing = this.list().find((p) => p.authentication === 'oauth-business');
      if (existing) return existing;
    }
    const p: ConnectionProfile = {
      id: randomUUID(),
      name,
      runtime: 'antigravity',
      authentication,
      removed: false,
      createdAt: new Date().toISOString(),
      defaults: {},
      options: [],
      verifiedAt: null,
      issue: null,
    };
    this.save([...this.records(), p]);
    return this.list().find((v) => v.id === p.id)!;
  }
  update(
    id: string,
    patch: { name?: string; makeDefault?: boolean; defaults?: Record<string, string> },
  ) {
    const p = this.get(id);
    if (patch.defaults)
      for (const [key, value] of Object.entries(patch.defaults))
        if (!p.options.some((o) => o.id === key && o.values.some((v) => v.value === value)))
          throw Error('Refresh this connection and choose an actual native option.');
    this.save(
      this.records().map((r) =>
        r.id === id
          ? {
              ...r,
              ...(patch.name ? { name: patch.name } : {}),
              ...(patch.defaults ? { defaults: patch.defaults } : {}),
            }
          : r,
      ),
    );
    if (patch.makeDefault) this.repo.saveSetting('connections.default', id);
    return this.list().find((p) => p.id === id)!;
  }
  verified(id: string, options: AcpOption[], issue: ConnectionIssue | null = null) {
    this.get(id);
    this.save(
      this.records().map((p) =>
        p.id === id
          ? {
              ...p,
              options: issue ? p.options : options,
              verifiedAt: issue ? p.verifiedAt : new Date().toISOString(),
              issue,
            }
          : p,
      ),
    );
  }
  credentialsChanged(id: string) {
    this.get(id);
    this.save(
      this.records().map((p) =>
        p.id === id
          ? {
              ...p,
              credentialVersion: (p.credentialVersion || 0) + 1,
              verifiedAt: null,
              issue: null,
              options: [],
            }
          : p,
      ),
    );
  }
  remove(id: string) {
    this.get(id);
    this.save(
      this.records().map((p) =>
        p.id === id ? { ...p, removed: true, options: [], issue: null } : p,
      ),
    );
    if (this.repo.setting('connections.default', LEGACY_CONNECTION) === id)
      this.repo.saveSetting('connections.default', this.defaultId());
    return true;
  }
}
