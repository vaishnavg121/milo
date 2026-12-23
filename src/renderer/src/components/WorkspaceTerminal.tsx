import { useEffect, useRef, useState, useImperativeHandle, type ReactNode, type Ref } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { Plus, RotateCcw, Trash2, X } from 'lucide-react';
import '@xterm/xterm/css/xterm.css';
import type { TerminalInfo } from '../../../shared/workspace';
import { runtimeLabel } from '../../../shared/runtimes';
import { request, useMilo } from '../state';
import { Button, IconButton } from './ui';

/** The terminal's own font choice (CSS variables set from preferences), with a monospace fallback. */
const terminalFont = () => {
  const style = getComputedStyle(document.documentElement);
  const family = style.getPropertyValue('--font-terminal').trim() || style.getPropertyValue('--font-mono').trim() || 'Consolas, monospace';
  const lineHeight = Number(style.getPropertyValue('--font-terminal-line')) || 1.2;
  return { family, lineHeight };
};

export function TerminalSurface({
  session,
  visible,
  clear,
  error,
  label = 'The terminal process',
  focusToken,
  onExit,
  exitActions,
}: {
  session: TerminalInfo;
  visible: boolean;
  clear: number;
  error: (value: string) => void;
  label?: string;
  /** Changing this moves keyboard focus into the terminal (for example after a launch). */
  focusToken?: string;
  onExit?: (code: number) => void;
  exitActions?: ReactNode;
}) {
  const exited = useRef(onExit);
  exited.current = onExit;
  const { data } = useMilo();
  const fontSize = data.preferences.workspaceTools?.terminalFontSize || 14;
  useEffect(() => {
    if (terminal.current) {
      terminal.current.options.fontSize = fontSize;
      fit.current?.fit();
    }
  }, [fontSize]);
  // The terminal font (Appearance → Typography) applies live, without restarting the shell.
  useEffect(() => {
    const apply = () => {
      if (!terminal.current) return;
      const f = terminalFont();
      terminal.current.options.fontFamily = f.family;
      terminal.current.options.lineHeight = f.lineHeight;
      fit.current?.fit();
    };
    window.addEventListener('milo:typography', apply);
    return () => window.removeEventListener('milo:typography', apply);
  }, []);
  const host = useRef<HTMLDivElement>(null),
    terminal = useRef<Terminal | null>(null),
    fit = useRef<FitAddon | null>(null);
  const fail = useRef(error);
  fail.current = error;
  const [exit, setExit] = useState<number | null>(null);
  useEffect(() => {
    let live = true,
      reading = false,
      cursor = 0;
    const term = new Terminal({
      cursorBlink: false,
      fontFamily: terminalFont().family,
      lineHeight: terminalFont().lineHeight,
      fontSize,
      scrollback: 2000,
      allowProposedApi: false,
      screenReaderMode: true,
      allowTransparency: false,
    });
    terminal.current = term;
    const addon = new FitAddon();
    fit.current = addon;
    term.loadAddon(addon);
    term.open(host.current!);
    const theme = () => {
      const css = getComputedStyle(document.documentElement),
        color = (name: string) => css.getPropertyValue(name).trim();
      const red = color('--danger'),
        green = color('--syntax-string'),
        yellow = color('--syntax-number'),
        blue = color('--syntax-function'),
        magenta = color('--syntax-keyword'),
        cyan = color('--accent-3');
      term.options.theme = {
        background: color('--code-bg'),
        foreground: color('--text'),
        cursor: color('--accent-text'),
        selectionBackground: color('--raised'),
        black: color('--muted'),
        red,
        green,
        yellow,
        blue,
        magenta,
        cyan,
        white: color('--text'),
        brightBlack: color('--faint'),
        brightRed: red,
        brightGreen: green,
        brightYellow: yellow,
        brightBlue: blue,
        brightMagenta: magenta,
        brightCyan: cyan,
        brightWhite: color('--text'),
      };
    };
    theme();
    const observer = new MutationObserver(theme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'style'],
    });
    const resize = () => {
      if (host.current && host.current.clientWidth > 20 && host.current.clientHeight > 20) {
        addon.fit();
        void request('terminal.resize', {
          id: session.id,
          cols: Math.max(2, Math.min(500, term.cols)),
          rows: Math.max(1, Math.min(200, term.rows)),
        }).catch((e) => fail.current(e.message));
      }
    };
    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(host.current!);
    const input = term.onData((data) => {
      void request('terminal.input', { id: session.id, data }).catch((e) =>
        fail.current(e.message),
      );
    });
    term.attachCustomKeyEventHandler((event) => {
      if (event.type === 'keydown' && event.ctrlKey && event.shiftKey && event.code === 'KeyC') {
        void request('clipboard.write', { text: term.getSelection() });
        return false;
      }
      return true;
    });
    const read = async () => {
      if (!live || reading) return;
      reading = true;
      try {
        const result = await request('terminal.read', { id: session.id, cursor });
        if (!live) return;
        if (result.truncated)
          term.writeln('\r\n[Output truncated: terminal buffer limit reached]\r\n');
        cursor = result.cursor;
        if (result.data) term.write(result.data);
        if (result.exited) {
          setExit(result.exitCode ?? 0);
          exited.current?.(result.exitCode ?? 0);
          clearInterval(timer);
        }
      } catch (e) {
        if (live) fail.current((e as Error).message);
        clearInterval(timer);
      } finally {
        reading = false;
      }
    };
    const timer = setInterval(read, 100);
    void read();
    return () => {
      live = false;
      clearInterval(timer);
      input.dispose();
      observer.disconnect();
      sizeObserver.disconnect();
      term.dispose();
      terminal.current = null;
      fit.current = null;
    };
  }, [session.id]);
  useEffect(() => {
    if (visible) {
      fit.current?.fit();
    }
  }, [visible]);
  useEffect(() => {
    terminal.current?.clear();
  }, [clear]);
  useEffect(() => {
    if (!focusToken || !visible) return;
    // Wait a frame so a newly docked tab has its size before taking focus.
    const frame = requestAnimationFrame(() => {
      fit.current?.fit();
      terminal.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [focusToken, visible]);
  return (
    <div className="terminal-instance" style={{ display: visible ? 'flex' : 'none' }}>
      <div className="xterm-host" ref={host} aria-label={`${label === 'The terminal process' ? 'PowerShell' : label} terminal`} />
      {exit !== null && (
        <div className="terminal-exit" role="status">
          {label} exited with code {exit}.{exitActions && <span className="terminal-exit-actions">{exitActions}</span>}
        </div>
      )}
    </div>
  );
}
export function WorkspaceTerminal({
  workspaceId,
  visible,
  single = false,
  ref,
  initialSession,
  setupCommand,
  interactiveCommand,
}: {
  workspaceId: string | null;
  visible: boolean;
  single?: boolean;
  ref?: Ref<{ count: () => number; close: () => Promise<void> }>;
  initialSession?: TerminalInfo;
  setupCommand?: string;
  interactiveCommand?: string;
}) {
  const [sessions, setSessions] = useState<TerminalInfo[]>([]),
    [active, setActive] = useState(''),
    [cwd, setCwd] = useState('');
  const [clear, setClear] = useState(0),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [ended, setEnded] = useState<string[]>([]);
  useImperativeHandle(
    ref,
    () => ({
      // Only live processes need a confirmation before the tab closes.
      count: () => sessions.filter((s) => !ended.includes(s.id)).length,
      close: async () => {
        for (const s of sessions) await request('terminal.close', { id: s.id });
        setSessions([]);
        setActive('');
      },
    }),
    [sessions, ended],
  );
  useEffect(() => {
    setSessions(initialSession ? [initialSession] : []);
    setActive(initialSession?.id || '');
    setCwd('');
    setError('');
  }, [workspaceId, initialSession?.id]);
  async function start(replace = false) {
    if (!workspaceId) return;
    setBusy(true);
    setError('');
    try {
      if (replace && active) {
        await request('terminal.close', { id: active });
        setSessions((s) => s.filter((p) => p.id !== active));
      }
      const session = await request('terminal.start', { workspaceId, cwd, cols: 80, rows: 24 });
      setSessions((existing) => [...existing, session]);
      setActive(session.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function close(id: string) {
    try {
      await request('terminal.close', { id });
      setSessions((s) => s.filter((p) => p.id !== id));
      if (active === id) setActive(sessions.find((s) => s.id !== id)?.id || '');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <>
      {initialSession && <div className="setup-terminal-guide" role="status">
        <strong>Antigravity setup · local PowerShell</strong>
        <p>Use the hidden API-key prompt if requested. Consumer sign-in is disabled. Return to AI & Agents and refresh when finished.</p>
        {setupCommand && <><code>{setupCommand}</code><Button onClick={() => void request('terminal.input', { id: initialSession.id, data: setupCommand + '\r' })}>Run CLI check</Button></>}
        {interactiveCommand ? <><p>The native CLI uses your selected model. Review the prepared command, then press Enter. Model requests start when you submit a prompt in the CLI.</p><Button onClick={()=>void request('terminal.input',{id:initialSession.id,data:interactiveCommand})}>Prepare native CLI</Button></> : <p>Choose an Antigravity model in the composer to prepare the interactive CLI. Checks and API-key setup do not send model prompts.</p>}
      </div>}
      <div className="terminal-toolbar">
        <label>
          Start in
          <input
            aria-label="Terminal working directory"
            value={cwd}
            onChange={(e) => setCwd(e.target.value)}
            placeholder="Workspace root (or relative folder)"
          />
        </label>
        <Button
          disabled={!workspaceId || busy || sessions.length >= (single ? 1 : 4)}
          onClick={() => void start()}
        >
          <Plus size={12} />
          Start PowerShell
        </Button>
        <IconButton
          label="Clear terminal"
          disabled={!active}
          onClick={() => setClear((v) => v + 1)}
        >
          <Trash2 size={12} />
        </IconButton>
        <IconButton
          label="Restart terminal"
          disabled={!active || busy}
          onClick={() => void start(true)}
        >
          <RotateCcw size={12} />
        </IconButton>
      </div>
      <div className="terminal-tabs" role="tablist" aria-label="Terminal sessions" hidden={single}>
        {sessions.map((s, i) => (
          <div key={s.id} title={s.cwd}>
            <button role="tab" aria-selected={s.id === active} onClick={() => setActive(s.id)}>
              PowerShell {i + 1}
            </button>
            <IconButton label={`Close PowerShell ${i + 1}`} onClick={() => void close(s.id)}>
              <X size={11} />
            </IconButton>
          </div>
        ))}
      </div>
      {error && (
        <p className="terminal-error" role="alert">
          {error}
        </p>
      )}
      {!sessions.length && (
        <div className="terminal-idle">
          No shell is running. Start PowerShell when ready. Commands run with your Windows account's
          permissions. Ctrl+Shift+C copies a selection; Ctrl+V pastes.
        </div>
      )}
      {sessions.map((session) => (
        <TerminalSurface
          key={session.id}
          session={session}
          visible={visible && active === session.id}
          clear={active === session.id ? clear : 0}
          error={setError}
          onExit={() => setEnded((list) => [...list, session.id])}
        />
      ))}
    </>
  );
}

/**
 * A Work tools tab running the official Antigravity CLI (or its sign-in) in a real PTY.
 * Milo only displays the session and forwards the user's own keystrokes: it never types
 * into the CLI or answers its prompts, and never reads the output for credentials.
 */
export function AntigravityTerminal({
  profile,
  tabId,
  workspaceId,
  visible,
  initialSession,
  focusToken,
  closeTab,
  ref,
}: {
  profile: import('../../../shared/antigravity').TerminalProfile;
  tabId: string;
  workspaceId: string | null;
  visible: boolean;
  initialSession?: TerminalInfo;
  focusToken?: string;
  closeTab: () => void;
  ref?: Ref<{ count: () => number; close: () => Promise<void> }>;
}) {
  const { notify } = useMilo();
  const [session, setSession] = useState<TerminalInfo | null>(initialSession || null);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState(focusToken);
  const signin = profile === 'antigravity-signin' || profile === 'claude-code-login' || profile === 'cursor-login';
  const cli =
    profile === 'codex-cli' ? 'codex' : profile === 'claude-code-cli' || profile === 'claude-code-login' ? 'claude-code' : profile === 'cursor-cli' || profile === 'cursor-login' ? 'cursor' : null;
  const label = {
    'antigravity-cli': 'Antigravity CLI',
    'antigravity-signin': 'Antigravity sign-in',
    'codex-cli': 'Codex CLI',
    'claude-code-cli': 'Claude Code',
    'claude-code-login': 'Claude Code sign-in',
    'cursor-cli': 'Cursor',
    'cursor-login': 'Cursor sign-in',
    'cli-install': 'CLI installer',
  }[profile];
  useEffect(() => setFocus(focusToken), [focusToken]);
  useEffect(() => {
    if (initialSession && initialSession.id !== session?.id) {
      setSession(initialSession);
      setEnded(false);
    }
  }, [initialSession?.id]);
  useImperativeHandle(
    ref,
    () => ({
      count: () => (session && !ended ? 1 : 0),
      close: async () => {
        // Main ends the CLI and every process it started.
        if (session) await request('terminal.close', { id: session.id }).catch(() => {});
        setSession(null);
      },
    }),
    [session, ended],
  );
  async function restart() {
    setBusy(true);
    setError('');
    try {
      if (signin) {
        // A new sign-in opens in its own tab; this finished one can be closed.
        if (cli) await request('cliRuntime.terminal', { runtime: cli, purpose: 'login', route: initialSession?.route });
        else await request('antigravity.terminal', { kind: 'signin' });
        return;
      }
      if (!workspaceId) throw Error(`Open a folder to use ${label}.`);
      if (session) await request('terminal.close', { id: session.id }).catch(() => {});
      const result = cli
        ? await request('cliRuntime.terminal', { runtime: cli, purpose: 'interactive', workspaceId, tabId: /^terminal:cli:/.test(tabId) ? tabId : undefined })
        : await request('antigravity.terminal', { kind: 'interactive', workspaceId, tabId });
      setSession(result.terminal);
      setEnded(false);
      setFocus(crypto.randomUUID());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function exited(code: number) {
    setEnded(true);
    if (!signin) return;
    if (cli) {
      // Claude Code: success is what `claude auth status` reports afterwards, not the exit alone.
      const route = initialSession?.route;
      const name = route && (cli === 'codex' || cli === 'claude-code') ? await request('cliRuntime.accounts', { action: 'list', runtime: cli }).then((all) => all.find((a) => a.route === route)?.name).catch(() => undefined) : undefined;
      const status = await request('cliRuntime.status', { runtime: cli, refresh: true, route }).catch(() => null);
      const which = `${runtimeLabel[cli]}${name ? ` as “${name}”` : ''}`;
      notify(status?.account.signedIn ? `Signed in to ${which}.` : name ? `“${name}” is still not signed in to ${runtimeLabel[cli]}.` : `${which} still reports no sign-in.`);
      return;
    }
    // Sign-in success comes only from the CLI's own exit code.
    if (code === 0) notify('Signed in to Antigravity CLI.');
    else {
      const state = await request('antigravity.cliAccount', { action: 'state' }).catch(() => null);
      notify(state?.error || `Antigravity sign-in did not complete (exit code ${code}).`);
    }
  }
  const [linkCopied, setLinkCopied] = useState(false);
  async function copyLink() {
    setError('');
    try {
      await request('cliRuntime.signInLink', { runtime: 'claude-code', route: initialSession?.route });
      setLinkCopied(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const actions = (
    <>
      <Button disabled={busy} onClick={() => void restart()}>
        {signin ? 'Sign in again' : 'Restart'}
      </Button>
      <Button onClick={closeTab}>Close</Button>
    </>
  );
  return (
    <>
      <div className="terminal-toolbar antigravity-terminal-toolbar">
        <strong>{label}</strong>
        {session && <span className="terminal-cwd" title={session.cwd}>{session.cwd}</span>}
        {profile === 'claude-code-login' && session && !ended && <Button onClick={() => void copyLink()}>Copy sign-in link</Button>}
      </div>
      {linkCopied && !ended && (
        <p className="terminal-note" role="status">Sign-in link copied. Open it in any browser, such as a private window. If the page then shows a code, paste it in this terminal and press Enter.</p>
      )}
      {error && (
        <p className="terminal-error" role="alert">
          {error}
        </p>
      )}
      {!session && (
        <div className="terminal-idle">
          <p>
            {signin
              ? 'This sign-in is no longer running. Milo does not restore sign-ins after a restart.'
              : 'Antigravity CLI is not running. It starts in the open folder and asks whether to trust it.'}
          </p>
          <span className="terminal-exit-actions">{actions}</span>
        </div>
      )}
      {session && (
        <TerminalSurface
          key={session.id}
          session={session}
          visible={visible}
          clear={0}
          error={setError}
          label={label}
          focusToken={focus}
          onExit={(code) => void exited(code)}
          exitActions={actions}
        />
      )}
    </>
  );
}
