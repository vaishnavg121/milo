import { access, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type { ApprovalLevel } from '../shared/approvalLevels';
import { noPermission, type Asked } from '../shared/miloPlugins';
import { acpResourceAllowed } from './antigravityAdapter';

/**
 * Decides whether an agent's action may run without a card, for the approval level in Settings.
 *
 * It fails closed: only actions it fully understands run, and everything else asks. It is not a
 * sandbox. A project script or test that is allowed to run can itself do anything your account can.
 */
export type Shell = 'bash' | 'powershell' | 'unknown';
export type AgentAction =
  | { kind: 'read' | 'edit'; paths: string[]; deletes?: boolean }
  | { kind: 'command'; command: string; shell: Shell; cwd?: string }
  | { kind: 'other' };
/** `ask: false` runs the action. `why` tells the user what stopped it; empty when every action asks. */
export type Verdict = { ask: boolean; why: string };

/** What an agent hears when Auto Mode refuses an action. */
export const declinedInAuto = (why = '') =>
  `Milo Auto Mode does not run this without the user${why ? ` (${why.replace(/\.$/, '')})` : ''}. Do not try to get around it. ${/recognise this command/.test(why) ? 'Create and change files with your write and edit tools, and try code with a test file. Commands already start in the project folder: no cd, paths from there with forward slashes. ' : ''}Find another way inside the project, or say in your report what is needed.`;

const ask = (why: string): Verdict => ({ ask: true, why });
const run: Verdict = { ask: false, why: '' };
const UNKNOWN = 'Milo does not recognise this command, so it asks.';
const OUTSIDE = 'This may reach outside the project or a protected file.';
const DELETES = 'This deletes or discards files.';
const INSTALLS = 'This installs or downloads software.';
const INTERNET = 'This uses the internet.';

/** Files that change what other tools run on their own. Editing them always asks. */
const STARTUP_FILES = /(^|[\\/])(\.vscode|\.idea|\.husky|\.claude|\.cursor|\.opencode|opencode\.jsonc?|\.github|\.npmrc|\.mcp\.json|\.gitattributes|\.gitmodules)([\\/]|$)/i;
const SECRET_FILES = /(^|[\\/])(\.ssh|\.gnupg|id_(rsa|ed25519|ecdsa)[^\\/]*|\.netrc|\.pgpass|credentials(\.json)?|[^\\/]+\.(pem|pfx|p12|key|keystore))([\\/]|$)/i;

/** `onlySkill`: in a project of Milo, what of this only a skill asks for. */
export async function reviewAction(level: ApprovalLevel, root: string, action: AgentAction, onlySkill?: (asked: Asked) => string | null): Promise<Verdict> {
  const verdict = await judge(level, root, action);
  if (verdict.ask || action.kind !== 'command' || !onlySkill) return verdict;
  const foreign = onlySkill({ commands: startsIn(action.command, action.shell) });
  return foreign ? ask(upper(noPermission(foreign))) : verdict;
}
const upper = (text: string) => text[0].toUpperCase() + text.slice(1);
async function judge(level: ApprovalLevel, root: string, action: AgentAction): Promise<Verdict> {
  // Looking at the project's own files never waits, as with the agents' own programs.
  if (level === 'ask' && action.kind !== 'read') return ask('');
  if (action.kind === 'other') return ask('This tool always asks.');
  if (action.kind === 'command') return reviewCommand(level, root, action);
  if (action.deletes) return ask(DELETES);
  if (!action.paths.length && action.kind === 'edit') return ask(OUTSIDE);
  // Files are edited, never a folder: OpenCode asks the same way before it removes a copy of the project.
  if (action.kind === 'edit' && (await Promise.all(action.paths.map((p) => stat(path.resolve(root, p)).then((s) => s.isDirectory(), () => false)))).some(Boolean)) return ask(DELETES);
  if (action.kind === 'edit' && action.paths.some((p) => STARTUP_FILES.test(p))) return ask('This changes a file that other tools run by themselves.');
  return (await inside(root, root, action.paths)) ? run : ask(OUTSIDE);
}

/** A Claude Code tool call in Work mode. Tools Milo does not know always ask. */
export function claudeAction(tool: string, input: Record<string, unknown>, paths: string[]): AgentAction {
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) return { kind: 'edit', paths, deletes: input.edit_mode === 'delete' };
  if (tool === 'Read' && paths.length) return { kind: 'read', paths };
  if (/^(Grep|Glob)$/.test(tool)) {
    // The search pattern of Glob, and the filter of Grep, can name another folder too.
    const filters = [tool === 'Glob' ? input.pattern : null, input.glob].filter((v): v is string => typeof v === 'string');
    return filters.some(climbs) ? { kind: 'other' } : { kind: 'read', paths: [...paths, ...filters] };
  }
  if (/^(Bash|PowerShell)$/.test(tool) && typeof input.command === 'string' && !input.run_in_background && !input.dangerouslyDisableSandbox)
    return { kind: 'command', command: input.command, shell: tool === 'Bash' ? 'bash' : 'powershell' };
  return { kind: 'other' };
}

