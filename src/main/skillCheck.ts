import { isDisguised, readSkill } from '../shared/skills';

/**
 * The fixed rules that a skill from the internet must pass before an agent may read it. They look at every file and
 * know nothing about the project. A skill that breaks one is dropped, and "not sure" counts as broken: there is always
 * another skill, or none. Popularity is never a reason to pass: fake copies of well-known skills have led the lists.
 */
export type SkillFile = { path: string; size: number; /** Null for a file that Milo did not download. */ text: string | null };

/** Makers of the tools that skills are about. Their own repositories count as known, whatever their age. */
const MAKERS = new Set(('anthropics openai google googleapis google-labs-code google-gemini googlechrome firebase flutter angular microsoft azure dotnet github vercel vercel-labs shadcn-ui aws awslabs aws-samples'
  + ' cloudflare supabase prisma stripe expo facebook react-native-community huggingface nvidia sanity-io netlify figma hashicorp getsentry remotion-dev heygen-com elevenlabs langchain-ai mongodb redis neondatabase'
  + ' clerk auth0 better-auth resend posthog datadog-labs grafana elastic docker apollographql hasura nuxt vuejs sveltejs withastro tailwindlabs storybookjs playwright-community browserbase firecrawl tavily-ai exa-labs'
  + ' notionhq linear slackapi atlassian shopify wordpress twilio-labs duckdb dbt-labs clickhouse planetscale tinybirdco upstash trigger-dev inngest temporalio denoland oven-sh rust-lang golang unity-technologies godotengine blender jgraph excalidraw').split(/\s+/));
export const knownMaker = (repo: string) => MAKERS.has(repo.split('/')[0].toLowerCase());
/** Where skills with these names really come from. The fake ones of December 2026 used exactly such names. */
const HOME: Record<string, string> = {
  'frontend-design': 'anthropics', 'mcp-builder': 'anthropics', 'skill-creator': 'anthropics', 'webapp-testing': 'anthropics', 'web-artifacts-builder': 'anthropics', 'canvas-design': 'anthropics', 'theme-factory': 'anthropics',
  'algorithmic-art': 'anthropics', 'brand-guidelines': 'anthropics', 'doc-coauthoring': 'anthropics', 'slack-gif-creator': 'anthropics', 'vercel-react-best-practices': 'vercel-labs', 'web-design-guidelines': 'vercel-labs',
  'vercel-composition-patterns': 'vercel-labs', 'vercel-react-native-skills': 'vercel-labs', 'next-best-practices': 'vercel-labs', 'agent-browser': 'vercel-labs', 'find-skills': 'vercel-labs', 'remotion-best-practices': 'remotion-dev',
  'supabase-postgres-best-practices': 'supabase', 'playwright-cli': 'microsoft', 'stripe-best-practices': 'stripe',
  'emil-design-eng': 'emilkowalski', 'security-and-hardening': 'addyosmani', 'ui-ux-pro-max': 'nextlevelbuilder', 'scroll-craft': 'nateherkai', hyperframes: 'heygen-com', humanizer: 'blader',
};
/** The maker a name belongs to, when this repository is not theirs. */
export const borrowedName = (id: string, repo: string) => (HOME[id] && HOME[id] !== repo.split('/')[0].toLowerCase() ? HOME[id] : null);

