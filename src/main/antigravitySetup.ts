import { randomUUID } from 'node:crypto';
import type {
  AntigravityCliAction,
  AntigravityDetection,
  AntigravityInstallState,
  AntigravitySetupState,
} from '../shared/antigravity';
import type { AntigravityConsole } from './antigravityCli';
import type { AntigravityInstaller } from './antigravityInstaller';
import { connectionIssue } from './connectionErrors';

export class AntigravitySetup {
  private state: AntigravitySetupState = {
    id: null,
    action: null,
    phase: 'idle',
    busy: false,
    canCancel: false,
    install: null,
    version: '',
    reusedConsole: false,
    error: '',
  };
  private operation: AbortController | null = null;
  private approval: Promise<AntigravityInstallState> | null = null;
  private console: AntigravityConsole | null = null;
  private closing = false;

  constructor(
    private options: {
      installer: Pick<
        AntigravityInstaller,
        'snapshot' | 'start' | 'cancel' | 'settled' | 'running' | 'canCancel'
      >;
      detect: () => Promise<AntigravityDetection>;
      approveInstallation: () => Promise<boolean>;
      confirmAccountAction: (action: Exclude<AntigravityCliAction, 'open'>) => Promise<boolean>;
      openConsole: (executable: string) => Promise<AntigravityConsole | null>;
      reuseConsole: (console: AntigravityConsole) => Promise<boolean>;
    },
  ) {}

  snapshot(): AntigravitySetupState {
    const { installer } = this.options;
    return {
      ...this.state,
      busy: this.operation !== null,
      canCancel: Boolean(
        this.operation &&
        !this.operation.signal.aborted &&
        (this.state.phase === 'checking' ||
          this.state.phase === 'rechecking' ||
          (this.state.phase === 'installing' && installer.canCancel)),
      ),
      install: this.state.phase === 'installing' ? installer.snapshot() : null,
    };
  }

  start(action: AntigravityCliAction) {
    if (this.operation) return this.snapshot();
    const operation = new AbortController();
    this.operation = operation;
    this.state = {
      ...this.state,
      id: randomUUID(),
      action,
      phase: 'checking',
      version: '',
      reusedConsole: false,
      error: '',
    };
    void this.run(action, operation.signal);
    return this.snapshot();
  }

  cancel(id: string) {
    const { canCancel } = this.snapshot();
    if (id === this.state.id && canCancel) {
      if (this.state.phase !== 'installing' || this.options.installer.cancel()) {
        this.operation?.abort();
      }
    }
    return this.snapshot();
  }

  shutdown() {
    this.closing = true;
    this.operation?.abort();
    this.options.installer.cancel();
    return this.options.installer.settled();
  }

  async requestInstallation(detection?: AntigravityDetection): Promise<AntigravityInstallState> {
    if (this.options.installer.running) return this.options.installer.snapshot();
    if (!this.approval) {
      this.approval = this.approve(detection).finally(() => {
        this.approval = null;
      });
    }
    return this.approval;
  }

  private async approve(detection?: AntigravityDetection) {
    const { installer } = this.options;
    const before = detection ?? (await this.options.detect());
    if (before.configuredPath && !before.installed) throw Error(before.error);
    if (before.installed)
      throw Error(
        'Antigravity is already installed. Use the existing CLI or Google’s update instructions.',
      );
    if (!(await this.options.approveInstallation()) || this.closing) {
      return { ...installer.snapshot(), phase: 'cancelled' as const, bytes: 0, error: '' };
    }
    return installer.start();
  }

  private async run(action: AntigravityCliAction, signal: AbortSignal) {
    try {
      let detection = await this.options.detect();
      signal.throwIfAborted();
      if (!detection.installed) {
        if (detection.configuredPath) throw Error(detection.error);
        if (action !== 'open')
          throw Error('Install Antigravity before managing its Google account.');
        this.state.phase = this.options.installer.running ? 'installing' : 'approval';
        const started = await this.requestInstallation(detection);
        if (started.phase === 'cancelled') {
          this.state.phase = 'cancelled';
          return;
        }
        this.state.phase = 'installing';
        if (signal.aborted) this.options.installer.cancel();
        const result = await this.options.installer.settled();
        if (result.phase === 'cancelled') {
          this.state.phase = 'cancelled';
          return;
        }
        if (result.phase !== 'complete')
          throw Error(result.error || 'The CLI installation did not complete. Retry setup.');
        signal.throwIfAborted();
        this.state.phase = 'rechecking';
        detection = await this.options.detect();
      }
      signal.throwIfAborted();
      this.state.version = detection.version;
      if (!detection.installed)
        throw Error(
          'Installation completed but Milo could not locate the CLI. Check the executable in Antigravity settings, then retry.',
        );
      if (!detection.path || !detection.compatible)
        throw Error(detection.error || 'This CLI did not confirm ACP compatibility.');
      if (action !== 'open') {
        this.state.phase = 'confirmation';
        if (!(await this.options.confirmAccountAction(action))) {
          this.state.phase = 'cancelled';
          return;
        }
      }
      signal.throwIfAborted();
      this.state.phase = 'opening';
      if (this.console && (await this.options.reuseConsole(this.console))) {
        this.state.reusedConsole = true;
      } else {
        this.console = await this.options.openConsole(detection.path);
      }
      this.state.phase = 'console';
    } catch (error) {
      this.state.phase = signal.aborted ? 'cancelled' : 'error';
      if (!signal.aborted) this.state.error = connectionIssue(error).message;
    } finally {
      this.operation = null;
    }
  }
}