/**
 * Whether an edit deletes or moves a file, as its description says. What the files contain does not count: a page with
 * a button “Remove” takes nothing away. OpenCode does not name a move: it asks for two paths and describes one file.
 */
function takesAway(about: unknown, name = ''): boolean {
  if (typeof about === 'string') {
    if (/^(?:move|delete|remove|rename)/i.test(name)) return Boolean(about) && !/^(?:false|0|no)$/i.test(about);
    if (/^(?:type|kind|action|operation|op|status|change)$/i.test(name)) return /^(?:d|r|delete|move|remove|rename)/i.test(about.trim());
    return /^(?:\+\+\+ \/dev\/null|deleted file mode|rename (?:from|to) |\*\*\* (?:Delete File|Move to):)/im.test(about);
  }
  if (Array.isArray(about)) return about.some((x) => takesAway(x, name));
  if (about && typeof about === 'object') return Object.entries(about).some(([key, value]) => takesAway(value, key));
  return Boolean(about) && /^(?:move|delete|remove|rename)/i.test(name);
}

/** An OpenCode permission request. Shell requests must show the whole command, not a pattern. */
export function openCodeActions(request: { action: string; resources: string[]; metadata?: Record<string, unknown> }): AgentAction[] {
  const { action, resources, metadata } = request;
  if (!resources.length) return [{ kind: 'other' }];
  if (action === 'read') return [{ kind: 'read', paths: resources }];
  if (action === 'edit') return [{ kind: 'edit', paths: resources, deletes: takesAway(metadata) || (Array.isArray(metadata?.files) && metadata.files.length < new Set(resources).size) }];
  if (action === 'glob' || action === 'grep') {
    // Milo's rules deny OpenCode every folder outside the project. For grep, the resource is the words it looks for.
    const filters = [...(action === 'glob' ? resources : []), ...[metadata?.path, metadata?.include].filter((v): v is string => typeof v === 'string')];
    return [filters.some(climbs) ? { kind: 'other' } : { kind: 'read', paths: filters }];
  }
  if (action !== 'shell') return [{ kind: 'other' }];
  const full = typeof metadata?.command === 'string' ? metadata.command : null;
  if (!full && resources.some((r) => r.includes('*'))) return [{ kind: 'other' }];
  return (full ? [full] : resources).map((command) => ({ kind: 'command', command, shell: 'unknown' }));
}

