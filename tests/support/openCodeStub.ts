import type { ElectronApplication } from '@playwright/test';

/**
 * A stand-in OpenCode in the main process (no OpenCode on the test machine): the real renderer,
 * IPC validation and navigation, with agent.* answered from a mutable fixture.
 */
export async function stubOpenCode(app: ElectronApplication, root: string, initial: { installed: boolean | null; phase: string }) {
  await app.evaluate(({ ipcMain, dialog }, [folder, initial]) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
    const model = (id: string, providerId: string, auth: string) => ({
      id, apiModelId: id, providerId, name: `${providerId} ${id}`, inProject: true, enabled: true, auth, readiness: auth === 'configured' ? 'CONFIGURED' : 'AUTH_REQUIRED',
      connected: auth === 'configured', variants: [], contextLimit: null, inputCost: null, outputCost: null, verification: null, error: '', favorite: false, recentAt: null, source: 'fixture',
      capabilities: { tools: true, input: ['text'], output: ['text'] },
    });
    const providers: any[] = [
      { id: 'opencode', name: 'OpenCode Zen', integrationId: 'opencode', inProject: true, enabled: true, connected: true, auth: 'configured', methods: [{ id: null, type: 'key', label: 'API key' }], profiles: [] },
      { id: 'nvidia', name: 'NVIDIA', integrationId: 'nvidia', inProject: true, enabled: true, connected: false, auth: 'required', methods: [{ id: null, type: 'key', label: 'API key' }], profiles: [] },
      { id: 'google', name: 'Google', integrationId: 'google', inProject: true, enabled: true, connected: false, auth: 'required', methods: [{ id: 'gsignin', type: 'oauth', label: 'Sign in with Google' }], profiles: [] },
    ];
    // The free ones are those that a test names: provider, id and until when its service is at its limit.
    const free = () => ((globalThis as any).oc?.free || []).map(([providerId, id, rests]: any) => ({ ...model(id, providerId, 'configured'), name: id, free: 'free', rests }));
    const models = () => [...providers.flatMap((p) => [model('fast', p.id, p.auth)]), ...free()];
    const state: any = {
      phase: (initial as any).phase, installed: (initial as any).installed, version: 'fixture-2.0.32', error: '',
      catalogue: { providers, models: models(), agents: [{ id: 'build', name: 'Build', mode: 'primary' }], revision: 1, source: 'fixture', retrievedAt: 'test' },
      selected: null, sessions: [], messages: [], permissions: [], activity: [], changes: [], revision: 1, filesRevision: 0, reconciled: true,
    };
    const f: any = ((globalThis as any).oc = { calls: [], failKeyOnce: false, state, refresh: () => refresh() });
    const refresh = () => {
      state.catalogue = { ...state.catalogue, providers: [...providers], models: models(), revision: state.catalogue.revision + 1 };
      state.revision++;
    };
    ipcMain.removeHandler('milo:invoke');
    ipcMain.handle('milo:invoke', async (e, op, input) => {
      if (op === 'agent.state') return { ok: true, value: state };
      if (op === 'agent.connect') {
        f.calls.push('connect');
        state.installed = true;
        state.phase = 'ready';
        refresh();
        return { ok: true, value: state };
      }
      if (op === 'free.services') {
        const services = [...new Set(free().map((m: any) => m.providerId))].map((id) => {
          const own = free().filter((m: any) => m.providerId === id);
          return { id, name: providers.find((p) => p.id === id)?.name || id, models: own.length, local: false, rests: own.every((m: any) => m.rests) ? own[0].rests : null };
        });
        return { ok: true, value: { now: ['ready', 'setup-required'].includes(state.phase), services: state.phase === 'ready' ? services : [] } };
      }
      if (op === 'agent.refresh') return { ok: true, value: state };
      if (op === 'agent.models') {
        const eligible = input.filter === 'free' ? free() : state.catalogue.models.filter((m: any) => m.auth === 'configured');
        return { ok: true, value: { items: eligible, total: eligible.length } };
      }
      if (op === 'agent.connectKey') {
        f.calls.push(`key:${input.providerId}`);
        await new Promise((r) => setTimeout(r, 300));
        if (f.failKeyOnce) {
          f.failKeyOnce = false;
          return { ok: false, error: 'OpenCode did not accept the key for NVIDIA: 401 Unauthorized' };
        }
        providers.find((p) => p.id === input.providerId).auth = 'configured';
        refresh();
        return { ok: true, value: state };
      }
      // Settings > Free models > Connect all: `f.says` answers for the services.
      if (op === 'free.connect' || op === 'free.signIn') {
        const service = op === 'free.signIn' ? 'openrouter' : input.service;
        f.calls.push(op === 'free.signIn' ? 'signIn' : `free:${service}:${input.key}${input.account ? `:${input.account}` : ''}`);
        if (op === 'free.signIn') await new Promise((r) => setTimeout(r, 300));
        const said = (service === 'cloudflare-workers-ai' && !input.account && 'account') || f.says?.[service] || 'connected';
        if (said === 'connected') {
          const known = providers.find((p) => p.id === service);
          if (known) known.auth = 'configured';
          else providers.push({ id: service, name: service, integrationId: service, inProject: true, enabled: true, connected: true, auth: 'configured', methods: [], profiles: [] });
          refresh();
        }
        return { ok: true, value: { state: said, sure: true, view: (await original(e, 'free.view', {})).value } };
      }
      if (op === 'agent.oauth') {
        f.calls.push(`oauth:${input.action}:${input.providerId}`);
        if (input.action === 'start') return { ok: true, value: { attemptId: 'att-1', status: 'pending', url: 'https://accounts.example.invalid/o', instructions: '', mode: 'auto' } };
        if (input.action === 'status') {
          providers.find((p) => p.id === input.providerId).auth = 'configured';
          refresh();
          return { ok: true, value: { attemptId: 'att-1', status: 'complete' } };
        }
        return { ok: true, value: { attemptId: 'att-1', status: 'cancelled' } };
      }
      if (op === 'agent.auth') {
        f.calls.push('terminal');
        return { ok: true, value: { launched: true, message: '' } };
      }
      return original(e, op, input);
    });
  }, [root, initial] as const);
}
export const openCodeCalls = (app: ElectronApplication) => app.evaluate(() => (globalThis as any).oc.calls as string[]);