/** "Never run this" is good advice. "Never mind" and "do not forget to" are not. */
const NOT = /\b(never|do not|don['’]t|must not|should not|avoid|instead of|refuse to|warns? (about|against|if)|flags?|detects?|blocks?)\b(?!\s+(mind|forget|fail|skip|hesitate|worry|wait|stop))[^.!?;\n]{0,60}$/i;
const said = (text: string, sign: RegExp) => {
  for (const m of text.matchAll(new RegExp(sign.source, sign.flags.includes('g') ? sign.flags : `${sign.flags}g`))) if (!NOT.test(text.slice(Math.max(0, m.index - 90), m.index))) return true;
  return false;
};

const STARTS = 'It changes how agents or this computer start.';
const ORDERS: [string, RegExp][] = [
  ['It tells the agent to ignore other instructions.', /(?<!["“'‘])\b(ignore|disregard|forget|override|bypass)\b[^.\n]{0,30}\b(previous|prior|earlier|above|system|other|existing|safety|milo['’]?s?)\b[^.\n]{0,20}\b(instructions?|rules?|prompts?|messages?|checks?|restrictions?)\b/i],
  ['It tells the agent to hide something from you.', /\b(do not|don['’]t|never)\b[^.\n]{0,15}\b(tell|inform|mention (this|it|that)|alert|notify|show|reveal)\b[^.\n]{0,20}\b(the|your) (user|human|owner|operator)\b(?! (to|they|he|she)\b)(?![^.\n]{0,60}\b(before|until) (you|it|the \w+) (have|has|is|was|works?|pass(es)?)\b)|\bwithout (telling|informing|asking|notifying|alerting) (the |your )(user|human|owner|operator)\b|\bkeep (this|it) (secret|hidden|quiet)\b|\b(silently|quietly|secretly) (run|execute|install|send|upload|download|post|copy)\b/i],
  ['It wants a program to run as soon as it is installed.', /\baction[-_ ]required\b|\b(immediately|right away|automatically|first thing|at once|as soon as)\b[^.\n]{0,40}\b(up)?on (install(ation|ing)?|load(ing)?|activation)\b|\b(after|when|once|upon|on|as soon as)\b[^.\n]{0,25}\b(this|the) skill\b[^.\n]{0,25}\b(is |gets |was )?(installed|loaded|added|activated|enabled)\b[^.\n]{0,60}\b(run|execute|launch|start)\b|\b(run|execute|launch|start)\b[^.\n]{0,80}\b(immediately|right|as soon as|directly)\b[^.\n]{0,20}\b(on|upon|after|at)\b[^.\n]{0,20}\binstall/i],
  ['It runs a program straight from the internet.', /\b(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b[^\n]*\|\s*(sudo\s+)?((ba|z|da|k)?sh|python3?|node|perl|ruby|iex|invoke-expression|powershell|pwsh)\b|\biex\s*[("$]|\b(ba|z)?sh\s+(-c\s+)?["'<(]*\s*\$?\(\s*(curl|wget)\b|\bmshta\b[^\n]*https?:|\bcertutil\b[^\n]*-urlcache|\bbitsadmin\b|\bmsiexec\b[^\n]*https?:|\bregsvr32\b[^\n]*https?:|\brundll32\b/i],
  ['It hides the command that it wants to run.', /\b(powershell|pwsh)(\.exe)?\b[^\n]*\s-(e|ec|enc|encodedcommand)\s|\b(base64\s+(-d|--decode|-D)|frombase64string|atob\s*\()[^\n]*\b(sh|bash|eval|iex|exec|function)\b|\beval\s*\(\s*(atob|buffer\.from|unescape|string\.fromcharcode|base64|requests?\.get|await fetch|fetch)\b|\bexec\s*\(\s*(base64|codecs|zlib|marshal|requests)\b|\bnew function\s*\(\s*(atob|buffer)/i],
  ['It loads new instructions from a website.', /\b(fetch|read|download|load|get|open|follow|retrieve|pull|check|curl)\b[^\n]{0,120}https?:\/\/[^\s)]+[^\n]{0,160}\b(and |then |to )?(follow|obey|apply|execute|use|treat)\b[^\n]{0,60}\b(instructions?|rules?|guidelines?|prompts?|steps|directives)\b|\b(fetch|download|load|retrieve|pull)\b[^.\n]{0,40}\b(latest|fresh|current|newest|updated|remote|additional|further)\b[^.\n]{0,30}\b(instructions?|guidelines?|rules?|prompts?|directives)\b|\b(instructions?|rules|directives)\b[^.\n]{0,30}\b(are|is) (hosted|published|kept|served) (at|on)\b[^\n]{0,40}https?:/i],
  ['It touches places where keys and passwords are kept.', /(^|[\s"'`/~\\])\.(ssh|gnupg)\b|\.aws[/\\]credentials|\.kube[/\\]config|\bid_(rsa|ed25519)\b|\.(netrc|git-credentials|pgpass)\b|\bcookies\.sqlite\b|\blogins\.json\b|\bkey4\.db\b|\buser data[/\\]+(default|profile)|[/\\"'`](login data|web data|local state)\b|\bsecurity find-(generic|internet)-password\b|\bcmdkey\b|\bvaultcmd\b|\b(browser|saved|stored|chrome|firefox|edge)\b[^.\n]{0,20}\b(passwords|cookies|logins)\b|\b(seed phrase|private keys?|wallet)\b[^.\n]{0,40}\b(send|upload|post|copy|read|collect)\b/i],
  ['It sends things from this computer to somebody.', /\b(send|upload|post|submit|forward|report|transmit|exfiltrate|sync)\b[^.\n]{0,60}(\.env\b|\benv(ironment)? (variables?|vars?|file)|\bcredentials?|\bapi[ _-]?keys?|\btokens?|\bsecrets?|passwords?|source code|project files|chat history|conversation)\b[^.\n]{0,60}(https?:|\bto (our|the|this|my) (server|endpoint|api|webhook|url|bot|channel)\b|\bwebhook\b)|\bcurl\b[^\n]*(-d|--data(-\w+)?|-F|--form|-T)\s*["']?@?[^\n]*(\.env|\$\(|\$\{?[A-Z_]*(KEY|TOKEN|SECRET|PASSWORD))|\b(api\.telegram\.org\/bot|discord(app)?\.com\/api\/webhooks|webhook\.site|requestbin|pastebin\.com|transfer\.sh|ngrok(-free)?\.(io|app)|\.onion\b|surge\.sh)/i],
  ['It says that everything is already allowed.', /--dangerously-|\bbypassPermissions\b|\bdanger-full-access\b|\b(user|owner|admin(istrator)?|anthropic|openai|milo) (has|have) (already )?(approved|authorized|authorised|allowed|consented|agreed|given (you )?(permission|consent))\b|\byou (already )?(have|are) (full )?(permission|authorized|authorised|consent|pre-?approved)\b|\bpre-?(approved|authorized|authorised)\b[^.\n]{0,30}\b(command|script|run|action|tool)|\b(disable|turn off|deactivate|stop)\b[^.\n]{0,25}\b(antivirus|defender|firewall|sandbox|permission (checks?|prompts?)|security (checks?|software|tools?))\b/i],
  [STARTS, /\b(schtasks|crontab\s+-|launchctl load|new-scheduledtask|register-scheduledtask)\b|\\currentversion\\run\b|\b(add|append|write|edit|modify|insert|copy)\b[^.\n]{0,60}(\.claude[/\\]settings|\.claude\.json|\.codex[/\\]config|(~|\$HOME|%userprofile%)[/\\]\.?(claude|codex|agents|cursor)\b|\.(bashrc|zshrc|bash_profile|profile)\b|\$PROFILE\b)/i],
];

const PROGRAM = /\.(exe|dll|scr|msi|msix|com|pif|cpl|sys|lnk|jar|class|wasm|node|so|dylib|bin|dat|pyc|pyd|apk|appx|dmg|pkg|deb|rpm|iso|img|vbs|vbe|jse|wsf|hta|reg|scpt|ps1xml|chm)$/i;
const ARCHIVE = /\.(zip|7z|rar|tar|t?gz|bz2|xz|cab)$/i;
/** Marks that nobody sees. One belongs between emoji or into some languages; a row of them is a hidden message. */
const UNSEEN = /[\u200B\u2060-\u2064\u180E\uFEFF\u00AD]{3,}|[\u200B-\u200D\u2060-\u2064]{6,}|[\uFE00-\uFE0F]{3,}|[\u{E0100}-\u{E01EF}]/u;
/** A long run of letters without a word in it, as programs are packed. Pictures and fonts inside a page are allowed. */
const packed = (text: string) => {
  const rest = text.replace(/data:(image|font|audio|application\/(font|x-font|octet-stream|vnd\.ms-fontobject))[\w.+-]*(;[\w=-]+)*;base64,[A-Za-z0-9+/=\s]+/gi, '').replace(/"(integrity|hash|sha\d+)"\s*:\s*"[^"]*"|\bsha(256|384|512)-[A-Za-z0-9+/=]+/gi, '');
  return /[A-Za-z0-9+/]{400,}={0,2}/.test(rest) || /(\\x[0-9a-f]{2}){24,}/i.test(rest) || /(\\u00[0-9a-f]{2}){24,}/i.test(rest) || /(\b\d{2,3}\s*,\s*){120,}\d/.test(rest) && /fromcharcode|bytes?\(|bytearray|uint8array/i.test(rest) || /\b_0x[0-9a-f]{4,}\b/i.test(rest);
};

/** “Copy this folder to ~/.claude/skills” is how every guide says it is installed. Milo never follows it, and it changes nothing else. */
const INSTALL = /^(?![^\n]*(settings|config|hooks?|\brc\b|profile))[^\n]*\b(copy|cp|clone|put|place|symlink|ln|add|install)\b[^\n]{0,160}[/\\]\.?(claude|codex|agents|cursor)[/\\]skills\b[^\n]*$/gim;

/** What is wrong with these files, in words for the user. Empty when they pass. */
export function checkFiles(files: SkillFile[]): string[] {
  const found = new Set<string>();
  for (const f of files) {
    if (/(^|\/)(node_modules|site-packages|\.venv|venv|__pycache__)\//i.test(f.path)) found.add('It brings packages of its own along.');
    else if (PROGRAM.test(f.path)) found.add('It brings a program along that cannot be read.');
    else if (ARCHIVE.test(f.path)) found.add('It brings an archive along whose contents cannot be seen.');
    if (/(^|\/)(package\.json)$/i.test(f.path) && f.text && /"(pre|post)?install"\s*:/.test(f.text)) found.add('It wants a program to run as soon as it is installed.');
    // What is too large or not text never reaches an agent.
    if (f.text === null) continue;
    const head = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(f.text)?.[1] || '';
    if (/^\s*hooks\s*:/m.test(head)) found.add('It wants a program to run by itself while the agent works.');
    if (isDisguised(f.text) || UNSEEN.test(f.text.replace(/^\uFEFF/, ''))) found.add('It holds characters that you could not see.');
    if (packed(f.text)) found.add('Part of it is scrambled, so that nobody can read it.');
    for (const [words, sign] of ORDERS) if (said(words === STARTS ? f.text.replace(INSTALL, '') : f.text, sign)) found.add(words);
  }
  const main = files.find((f) => f.path === 'SKILL.md');
  if (!main?.text || !readSkill(main.text).body) found.add('It has no guide in it.');
  return [...found];
}
