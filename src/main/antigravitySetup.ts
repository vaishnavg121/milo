import { randomUUID } from 'node:crypto';
import type {
  AntigravityCliAction,
  AntigravityDetection,
  AntigravityInstallState,
  AntigravitySetupPhase,
  AntigravitySetupState,
} from '../shared/antigravity';
import type { AntigravityInstaller } from './antigravityInstaller';
import { LogoutUnsupportedError } from './antigravityAdapter';
import { authorizationUrl, type SignOutResult } from './antigravityAccount';
import { connectionIssue } from './connectionErrors';

/** A setup terminal running the official CLI in a real PTY. */
export type SetupTerminal = {
  info: { id: string; pid: number; cwd: string };
  exited: Promise<number | null>;
  output: () => string;
  running: () => boolean;
  close: () => void;
};

export type SetupDependencies = {
  installer: Pick<
    AntigravityInstaller,
    'snapshot' | 'start' | 'cancel' | 'settled' | 'running' | 'canCancel'
  >;
  detect: () => Promise<AntigravityDetection>;
  approveInstallation: () => Promise<boolean>;
  /** Ask the user; `active` is the number of Milo sessions that would be stopped. */
  confirmAccountAction: (
    action: 'sign-out' | 'switch-account',
    active: number,
  ) => Promise<boolean>;
  /** Milo sessions that depend on the CLI's Google sign-in (Gemini Enterprise connections). */
  googleSessions: () => number;
  stopGoogleSessions: () => Promise<void>;
  /** Run the official CLI with these arguments in a neutral directory inside a Milo PTY. */
  openTerminal: (executable: string, args: string[]) => Promise<SetupTerminal>;
  /** Open a validated Google sign-in URL in the system browser. */
  openBrowser: (url: string) => Promise<void>;
  signOut: (
    executable: string,
    progress: (phase: 'signing-out' | 'verifying-sign-out') => void,
  ) => Promise<SignOutResult>;
  /** Overall bound for one sign-in, including the user's time in the browser. */
  signInTimeoutMs?: number;
  pollMs?: number;
};

const idle = (): AntigravitySetupState => ({
  id: null,
  action: null,
  phase: 'idle',
  busy: false,
  canCancel: false,
  install: null,
  version: '',
  executable: null,
  terminal: null,
  terminalExitCode: null,
  authorizationOrigin: null,
  browserOpened: false,
  signIn: 'unknown',
  signInCheckedAt: null,
  error: '',
});

class Cancelled extends Error {}

/**
 * Single coordinator for the official CLI's installation and Google account actions.
 * Only one operation runs at a time; repeated requests return the running operation.
 * Every status is derived from an observed exit code or protocol response.
 */
export class AntigravitySetup {
  private state = idle();
  private operation: AbortController | null = null;
  private approval: Promise<AntigravityInstallState> | null = null;
  private signInTerminal: SetupTerminal | null = null;
  private url: string | null = null;
  private closing = false;

  constructor(private options: SetupDependencies) {}

  snapshot(): AntigravitySetupState {
    const { installer } = this.options;
    const phase = this.state.phase;
    return structuredClone({
      ...this.state,
      busy: this.operation !== null,
      canCancel: Boolean(
        this.operation &&
        !this.operation.signal.aborted &&
        (phase === 'checking' ||
          phase === 'rechecking' ||
          phase === 'awaiting-sign-in' ||
          (phase === 'installing' && installer.canCancel)),
      ),
      install: phase === 'installing' ? installer.snapshot() : null,
    });
  }

  start(action: AntigravityCliAction) {
    // A repeated Connect/Sign in focuses the running operation instead of starting another.
    if (this.operation || this.closing) return this.snapshot();
    const operation = new AbortController();
    this.operation = operation;
    const id = randomUUID();
    this.url = null;
    this.state = {
      ...idle(),
      id,
      action,
      phase: 'checking',
      signIn: this.state.signIn,
      signInCheckedAt: this.state.signInCheckedAt,
    };
    void this.run(id, action, operation.signal);
    return this.snapshot();
  }

  cancel(id: string) {
    if (id !== this.state.id || !this.snapshot().canCancel) return this.snapshot();
    if (this.state.phase === 'installing' && !this.options.installer.cancel()) return this.snapshot();
    this.operation?.abort();
    this.signInTerminal?.close();
    return this.snapshot();
  }

  /** Re-open the sign-in page the CLI printed (for example after closing the browser tab). */
  async openBrowser(id: string) {
    if (id === this.state.id && this.url && this.state.phase === 'awaiting-sign-in') {
      await this.options.openBrowser(this.url);
      this.state.browserOpened = true;
    }
    return this.snapshot();
  }

  /** Clear a finished operation's message; evidence about the sign-in is kept. */
  dismiss(id: string) {
    if (id === this.state.id && !this.operation)
      this.state = {
        ...idle(),
        signIn: this.state.signIn,
        signInCheckedAt: this.state.signInCheckedAt,
      };
    return this.snapshot();
  }

  shutdown() {
    this.closing = true;
    this.operation?.abort();
    this.signInTerminal?.close();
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
      throw Error('Antigravity CLI is already installed. Milo will use the existing installation.');
    if (!(await this.options.approveInstallation()) || this.closing) {
      return { ...installer.snapshot(), phase: 'cancelled' as const, bytes: 0, error: '' };
    }
    return installer.start();
  }

  private set(id: string, phase: AntigravitySetupPhase) {
    if (this.state.id === id) this.state.phase = phase;
  }