/** Every path stays in the project, links followed, and none is a secret or a Git or agent file. */
async function inside(root: string, base: string, paths: string[]) {
  for (const given of paths) {
    // Git Bash writes C:\ as /c/.
    const item = process.platform === 'win32' ? given.replace(/^\/([a-z])(?=\/|$)/i, '$1:') : given;
    // `C:notes` is relative to wherever that drive stands in the shell, which nobody can tell from here.
    if (/^[a-z]:(?![\\/])/i.test(item)) return false;
    const named = path.isAbsolute(item) ? path.relative(root, item) || '.' : item;
    // Windows opens `.env ` and `.env.` as .env, so the check uses the name that it would open.
    const parts = named.split(/([\\/])/).map((s) => (s === '.' || s === '..' ? s : s.replace(/[ .]+$/, '')));
    if (named.split(/([\\/])/).some((s, n) => s && !parts[n])) return false;
    const p = parts.join('');
    if (/^~/.test(p) || SECRET_FILES.test(p)) return false;
    // A wildcard could match a protected name such as .env.
    if (/(^|[\\/])\.[^\\/]*[*?[]/.test(p)) return false;
    // Short names such as GIT~1 stand for the long one.
    if (/~\d/.test(p)) return false;
    if (!(await acpResourceAllowed(root, path.resolve(path.isAbsolute(item) ? root : base, p.replace(/[*?"<>|]/g, '_'))))) return false;
  }
  return true;
}

type Word = { text: string; quoted: boolean; /** One pair of quotes around all of it. */ whole?: boolean };
type Segment = { words: Word[]; writes: string[]; reads: string[]; /** One quoted text alone: PowerShell prints it, other shells run a program of that name. */ text: boolean };

/**
 * Split a command into simple steps, or null when any part could mean something else to the shell:
 * variables, substitutions, blocks, escapes, background jobs, comments.
 */
export function parseCommand(source: string, shell: Shell): Segment[] | null {
  // The last exit code is only ever a number, so it reads like one. Agents print it after a test run.
  // `$?` is harmless in every shell, so it may also stand where Milo does not know which one runs.
  // In bash LASTEXITCODE would be a normal variable, and PowerShell reads `$LASTEXITCODE:x` as another one.
  const exitCode = shell === 'powershell' ? /\$(?:LASTEXITCODE\b(?!:)|\?(?![\w:]))/gi : shell === 'bash' ? /\$\?/g : /\$\?(?![\w:])/g;
  const text = source.replace(exitCode, '0').trim().replace(/\r\n/g, '\n');
  if (!text || text.length > 4000 || /[\0\r\v\f`\u0085\u00a0\u1680\u2000-\u202f\u205f\u3000\ufeff]|--%|<<|\\["'\n]/.test(text)) return null;
  if (/\$(?!null\b)/i.test(text)) return null;
  // cmd.exe reads ' ^ and % differently, and an unknown shell may be cmd.exe.
  if (shell === 'unknown' && /['^%]/.test(text)) return null;
  const segments: Segment[] = [];
  let words: Word[] = [], writes: string[] = [], reads: string[] = [];
  let word = null as Word | null;
  let redirect: '>' | '<' | null = null;
  const endWord = () => {
    if (!word) return true;
    if (redirect === '>') {
      if (!/^(\/dev\/null|\$null|nul)$/i.test(word.text)) writes.push(word.text);
    } else if (redirect === '<') reads.push(word.text);
    else words.push(word);
    word = null;
    redirect = null;
    return true;
  };
  const endSegment = () => {
    endWord();
    if (redirect) return false;
    if (!words.length) return !writes.length && !reads.length;
    segments.push({ words, writes, reads, text: shell === 'powershell' && words.length === 1 && Boolean(words[0].whole) });
    words = []; writes = []; reads = [];
    return true;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      const end = text.indexOf(c, i + 1);
      if (end < 0) return null;
      const inner = text.slice(i + 1, end);
      if (inner.includes('\n') || (shell !== 'powershell' && c === '"' && inner.includes('\\\\'))) return null;
      word = { text: (word?.text || '') + inner, quoted: true, whole: !word };
      i = end;
    } else if (c === ' ' || c === '\t') endWord();
    else if (c === '\n' || c === ';') {
      if (!endSegment()) return null;
    } else if (c === '|' || c === '&') {
      // One & starts a background job, or calls a program in PowerShell.
      if (c === '&' && text[i + 1] !== '&') return null;
      endWord();
      if (!words.length || !endSegment()) return null;
      if (text[i + 1] === c) i++;
      else if (text[i + 1] === '&') return null;
    } else if (c === '>') {
      // 2> and *> name a stream; anything else before > is a normal word.
      if (word && !word.quoted && /^[012*]$/.test(word.text)) word = null;
      else endWord();
      if (redirect) return null;
      if (text[i + 1] === '>') i++;
      if (text[i + 1] === '&') {
        if (!/^&[12](?=[\s;|]|$)/.test(text.slice(i + 1))) return null;
        i += 2;
      } else if (text[i + 1] === '|') return null;
      else redirect = '>';
    } else if (c === '<') {
      endWord();
      if (redirect) return null;
      redirect = '<';
    } else if ('(){}'.includes(c) || (c === '#' && !word) || (c === '\\' && shell !== 'powershell')) return null;
    else word = { text: (word?.text || '') + c, quoted: word?.quoted || false };
  }
  return endSegment() && segments.length ? segments : null;
}

/** One POSIX-quoted word that fills the whole text, as Codex writes a script; null otherwise. */
function onlyWord(text: string): string | null {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "'") {
      const end = text.indexOf("'", i + 1);
      if (end < 0) return null;
      out += text.slice(i + 1, end);
      i = end;
    } else if (c === '"') {
      for (i++; text[i] !== '"'; i++) {
        if (i >= text.length) return null;
        if (text[i] === '\\' && /[\\"$`]/.test(text[i + 1] || '')) i++;
        out += text[i];
      }
    } else if (/[\s\\;&|<>()$`]/.test(c)) return null;
    else out += c;
  }
  return out;
}

/** Codex reports `"C:\\…\\powershell.exe" -Command '<script>'`: judge the script, not the wrapper. */
function unwrap(command: string, shell: Shell): { command: string; shell: Shell } | null {
  const text = command.trim();
  const windows = /^(?:"[a-z]:\\{1,2}(?:windows|program files)\\[^"]*\\(?:powershell|pwsh)(?:\.exe)?"|(?:powershell|pwsh)(?:\.exe)?)((?:\s+-(?:NoProfile|NoLogo|NonInteractive))*)\s+-(?:Command|c)\s+([\s\S]+)$/i.exec(text);
  const posix = /^(?:\/(?:usr\/)?bin\/)?(?:ba|z)?sh\s+-l?c\s+([\s\S]+)$/.exec(text);
  if (!windows && !posix) return { command: text, shell };
  const script = onlyWord((windows ? windows[2] : posix![1]).trim());
  return script === null ? null : { command: script, shell: windows ? 'powershell' : 'bash' };
}

const READ_ONLY = new Set(
  ('ls dir cat type head tail wc pwd echo grep egrep fgrep rg findstr find stat du diff basename dirname cut tr nl which true test strings hexdump od ' +
    'get-childitem gci get-content gc select-string sls get-location gl test-path measure-object measure select-object select ' +
    'sort-object format-table ft format-list fl out-string get-item gi resolve-path get-filehash get-command gcm where write-output write-host').split(' '),
);
/** Text given to these is printed, never opened. */
const PRINTS = new Set(['echo', 'write-output', 'write-host', 'true', 'exit']);
const WRITES = new Set(
  ('mkdir md new-item ni touch cp copy copy-item cpi mv move move-item mi ren rename-item rni set-content add-content out-file tee tee-object').split(' '),
);
const DELETE = /^(rm|del|erase|rd|ri|rmdir|unlink|shred|remove-item|clear-content|clear-item|rimraf|truncate|dd|format)$/;
const NETWORK = /^(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod|start-bitstransfer|ssh|scp|sftp|ftp|rsync|nc|telnet|gh|az|aws|gcloud|vercel|netlify|firebase|docker|kubectl)$/;
const INSTALL = /^(winget|choco|scoop|apt|apt-get|brew|msiexec|install-module|install-package|pip|pip3|pipx|uv|uvx|poetry|conda|gem|cargo|go|dotnet|composer)$/;
const DEV_TOOLS = new Set(['tsc', 'vitest', 'jest', 'mocha', 'eslint', 'prettier', 'pytest', 'ruff', 'mypy', 'black']);
const SERIOUS_SCRIPT = /\b(rm|rmdir|del|rimraf|remove-item|unlink|curl|wget|invoke-webrequest|install|npm ci|npx|dlx|publish|deploy|release|push|clean|reset|ssh|scp|gh|docker)\b/i;

async function reviewCommand(level: ApprovalLevel, root: string, action: Extract<AgentAction, { kind: 'command' }>): Promise<Verdict> {
  let script = unwrap(action.command, action.shell);
  // `cmd /c npm test`: judged as text that both shells read the same way, so at most one pair of quotes around all of it.
  const cmd = script && /^(?:[a-z]:\\{1,2}windows\\{1,2}system32\\{1,2})?cmd(?:\.exe)?\s+\/c\s+(['"]?)([^"']+)\1$/i.exec(script.command);
  if (cmd) script = { command: cmd[2], shell: 'unknown' };
  const segments = script && parseCommand(script.command, script.shell);
  let base = path.resolve(root, action.cwd || '.');
  if (!(await inside(root, root, [base]))) return ask(OUTSIDE);
  if (!segments) return ask(obvious(action.command) || UNKNOWN);
  for (const [index, segment] of segments.entries()) {
    const [first, ...rest] = segment.words;
    const name = first.text.toLowerCase().replace(/\.(exe|cmd)$/, '');
    if ([...segment.words.map((w) => w.text), ...segment.writes].some((t) => /[a-z]:\/\//i.test(t) && !PRINTS.has(name))) return ask(INTERNET);
    if (segment.writes.length && level !== 'serious') return ask('This writes a file from a command.');
    if (segment.writes.some((p) => STARTUP_FILES.test(p))) return ask('This changes a file that other tools run by themselves.');
    if (segment.text && !segment.writes.length && !segment.reads.length) continue;
    if (name === 'cd' || name === 'set-location') {
      if (name === 'set-location' && /^-(LiteralPath|Path)$/i.test(rest[0]?.text || '')) rest.shift();
      if (index || rest.length !== 1 || !(await inside(root, base, [rest[0].text])) || climbs(rest[0].text)) return ask(OUTSIDE);
      base = path.resolve(base, rest[0].text);
      continue;
    }
    const verdict = await reviewStep(level, base, name, rest.map((w) => w.text));
    if (verdict.why) return ask(verdict.why);
    const paths = [...verdict.paths, ...segment.writes, ...segment.reads];
    if (paths.some(climbs) || !(await inside(root, base, paths))) return ask(OUTSIDE);
  }
  return run;
}

/** Whether this is one of the files Milo made for the conversation. An entry that ends in "*" stands for the files of a folder. */
export const isOwnCopy = (files: Set<string>, file: string) => {
  const full = path.resolve(file).toLowerCase();
  return files.has(full) || files.has(path.join(path.dirname(full), '*'));
};

/**
 * True for a command that only reads the files Milo itself made for this conversation (its record,
 * copies of attachments). Those run at every level: the user already chose to share them.
 */
export function readsOnly(files: Set<string>, command: string, shell: Shell): boolean {
  if (!files.size) return false;
  const script = unwrap(command, shell);
  const segments = script && parseCommand(script.command, script.shell);
  if (!segments) return false;
  return segments.every(({ words, writes, reads }, i) => {
    if (writes.length || reads.length) return false;
    const [name, ...args] = words.map((w) => w.text);
    const tool = name.toLowerCase().replace(/\.exe$/, '');
    const search = /^(grep|rg|select-string|sls)$/.test(tool);
    if (!search && !/^(cat|type|head|tail|wc|sed|get-content|gc|select-object|select|measure-object)$/.test(tool)) return false;
    if (args.some((a) => /^--(pre|hostname-bin|in-place|expression|file)/.test(a) || (tool === 'sed' && a.startsWith('-') && a !== '-n') || (tool !== 'sed' && /^-[A-Za-z]*f$/.test(a)))) return false;
    if (tool === 'sed' && !args.includes('-n')) return false;
    let own = 0;
    let other = 0;
    for (const word of args.filter((a) => !a.startsWith('-'))) {
      // Git Bash writes C:\ as /c/.
      const arg = process.platform === 'win32' ? word.replace(/^\/([a-z])(?=\/)/i, '$1:') : word;
      if (path.isAbsolute(arg) && !/[*?[\]]/.test(arg) && isOwnCopy(files, arg)) own++;
      else if (/^\d+$/.test(arg) || (tool === 'sed' && /^\d+(,\d+)?p$/.test(arg))) continue;
      // One search text; anything else could be another file.
      else if (search && !other && !own) other++;
      else return false;
    }
    if (args.some((a) => a.startsWith('-') && /[\\/=:]/.test(a))) return false;
    // The first step opens the file; later steps only shape what it printed.
    return i === 0 ? own > 0 : own === 0;
  });
}

/** Going up a folder asks even when it would stay inside: an earlier step may have moved. */
const climbs = (p: string) => /(^|[\\/])\.\.([\\/]|$)/.test(p);

/** The clearest reason to show when a command cannot be read in full. It never allows anything. */
function obvious(command: string) {
  const words = command.toLowerCase().split(/[^\w.-]+/).map((w) => w.replace(/\.(exe|cmd)$/, ''));
  if (/\bgit\s+push\b/i.test(command)) return 'This pushes to Git.';
  if (words.some((w) => DELETE.test(w) && w !== 'format')) return DELETES;
  if (/[a-z]:\/\//i.test(command) || words.some((w) => NETWORK.test(w))) return INTERNET;
  return '';
}

type Step = { why: string; paths: string[] };
const stop = (why: string): Step => ({ why, paths: [] });

/** Everything in the arguments that could name a file, or null for an option that hides one. */
function operands(args: string[]): string[] | null {
  const out: string[] = [];
  for (const arg of args) {
    if (!arg.startsWith('-') || arg === '-') {
      if (arg !== '-') out.push(...arg.split(',').filter(Boolean));
      continue;
    }
    const value = /^[^=:]*[=:]([\s\S]*)$/.exec(arg);
    if (value) out.push(...value[1].split(',').filter(Boolean));
    else if (/[\\/]/.test(arg)) return null;
  }
  return out;
}

/** Programs for which a colon inside a word is only a character. PowerShell's own commands read `env:NAME` as a place. */
const PLAIN_COLON = /^(rg|grep|egrep|fgrep|node|python|python3|py)$/;
/** `slots:` or `range:1-8` names no place. Its parts are still checked, so `.env:x` stays refused, and so does `C:x`. */
const colons = (word: string) => (/^[^:\\/]{2,}:[^\\/]*$/.test(word) ? word.split(':').filter(Boolean) : [word]);

async function reviewStep(level: ApprovalLevel, base: string, name: string, args: string[]): Promise<Step> {
  const found = operands(args);
  const files = found && PLAIN_COLON.test(name) ? found.flatMap(colons) : found;
  const ok = (paths = files): Step => (paths ? { why: '', paths } : stop(OUTSIDE));
  const has = (pattern: RegExp) => args.some((a) => pattern.test(a));
  if (DELETE.test(name)) return stop(DELETES);
  if (NETWORK.test(name)) return stop(INTERNET);
  if (args.length === 1 && /^(--version|-v|-V)$/.test(args[0]) && /^(node|npm|pnpm|yarn|python|python3|py|git|tsc)$/.test(name)) return ok([]);
  if (PRINTS.has(name)) return ok([]);
  if (READ_ONLY.has(name)) {
    if (name === 'find' && has(/^-(exec|execdir|ok|okdir|delete|fprint|fprintf|fprint0|fls)$/i)) return stop(has(/^-delete$/i) ? DELETES : UNKNOWN);
    if (name === 'rg' && has(/^--(pre|hostname-bin)/)) return stop(UNKNOWN);
    return ok();
  }
  if (name === 'pdfinfo' || name === 'pdftotext') {
    // Without "-" at the end, pdftotext writes a file beside the PDF. Only options that shape the output are known here.
    const rest = args.filter((a, i) => !/^-(layout|raw|simple|table|nopgbrk|f|l|enc|v)$/.test(a) && !(/^-[fl]$/.test(args[i - 1] || '') && /^\d+$/.test(a)) && !(args[i - 1] === '-enc' && /^[\w-]+$/.test(a)));
    if (args.length === 1 && args[0] === '-v') return ok([]);
    if (name === 'pdftotext' && rest.pop() !== '-') return stop('Without “-” at the end, this writes a file.');
    return rest.length === 1 && !rest[0].startsWith('-') ? ok(rest) : stop(UNKNOWN);
  }
  if (name === 'git') return reviewGit(level, args, ok);
  if (INSTALL.test(name)) return stop(INSTALLS);
  if (level !== 'serious') return stop('Only simple commands that read run without asking at this level.');

  if (WRITES.has(name)) {
    if (/^(new-item|ni)$/.test(name)) {
      const type = args.findIndex((a) => /^-(itemtype|type)$/i.test(a));
      if (has(/^-force$/i) || (type >= 0 && !/^(file|directory)$/i.test(args[type + 1] || '')) || has(/^-(itemtype|type)[:=]/i)) return stop(UNKNOWN);
    }
    if (files?.some((p) => STARTUP_FILES.test(p))) return stop('This changes a file that other tools run by themselves.');
    return ok();
  }
  if (name === 'node') {
    // Only the reporters that are part of Node: another name would load code.
    const rest = args.filter((a) => !/^(--test|--check|-c|--test-reporter=(spec|tap|dot)|--test-only|--trace-warnings|--experimental-test-coverage|--test-concurrency=\d+|--test-name-pattern=.+)$/.test(a));
    // The files, folders or patterns to test; each has to stay in the project like any other path.
    if (args.includes('--test') && rest.every((a) => !a.startsWith('-'))) return ok();
    return rest.length ? (/^[^-].*\.[cm]?[jt]s$/i.test(rest[0]) ? ok() : stop(UNKNOWN)) : args.includes('--test') ? ok([]) : stop(UNKNOWN);
  }
  if (/^(python|python3|py)$/.test(name)) {
    const rest = args.filter((a) => !/^-[uB]$/.test(a));
    if (rest[0] === '-m' && /^(unittest|pytest|mypy|ruff|black|compileall)$/.test(rest[1] || '')) return ok(operands(rest.slice(2)));
    return /^[^-].*\.py$/i.test(rest[0] || '') ? ok() : stop(rest[0] === '-m' && /^(pip|ensurepip|venv)$/.test(rest[1] || '') ? INSTALLS : UNKNOWN);
  }
  if (/^(npm|pnpm|yarn|bun)$/.test(name)) {
    const script = args[0] === 'run' ? args[1] : /^(test|start)$/.test(args[0] || '') ? args[0] : args[0] === 't' ? 'test' : '';
    if (!script) return stop(/^(i|install|ci|add|update|up|upgrade|dlx|create|init|exec|link)$/.test(args[0] || 'install') ? INSTALLS : UNKNOWN);
    const scripts = await packageScripts(base);
    const bodies = [`pre${script}`, script, `post${script}`].map((s) => scripts[s]).filter((s) => typeof s === 'string');
    if (typeof scripts[script] !== 'string') return stop(UNKNOWN);
    if (SERIOUS_SCRIPT.test(script) || bodies.some((b) => SERIOUS_SCRIPT.test(b))) return stop('This project script may delete, install, publish or use the internet.');
    return ok(operands(args.slice(args[0] === 'run' ? 2 : 1)));
  }
  if (name === 'npx') {
    const [tool, ...rest] = args.filter((a) => a !== '--no-install');
    const known = DEV_TOOLS.has(tool) || (tool === 'playwright' && rest[0] === 'test');
    // npx downloads what the project does not have.
    if (!known) return stop(INSTALLS);
    return (await exists(path.join(base, 'node_modules', '.bin', tool))) ? ok(operands(rest)) : stop(INSTALLS);
  }
  if (DEV_TOOLS.has(name)) return ok();
  return stop(UNKNOWN);
}

function reviewGit(level: ApprovalLevel, input: string[], ok: (paths?: string[] | null) => Step): Step {
  const args = input[0] === '--no-pager' ? input.slice(1) : input;
  const [sub, ...rest] = args;
  // `HEAD:src/a.ts` names a file inside the repository, and `HEAD~2` is a commit.
  const paths = operands(rest.map((a) => (a.startsWith('-') ? a : a.replace(/^[\w./~^@-]{2,}:(?!\/\/)/, '').replace(/[~^]\d*(?=$|\.\.)/g, ''))));
  if (/^(status|diff|log|show|rev-parse|ls-files|blame|shortlog|describe)$/.test(sub || ''))
    return rest.some((a) => /^(-o|-O|--output|--ext-diff|--textconv|--open-files|--contents|--parseopt)/.test(a)) ? stop(UNKNOWN) : ok(paths);
  if (sub === 'branch' && rest.every((a) => /^(-a|-r|-v|-vv|--all|--remotes|--list|--show-current)$/.test(a))) return ok([]);
  if (sub === 'stash' && rest.length === 1 && rest[0] === 'list') return ok([]);
  if (sub === 'push') return stop('This pushes to Git.');
  if (/^(fetch|pull|clone|remote|submodule|ls-remote)$/.test(sub || '')) return stop(INTERNET);
  if (/^(reset|clean|rm|restore|checkout|rebase|stash|branch|gc|prune|reflog|filter-branch|worktree|tag)$/.test(sub || '') && !/^-[bB]$/.test(rest[0] || ''))
    return stop('This can discard or rewrite work in Git.');
  if (level !== 'serious') return stop('Only simple commands that read run without asking at this level.');
  if (sub === 'add') return ok(paths);
  if (sub === 'checkout' && rest[0] === '-b' && rest.length === 2) return ok([]);
  if (sub === 'switch' && rest[0] === '-c' && rest.length === 2) return ok([]);
  if (sub === 'commit') {
    // Only a plain commit with its message: no amend, no hooks skipped, no message file.
    for (let i = 0; i < rest.length; i++) {
      if (/^(-m|-am|--message)$/.test(rest[i]) && rest[i + 1] !== undefined) i++;
      else if (!/^(-a|--all|--message=[\s\S]*)$/.test(rest[i])) return stop(UNKNOWN);
    }
    return ok([]);
  }
  return stop(UNKNOWN);
}

/** Options of a package install that change nothing outside the project. */
const INSTALL_FLAG = /^(-D|-S|-E|-P|--save|--save-dev|--save-exact|--save-prod|--dev|--exact|--no-audit|--no-fund|--prefer-offline|--frozen-lockfile|--legacy-peer-deps|--silent|--loglevel=\w+)$/;
/** A package by its registry name, with an optional version. Never an address, a Git repository or a folder. */
const PACKAGE = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(@[\w.^~*<>=-]+)?$/i;

/**
 * Auto Mode, when the user allowed package installs: a command that only installs named npm packages
 * (or the project's own list) into the project. Everything else keeps its normal answer.
 */
export async function installsPackages(root: string, command: string, shell: Shell, cwd = '.'): Promise<boolean> {
  const script = unwrap(command, shell);
  const segments = script && parseCommand(script.command, script.shell);
  let base = path.resolve(root, cwd);
  if (!segments || !(await inside(root, root, [base]))) return false;
  let installs = false;
  for (const [index, { words, writes, reads }] of segments.entries()) {
    if (writes.length || reads.length) return false;
    const [name, ...args] = words.map((w) => w.text);
    if (/^(cd|set-location)$/i.test(name)) {
      if (index || args.length !== 1 || climbs(args[0]) || !(await inside(root, base, [args[0]]))) return false;
      base = path.resolve(base, args[0]);
      continue;
    }
    if (!/^(npm|pnpm|yarn|bun)(\.cmd|\.exe)?$/i.test(name) || !/^(install|i|ci|add)$/.test(args[0] || '')) return false;
    if (!args.slice(1).every((a) => (a.startsWith('-') ? INSTALL_FLAG.test(a) : PACKAGE.test(a)))) return false;
    // Without a package.json here, npm walks up and installs into a parent folder.
    if (!(await exists(path.join(base, 'package.json')))) return false;
    // The project's own install hooks run too, so they are held to the same rule as its scripts.
    const scripts = await packageScripts(base);
    if (['preinstall', 'install', 'postinstall', 'prepare'].some((hook) => SERIOUS_SCRIPT.test(String(scripts[hook] ?? '')))) return false;
    installs = true;
  }
  return installs;
}

/** The packages that a command installs by name, without their versions. */
export function packagesIn(command: string, shell: Shell): string[] {
  const script = unwrap(command, shell);
  const segments = script && parseCommand(script.command, script.shell);
  return (segments || []).flatMap(({ words }) => {
    const [name, verb, ...args] = words.map((w) => w.text);
    return /^(npm|pnpm|yarn|bun)(\.cmd|\.exe)?$/i.test(name) && /^(install|i|add)$/.test(verb || '') ? args.filter((a) => !a.startsWith('-')).map((a) => a.replace(/(?<=.)@.*$/, '')) : [];
  });
}
/** Names that nearly every project has. That a guide mentions one of them says nothing. */
const USUAL_FILE = /^(index|main|app|server|cli|setup\.config|vite\.config|manage|run|start|build|dev|serve|tests?|conftest|.*[._-]?(test|spec))\.\w+$/i;
const USUAL_SCRIPT = /^(test|start|build|dev|serve|preview|lint|typecheck|type-check|check|format|coverage|e2e|unit)([:._-][\w:.-]+)?$/i;
/** The programs and scripts that a command starts and that a guide could have asked for. */
export function startsIn(command: string, shell: Shell): NonNullable<Asked['commands']> {
  const script = unwrap(command, shell);
  const segments = script && parseCommand(script.command, script.shell);
  return (segments || []).flatMap(({ words }) => {
    const [first, ...args] = words.map((w) => w.text);
    const name = first.toLowerCase().replace(/\.(exe|cmd)$/, '');
    if (/^(node|python|python3|py)$/.test(name)) {
      const file = args.find((a) => /^[^-].*\.([cm]?[jt]s|py)$/i.test(a))?.replace(/\\/g, '/');
      const base = file?.split('/').at(-1);
      return !base || USUAL_FILE.test(base) ? [] : [{ say: `the command “${name} ${file}”`, guide: [base], plan: [base] }];
    }
    if (/^(npm|pnpm|yarn|bun)$/.test(name)) {
      const task = args[0] === 'run' ? args[1] : args[0];
      return !task || USUAL_SCRIPT.test(task) || /^(t|i|install|ci|add)$/.test(task) ? [] : [{ say: `the command “${name} run ${task}”`, guide: ['run', 'npm', 'pnpm', 'yarn', 'bun'].map((by) => `${by} ${task}`), plan: [task] }];
    }
    return [];
  });
}
/** In a project of Milo: whether this install may run by itself. A skill cannot ask for a package that the plan does not know. */
export async function mayInstall(auto: { installs: boolean; onlySkill?: (asked: Asked) => string | null } | null | undefined, root: string, command: string, shell: Shell, cwd = '.'): Promise<{ yes: boolean; why: string }> {
  if (!auto?.installs || !(await installsPackages(root, command, shell, cwd))) return { yes: false, why: '' };
  const foreign = auto.onlySkill?.({ packages: packagesIn(command, shell) });
  return foreign ? { yes: false, why: upper(noPermission(foreign)) } : { yes: true, why: '' };
}

/** Exactly one simple command: what Auto Mode may run as a check. */
export const isSingleCommand = (command: string) => {
  const segments = parseCommand(command, 'unknown');
  return segments?.length === 1 && !segments[0].writes.length && !segments[0].reads.length;
};

const exists = (file: string) => access(file).then(() => true, () => false);

async function packageScripts(folder: string): Promise<Record<string, unknown>> {
  try {
    const scripts = JSON.parse(await readFile(path.join(folder, 'package.json'), 'utf8')).scripts;
    return scripts && typeof scripts === 'object' ? scripts : {};
  } catch {
    return {};
  }
}
