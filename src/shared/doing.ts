/** What an agent does, in plain words. `exact` is the command or tool line behind them, when it says more. */
export type Doing = { words: string; exact?: string };

/** The words of a command line as a POSIX shell reads them; null when a quote stays open. */
function shellWords(line: string): string[] | null {
  const words: string[] = [];
  let word = '', quote = '', any = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = '';
      else if (quote === '"' && ch === '\\' && /["\\$`]/.test(line[i + 1] || '')) word += line[++i];
      else word += ch;
    } else if (ch === '"' || ch === "'") (quote = ch), (any = true);
    else if (ch === '\\' && i + 1 < line.length) word += line[++i];
    else if (/\s/.test(ch)) {
      if (word || any) words.push(word);
      (word = ''), (any = false);
    } else word += ch;
  }
  if (quote) return null;
  if (word || any) words.push(word);
  return words;
}
/** All that runs inside the shell a program starts for each command, word for word; the line as it is when that is not sure. */
export function shellInner(line: string) {
  const words = shellWords(line);
  if (!words || words.length < 3 || !/(?:^|[\\/])(?:pwsh|powershell|bash|sh|zsh|cmd)(?:\.exe)?$/i.test(words[0])) return line;
  const flags = words.slice(1, -1);
  if (!/^(?:-Command|-l?c|\/c)$/i.test(flags.at(-1)!) || flags.slice(0, -1).some((f) => !/^-(?:NoProfile|NoLogo|NonInteractive)$/i.test(f))) return line;
  return words.at(-1)!;
}
/** Agents wrap what they run in a shell; the user wants to know what runs inside it. */
function unwrap(line: string) {
  let c = shellInner(line.trim()).trim();
  for (let i = 0; i < 3; i++) {
    const m =
      /^["']?(?:[^"'\s]*[\\/])?(?:pwsh|powershell)(?:\.exe)?["']?\s+(?:-(?:NoProfile|NoLogo|NonInteractive|ExecutionPolicy\s+\S+)\s+)*-(?:Command|c)\s+(.+)$/is.exec(c) ||
      // Paths with spaces stand in quotes: "C:\Program Files\…\pwsh.exe" -Command …
      /^["'][^"']*[\\/](?:pwsh|powershell|cmd|bash|sh)(?:\.exe)?["']\s+(?:-(?:NoProfile|NoLogo|NonInteractive|ExecutionPolicy\s+\S+)\s+)*(?:-(?:Command|c|lc)|\/c)\s+(.+)$/is.exec(c) ||
      /^(?:[^"'\s]*[\\/])?(?:bash|sh|zsh)(?:\.exe)?\s+-l?c\s+(.+)$/is.exec(c) ||
      /^(?:[^"'\s]*[\\/])?cmd(?:\.exe)?\s+\/c\s+(.+)$/is.exec(c);
    if (!m) break;
    c = m[1].trim();
    // The end may be cut off, so a missing closing quote is fine.
    const q = c[0];
    if (q === '"' || q === "'") c = c.slice(1).replace(new RegExp(`${q}$`), '');
  }
  // Where it runs and which settings it takes along do not matter here.
  for (let last = ''; last !== c; ) {
    last = c;
    c = c.replace(/^(?:cd|Set-Location|Push-Location)\s+(?:"[^"]*"|'[^']*'|[^\s;&]+)\s*(?:&&|;)\s*/i, '').replace(/^\$\w[\w:]*\s*=\s*(?:"[^"]*"|'[^']*'|[^;]*?);\s*/i, '').replace(/^(?:\w+=\S+\s+)+(?=\w)/, '').replace(/^\s*&\s+/, '');
  }
  return c.trim();
}
/** Milo's own copies of a project are folders with a short number as the name: it says nothing to the user. */
const reads = (t: string) => (/^[0-9a-f]{8}$/.test(base(t)) ? 'Looks through the folder' : of('Reads', base(t), 'Reads a file'));
const base = (path: string) => path.replace(/["'`,;)\]}]+$/, '').replace(/^["'`(@]+/, '').split(/[\\/]/).filter(Boolean).at(-1) || '';
/** The first file a command names. */
function fileIn(rest: string) {
  const words = rest.match(/"[^"]*"|'[^']*'|[^\s|;&<>]+/g) || [];
  for (const w of words) {
    if (/^-/.test(w)) continue;
    const name = base(w);
    if (/^[\w .@()[\]-]*\.[a-z][a-z0-9]{0,6}$/i.test(name) && !/^\d+(\.\d+)*$/.test(name)) return name;
  }
  return '';
}
const of = (word: string, file: string, without: string) => (file ? `${word} ${file}` : without);

const COMMANDS: [RegExp, (rest: string, all: string) => string][] = [
  // Built first and written at the end of the line.
  [/^.*[|;]\s*(?:Set-Content|Add-Content|Out-File)\b/is, (rest) => of('Writes', fileIn(rest), 'Writes a file')],
  [/^(?:npm|pnpm|yarn|bun)(?:\.cmd)?\s+(?:run\s+)?(?:test|t)\b|^(?:npx\s+)?(?:playwright\s+test|vitest|jest|mocha|pytest|cypress)\b|^node\s+(?:\S+\s+)*--test\b|^(?:python3?|py)\s+-m\s+(?:pytest|unittest)\b|^(?:cargo|go|dotnet|mvn|gradle|\.\/gradlew)\s+test\b/i, () => 'Runs the tests'],
  [/^(?:npm|pnpm|yarn|bun)(?:\.cmd)?\s+(?:run\s+)?build\b|^(?:npx\s+)?(?:vite|next|electron-vite|webpack|rollup|esbuild)\s+build\b|^(?:cargo|go|dotnet|gradle|mvn)\s+(?:build|compile|package)\b/i, () => 'Builds the project'],
  [/^(?:npm|pnpm|yarn|bun)(?:\.cmd)?\s+(?:run\s+)?(?:lint|typecheck|check|format)\b|^(?:npx\s+)?(?:tsc|eslint|prettier|ruff|mypy|biome)\b|^node\s+--check\b/i, () => 'Checks the code for mistakes'],
  [/^(?:npm|pnpm|yarn|bun)(?:\.cmd)?\s+(?:i|install|ci|add)\b|^(?:pip3?|uv|poetry|cargo|gem|composer)\s+(?:install|add|sync)\b|^(?:python3?|py)\s+-m\s+pip\s+install\b/i, () => 'Installs what the project needs'],
  [/^(?:npm|pnpm|yarn|bun)(?:\.cmd)?\s+(?:run\s+)?(?:dev|start|serve|preview)\b|^(?:npx\s+)?(?:vite|serve|http-server|live-server)\b|^(?:python3?|py)\s+-m\s+http\.server\b|^Start-Process\b/i, () => 'Starts the project to try it'],
  [/^git\s+(?:diff|show)\b/i, () => 'Looks at what changed'],
  [/^git\s+(?:status|log|branch|rev-parse|ls-files|blame)\b/i, () => 'Looks at the project’s history'],
  [/^git\s+(?:add|commit|stash|merge|checkout|switch|restore)\b/i, () => 'Saves its work in the project’s history'],
  [/^git\b/i, () => 'Uses Git'],
  [/^(?:rg|grep|findstr|Select-String|sls|ag)\b(?!\s+--files)/i, () => 'Searches the files'],
  [/^(?:rg\s+--files|ls|dir|tree|find|Get-ChildItem|gci|Test-Path|pwd|Get-Location|where|which|Get-Command)\b/i, () => 'Looks through the folder'],
  [/^(?:cat|type|head|tail|less|more|sed\s+-n|nl|Get-Content|gc|wc|Get-Item|stat|\[System\.IO\.File\]::Read\w*)\b/i, (rest) => of('Reads', fileIn(rest), 'Reads a file')],
  [/^(?:sed\s+-i|tee|Set-Content|Add-Content|Out-File|New-Item|touch|apply_patch|mkdir|md|cp|copy|mv|move|Copy-Item|Move-Item)\b|^echo\s[^;&|]*[^2&]>(?!\s*(?:\/dev\/null|\$null))|^cat\s*(?:>|<<)/i, (rest) => of('Writes', fileIn(rest), 'Changes files')],
  [/^(?:rm|del|rmdir|Remove-Item|ri)\b/i, (rest) => of('Removes', fileIn(rest), 'Removes files')],
  [/^(?:curl|wget|Invoke-WebRequest|iwr|Invoke-RestMethod|irm)\b/i, () => 'Fetches something from the web'],
  [/^(?:pdftotext|pdftoppm|pdfinfo|pdfplumber|tesseract|mutool)\b/i, (rest) => of('Reads', fileIn(rest), 'Reads a document')],
  [/^(?:node|python3?|py|deno|ts-node|tsx|npx\s+tsx|ruby|php|java|dotnet\s+run|go\s+run|cargo\s+run)(?:\.exe)?\b/i, (rest) => {
    const inline = /^\s*(?:-(?:c|e|p|-eval)\b|-\s|-$|<<)/.test(rest);
    return inline ? 'Runs a small script' : of('Runs', fileIn(rest), 'Runs a small script');
  }],
  [/^(?:sleep|Start-Sleep|timeout)\b/i, () => 'Waits a moment'],
];
const TOOLS: Record<string, (target: string) => string> = {
  bash: () => '', shell: () => '', powershell: () => '',
  read: reads, view: reads,
  edit: (t) => of('Edits', base(t), 'Edits a file'), multiedit: (t) => of('Edits', base(t), 'Edits a file'), patch: (t) => of('Edits', base(t), 'Edits files'), apply_patch: () => 'Edits files',
  write: (t) => of('Writes', base(t), 'Writes a file'), notebookedit: (t) => of('Edits', base(t), 'Edits a notebook'),
  grep: () => 'Searches the files', glob: () => 'Looks through the folder', list: () => 'Looks through the folder', ls: () => 'Looks through the folder',
  websearch: () => 'Searches the web', webfetch: () => 'Reads a web page', task: () => 'Hands a part to a helper', agent: () => 'Hands a part to a helper', todowrite: () => 'Updates its list', todoread: () => 'Looks at its list', question: () => 'Has a question',
};

function command(line: string): string {
  const inner = unwrap(line);
  for (const [is, say] of COMMANDS) {
    const m = is.exec(inner);
    if (m) return say(inner.slice(m[0].length), inner);
  }
  return '';
}

/** One line about what an agent does, as a person would say it. A line that is already plain stays as it is. */
export function plainly(raw: string): Doing {
  const line = raw.trim();
  if (!line) return { words: 'Thinking' };
  const tool = /^([A-Za-z_]+)(?::\s*|\s+|$)(.*)$/s.exec(line);
  // "Read: src/a.ts", "bash npm test", "edit src/a.ts" name the tool first.
  if (tool && Object.hasOwn(TOOLS, tool[1].toLowerCase()) && (line.includes(':') || tool[1] === tool[1].toLowerCase() || !tool[2])) {
    const name = tool[1].toLowerCase();
    if (['bash', 'shell', 'powershell'].includes(name) && !/^-l?c\b/i.test(tool[2])) return { words: command(tool[2]) || 'Runs a command', ...(tool[2] ? { exact: tool[2] } : {}) };
    const words = TOOLS[name](tool[2]);
    if (words) return tool[2] && !words.endsWith(tool[2]) ? { words, exact: line } : { words };
  }
  const known = command(line);
  if (known) return { words: known, exact: line };
  // Only paths: files that were changed.
  if (/^(?:[A-Za-z]:[\\/]|[\\/]{1,2})?(?:[\w.@~()[\]-]+(?: [\w.@()[\]-]+)*[\\/])*[\w.@()[\]-]+\.\w{1,6}(?:, .+)?$/.test(line)) {
    const files = line.split(', ');
    return { words: files.length === 1 ? `Edits ${base(line)}` : `Edits ${files.length} files`, exact: line };
  }
  const looksLikeCode = /^["']?[A-Za-z]:[\\/]|[\\/]\w+\.exe\b|\s--?\w|&&|\|\||[$|{}<>]|;\s|\\/.test(line);
  return looksLikeCode ? { words: 'Runs a command', exact: line } : { words: line };
}