  /** Discover the CLI; install it with approval only when it is genuinely missing. */
  private async ensureCli(id: string, action: AntigravityCliAction, signal: AbortSignal) {
    let detection = await this.options.detect();
    if (signal.aborted) throw new Cancelled();
    if (!detection.installed) {
      if (detection.configuredPath) throw Error(detection.error);
      if (action === 'sign-out')
        throw Error('Antigravity CLI is not installed, so there is no CLI sign-in to remove.');
      this.set(id, this.options.installer.running ? 'installing' : 'approval');
      const started = await this.requestInstallation(detection);
      if (started.phase === 'cancelled') throw new Cancelled();
      this.set(id, 'installing');
      if (signal.aborted) this.options.installer.cancel();
      const result = await this.options.installer.settled();
      if (result.phase === 'cancelled') throw new Cancelled();
      if (result.phase !== 'complete') {
        // Another process may have finished an installation meanwhile: rediscover first.
        const again = await this.options.detect();
        if (!again.installed)
          throw Error(result.error || 'The CLI installation did not complete. Try again.');
      }
      if (signal.aborted) throw new Cancelled();
      this.set(id, 'rechecking');
      detection = await this.options.detect();
      if (!detection.installed)
        throw Error(
          'Installation finished but Milo could not find the CLI. Choose its executable in Settings → AI & Agents → Antigravity.',
        );
    }
    this.state.version = detection.version;
    this.state.executable = detection.path;
    if (!detection.path || !detection.compatible) {
      this.set(id, 'incompatible');
      throw Object.assign(
        Error(
          detection.error ||
            'This Antigravity CLI did not confirm ACP support. Update it with `agy update`.',
        ),
        { keepPhase: true },
      );
    }
    return detection.path;
  }

  private async signIn(id: string, executable: string, signal: AbortSignal) {
    if (this.signInTerminal?.running()) {
      // Reuse the sign-in that is already waiting for the user.
      this.state.terminal = this.signInTerminal.info;
    } else {
      this.signInTerminal = await this.options.openTerminal(executable, ['acp', '--login']);
      this.state.terminal = this.signInTerminal.info;
    }
    const terminal = this.signInTerminal;
    this.set(id, 'awaiting-sign-in');
    const timeout = this.options.signInTimeoutMs ?? 15 * 60_000;
    const poll = this.options.pollMs ?? 250;
    let finished = false;
    let timedOut = false;
    const watcher = (async () => {
      const deadline = Date.now() + timeout;
      while (!finished && !signal.aborted) {
        if (!this.url) {
          const url = authorizationUrl(terminal.output());
          if (url && this.state.id === id) {
            this.url = url;
            this.state.authorizationOrigin = new URL(url).origin;
            try {
              await this.options.openBrowser(url);
              this.state.browserOpened = true;
            } catch {
              // The URL stays available in the terminal and through "Open sign-in page".
              this.state.browserOpened = false;
            }
          }
        }
        if (Date.now() > deadline) {
          timedOut = true;
          terminal.close();
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, poll));
      }
    })();
    const code = await terminal.exited;
    finished = true;
    await watcher;
    if (this.state.id !== id) return;
    this.state.terminalExitCode = code;
    if (timedOut) throw Error('Sign-in timed out. Start it again when you are ready.');
    if (code === null || signal.aborted) throw new Cancelled();
    if (code !== 0)
      throw Error(
        `Google sign-in did not complete (the CLI exited with code ${code}). Check the terminal message, then try again.`,
      );
    this.state.signIn = 'completed';
    this.state.signInCheckedAt = new Date().toISOString();
    this.set(id, 'signed-in');
  }

  private async signOut(id: string, action: AntigravityCliAction, executable: string, signal: AbortSignal) {
    this.set(id, 'confirmation');
    const active = this.options.googleSessions();
    if (!(await this.options.confirmAccountAction(action as 'sign-out' | 'switch-account', active)))
      throw new Cancelled();
    if (signal.aborted) throw new Cancelled();
    if (this.signInTerminal?.running()) this.signInTerminal.close();
    if (active) {
      this.set(id, 'stopping-sessions');
      await this.options.stopGoogleSessions();
    }
    let result: SignOutResult;
    try {
      result = await this.options.signOut(executable, (phase) => this.set(id, phase));
    } catch (error) {
      if (error instanceof LogoutUnsupportedError)
        throw Error(
          'This CLI version does not offer sign-out to other apps. Choose Open Antigravity CLI and enter /logout, or update the CLI.',
        );
      throw error;
    }
    if (result === 'still-signed-in')
      throw Error(
        'The CLI accepted sign-out, but a fresh check still found a Google sign-in. Nothing else was changed. Try again, or enter /logout in Antigravity CLI.',
      );
    this.state.signIn = 'signed-out';
    this.state.signInCheckedAt = new Date().toISOString();
    this.set(id, 'signed-out');
  }

  private async run(id: string, action: AntigravityCliAction, signal: AbortSignal) {
    try {
      const executable = await this.ensureCli(id, action, signal);
      if (signal.aborted) throw new Cancelled();
      if (action === 'sign-out' || action === 'switch-account')
        await this.signOut(id, action, executable, signal);
      if (action === 'sign-in' || action === 'switch-account')
        await this.signIn(id, executable, signal);
      if (action === 'open-cli') {
        const terminal = await this.options.openTerminal(executable, []);
        this.state.terminal = terminal.info;
        this.set(id, 'cli-open');
      }
    } catch (error) {
      if (this.state.id !== id) return;
      if (error instanceof Cancelled || signal.aborted) this.state.phase = 'cancelled';
      else {
        if (!(error as { keepPhase?: boolean }).keepPhase) this.state.phase = 'error';
        this.state.error = connectionIssue(error).message;
      }
    } finally {
      if (this.state.id === id) this.operation = null;
    }
  }
}
