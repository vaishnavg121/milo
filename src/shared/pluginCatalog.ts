/**
 * Milo's plugin catalog (v0.10.5). Each entry was checked on 2026-11-28 before it was listed:
 * - remote servers: an MCP initialize request; no-sign-in servers answered and listed their tools
 *   with the official MCP SDK, sign-in servers answered 401 with an OAuth challenge
 *   (WWW-Authenticate with resource_metadata), which is how MCP authorization starts;
 * - local servers: the package's current version, license and repository in the npm registry.
 * "official" means published by the service's own company; "reference" means the MCP project's own
 * reference servers; "third-party" is never presented as endorsed. Listing is not installing:
 * nothing runs until you add it and confirm what it starts.
 */
import { MEDIA, MEDIA_CHECKED } from './media';
import type { PluginCapability, PluginSetting, PluginTransport, PluginTrust } from './plugins';

export type CatalogCategory = 'development' | 'documentation' | 'browser' | 'research' | 'academic' | 'design' | 'database' | 'deployment' | 'productivity' | 'finance' | 'knowledge' | 'testing';
export type CatalogEntry = {
  id: string;
  name: string;
  publisher: string;
  trust: PluginTrust;
  category: CatalogCategory;
  description: string;
  homepage: string;
  repository?: string;
  license?: string;
  install: { transport: PluginTransport; command?: string; args?: string[]; url?: string; env?: PluginSetting[]; headers?: PluginSetting[] };
  /** none: works without an account; api-key / token: a key you paste (kept in Windows DPAPI storage); oauth: sign in through the service. */
  auth: 'none' | 'api-key' | 'token' | 'oauth' | 'cli-login';
  authNote: string;
  /** Where to get the key or token (the service's own page). */
  keyUrl?: string;
  capabilities: PluginCapability[];
  /** What must already be on this computer. */
  requires?: string;
  availability: 'available' | 'unavailable';
  note?: string;
  verified: { at: string; how: string };
};

/**
 * Plugin suggestions from what you are writing (v0.10.6): a reviewed catalog entry whose subject the
 * draft clearly names, when no installed plugin covers it. A hint with a link to Plugins only;
 * nothing is installed, enabled or sent.
 */
const INTENTS: [RegExp, string][] = [
  [/\bfigma\b/i, 'figma'],
  [/\barxiv\b|\b(research|scientific|academic) papers?\b|\bpreprints?\b/i, 'arxiv'],
  [/\bpubmed\b|\bsemantic scholar\b|\bbiorxiv\b|\bmedrxiv\b/i, 'paper-search'],
  [/\bzotero\b/i, 'zotero'],
  [/\bgithub\b.*\b(issues?|pull requests?|prs?|repos?|repositor(y|ies))\b|\b(issues?|pull requests?)\b.*\bgithub\b/i, 'github'],
  [/\bnotion\b/i, 'notion'],
  [/\b(jira|confluence)\b/i, 'atlassian'],
  [/\blinear (issues?|tickets?)\b/i, 'linear'],
  [/\bmongo(db)?\b/i, 'mongodb'],
  [/\bsupabase\b/i, 'supabase'],
  [/\bstripe\b/i, 'stripe'],
  [/\bsentry\b/i, 'sentry'],
  [/\b(library|framework|package) docs\b|\blatest docs\b|\bup-to-date documentation\b/i, 'context7'],
  [/\bhugging ?face\b/i, 'huggingface'],
  [/\btodoist\b/i, 'todoist'],
  [/\bcanva\b/i, 'canva'],
  [/\baudacity\b/i, 'audacity'],
  [/\bblender\b/i, 'blender'],
  [/\bdavinci resolve\b/i, 'davinci-resolve'],
];
/** The version that was checked, from its start command. A commit is shown short. */
export const pinnedVersion = (entry: CatalogEntry | null | undefined) => entry?.install.args?.find((a) => /@\d/.test(a))?.split('@').pop()!.split('#')[0].slice(0, 12) || null;
export function suggestPlugins(text: string, installed: Set<string | null>, limit = 2): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  for (const [re, id] of INTENTS) {
    if (out.length >= limit || !re.test(text) || installed.has(id)) continue;
    const entry = PLUGIN_CATALOG.find((e) => e.id === id && e.availability === 'available');
    if (entry && !out.includes(entry)) out.push(entry);
  }
  return out;
}

export const catalogCategoryLabel: Record<CatalogCategory, string> = {
  development: 'Development',
  documentation: 'Documentation',
  browser: 'Browser',
  research: 'Research',
  academic: 'Academic',
  design: 'Design',
  database: 'Database',
  deployment: 'Deployment',
  productivity: 'Productivity',
  finance: 'Finance',
  knowledge: 'Knowledge',
  testing: 'Testing',
};

const AT = '2026-11-28';
const live = (tools: string) => ({ at: AT, how: `Connected with the MCP SDK; listed tools: ${tools}` });
const oauth = { at: AT, how: 'Answered 401 with an OAuth challenge (resource_metadata), as MCP authorization requires' };
const npm = (pkg: string, version: string, license: string) => ({ at: AT, how: `npm registry: ${pkg}@${version}, ${license}` });
const AT2 = '2026-11-29';
const V2 = (how: string) => ({ at: AT2, how });
const oauth2 = { at: AT2, how: 'Answered 401 with an OAuth challenge (resource_metadata), as MCP authorization requires' };
const pypi = (pkg: string, version: string, license: string) => ({ at: AT2, how: `PyPI: ${pkg} ${version}, ${license}` });

export const PLUGIN_CATALOG: CatalogEntry[] = [
  {
    id: MEDIA, name: 'Milo media', publisher: 'Milo', trust: 'official', category: 'design',
    description: 'Pictures, short videos, music, spoken texts and small sounds for a project, and cutting, joining, mixing and converting its sounds and videos.',
    homepage: 'https://github.com/vaishnavg121/Milo',
    install: { transport: 'milo' },
    auth: 'none', authNote: 'No account for what is made on this computer. Speech, music and videos need one download each, and pictures a free key or a download: Settings > AI & Agents > Pictures, voice and video.',
    capabilities: ['modify-files', 'network'], availability: 'available', verified: { at: MEDIA_CHECKED, how: 'Part of Milo, tested with it' },
  },
  // ------------------------------------------------------------------ development
  {
    id: 'github', name: 'GitHub', publisher: 'GitHub', trust: 'official', category: 'development',
    description: 'Repositories, issues, pull requests, code search and Actions through GitHub’s remote MCP server.',
    homepage: 'https://github.com/github/github-mcp-server', repository: 'https://github.com/github/github-mcp-server', license: 'MIT',
    install: { transport: 'http', url: 'https://api.githubcopilot.com/mcp/', headers: [{ name: 'Authorization', secret: true, required: true, description: 'Bearer followed by a GitHub personal access token (fine-grained, with only the repositories it needs).' }] },
    auth: 'token', authNote: 'A fine-grained personal access token, sent as “Bearer <token>”. Give it read-only scopes unless agents should change repositories.', keyUrl: 'https://github.com/settings/personal-access-tokens/new',
    capabilities: ['read-repositories', 'modify-repositories', 'network'], availability: 'available', verified: { at: AT, how: 'Answered 401 Bearer (token required)' },
  },
  {
    id: 'gitlab', name: 'GitLab', publisher: 'GitLab', trust: 'official', category: 'development',
    description: 'Issues, merge requests and pipelines on gitlab.com through GitLab’s MCP endpoint.',
    homepage: 'https://docs.gitlab.com/user/gitlab_duo/model_context_protocol/mcp_server/',
    install: { transport: 'http', url: 'https://gitlab.com/api/v4/mcp' },
    auth: 'oauth', authNote: 'Sign in with GitLab in your browser (OAuth, scope “mcp”).',
    capabilities: ['read-repositories', 'modify-repositories', 'network'], availability: 'available', verified: oauth,
  },
  {
    id: 'deepwiki', name: 'DeepWiki', publisher: 'Cognition', trust: 'official', category: 'development',
    description: 'Ask questions about public GitHub repositories and read their generated documentation.',
    homepage: 'https://docs.devin.ai/work-with-devin/deepwiki-mcp',
    install: { transport: 'http', url: 'https://mcp.deepwiki.com/mcp' },
    auth: 'none', authNote: 'No account needed for public repositories.',
    capabilities: ['read-repositories', 'documentation', 'network'], availability: 'available', verified: live('ask_wiki_question, read_wiki_contents, read_wiki_structure'),
  },
  {
    id: 'filesystem', name: 'Filesystem', publisher: 'Model Context Protocol', trust: 'reference', category: 'development',
    description: 'Read and write files inside the folders you list (the MCP project’s reference server).',
    homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem', license: 'MIT',
    install: { transport: 'stdio', command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem@2.4.1', '.'] },
    auth: 'none', authNote: 'No account. It can reach only the folders in its arguments (the open folder by default).',
    capabilities: ['read-files', 'modify-files'], requires: 'Node.js (npx)', availability: 'available', verified: npm('@modelcontextprotocol/server-filesystem', '2.4.1', 'MIT'),
  },
  // ------------------------------------------------------------------ documentation
  {
    id: 'context7', name: 'Context7', publisher: 'Upstash', trust: 'official', category: 'documentation',
    description: 'Current, version-specific documentation and code examples for libraries and frameworks.',
    homepage: 'https://context7.com', repository: 'https://github.com/upstash/context7', license: 'MIT',
    install: { transport: 'http', url: 'https://mcp.context7.com/mcp', headers: [{ name: 'CONTEXT7_API_KEY', secret: true, required: false, description: 'Optional: a Context7 API key for higher rate limits.' }] },
    auth: 'none', authNote: 'Works without an account; an optional API key raises the rate limit.',
    capabilities: ['documentation', 'network'], availability: 'available', verified: live('resolve-library-id, query-docs'),
  },
  {
    id: 'microsoft-learn', name: 'Microsoft Learn', publisher: 'Microsoft', trust: 'official', category: 'documentation',
    description: 'Search and read official Microsoft documentation and code samples.',
    homepage: 'https://learn.microsoft.com/training/support/mcp',
    install: { transport: 'http', url: 'https://learn.microsoft.com/api/mcp' },
    auth: 'none', authNote: 'No account needed.',
    capabilities: ['documentation', 'network'], availability: 'available', verified: live('microsoft_docs_search, microsoft_code_sample_search, microsoft_docs_fetch'),
  },
  {
    id: 'cloudflare-docs', name: 'Cloudflare Docs', publisher: 'Cloudflare', trust: 'official', category: 'documentation',
    description: 'Search Cloudflare’s developer documentation.',
    homepage: 'https://developers.cloudflare.com/agents/model-context-protocol/mcp-servers-for-cloudflare/',
    install: { transport: 'http', url: 'https://docs.mcp.cloudflare.com/mcp' },
    auth: 'none', authNote: 'No account needed.',
    capabilities: ['documentation', 'network'], availability: 'available', verified: live('search_cloudflare_documentation, migrate_pages_to_workers_guide'),
  },
  // ------------------------------------------------------------------ browser and research
  {
    id: 'playwright', name: 'Playwright', publisher: 'Microsoft', trust: 'official', category: 'browser',
    description: 'Browser automation through accessibility snapshots: navigate, click, fill forms, take screenshots.',
    homepage: 'https://github.com/microsoft/playwright-mcp', repository: 'https://github.com/microsoft/playwright-mcp', license: 'Apache-2.0',
    install: { transport: 'stdio', command: 'npx', args: ['-y', '@playwright/mcp@0.0.86', '--isolated'] },
    auth: 'none', authNote: 'No account. It drives a separate browser profile (--isolated), not your own browser.',
    capabilities: ['browser', 'network'], requires: 'Node.js (npx) and a Chromium-based browser', availability: 'available', verified: npm('@playwright/mcp', '0.0.86', 'Apache-2.0'),
  },
  {
    id: 'chrome-devtools', name: 'Chrome DevTools', publisher: 'Google (Chrome DevTools)', trust: 'official', category: 'browser',
    description: 'Inspect and debug pages in Chrome: performance traces, network, console and DOM.',
    homepage: 'https://github.com/ChromeDevTools/chrome-devtools-mcp', license: 'Apache-2.0',
    install: { transport: 'stdio', command: 'npx', args: ['-y', 'chrome-devtools-mcp@1.14.0', '--isolated'] },
    auth: 'none', authNote: 'No account. Uses a separate, temporary Chrome profile (--isolated).',
    capabilities: ['browser', 'network'], requires: 'Node.js (npx) and Google Chrome', availability: 'available', verified: npm('chrome-devtools-mcp', '1.14.0', 'Apache-2.0'),
  },
  {
    id: 'exa', name: 'Exa', publisher: 'Exa', trust: 'official', category: 'research',
    description: 'Web search and page retrieval for research.',
    homepage: 'https://docs.exa.ai/reference/exa-mcp',
    install: { transport: 'http', url: 'https://mcp.exa.ai/mcp' },
    auth: 'none', authNote: 'Works without an account at a limited rate.',
    capabilities: ['network'], availability: 'available', verified: live('web_search_exa, web_fetch_exa'),
  },
  {
    id: 'brave-search', name: 'Brave Search', publisher: 'Brave', trust: 'official', category: 'research',
    description: 'Web, news and image search with the Brave Search API.',
    homepage: 'https://github.com/brave/brave-search-mcp-server', license: 'MIT',
    install: { transport: 'stdio', command: 'npx', args: ['-y', '@brave/brave-search-mcp-server@2.2.0'], env: [{ name: 'BRAVE_API_KEY', secret: true, required: true, description: 'Your Brave Search API key.' }] },
    auth: 'api-key', authNote: 'A Brave Search API key (from the Brave Search API dashboard).', keyUrl: 'https://api-dashboard.search.brave.com/app/keys',
    capabilities: ['network'], requires: 'Node.js (npx)', availability: 'available', verified: npm('@brave/brave-search-mcp-server', '2.2.0', 'MIT'),
  },
  // ------------------------------------------------------------------ design
  {
    id: 'figma', name: 'Figma', publisher: 'Figma', trust: 'official', category: 'design',
    description: 'Design context from Figma files: frames, components, variables and code connect.',
    homepage: 'https://help.figma.com/hc/en-us/articles/32132100833559',
    install: { transport: 'http', url: 'https://mcp.figma.com/mcp' },
    auth: 'oauth', authNote: 'Sign in with Figma in your browser. Figma may allow its remote server only for clients it has approved; if sign-in is refused, use Figma desktop below.',
    capabilities: ['design', 'network'], availability: 'available', verified: oauth,
  },
  {
    id: 'figma-desktop', name: 'Figma desktop (Dev Mode)', publisher: 'Figma', trust: 'official', category: 'design',
    description: 'The MCP server built into the Figma desktop app, for the file you have open.',
    homepage: 'https://help.figma.com/hc/en-us/articles/32132100833559',
    install: { transport: 'http', url: 'http://127.0.0.1:3845/mcp' },
    auth: 'none', authNote: 'Turn on the desktop MCP server in Figma (Dev Mode). No sign-in in Milo.',
    capabilities: ['design'], requires: 'The Figma desktop app with its MCP server enabled', availability: 'available', verified: { at: AT, how: 'Documented by Figma; not running on this computer, so not connected here' },
  },
  // ------------------------------------------------------------------ database and backend
  {
    id: 'supabase', name: 'Supabase', publisher: 'Supabase', trust: 'official', category: 'database',
    description: 'Projects, tables, SQL, migrations and logs. Add ?read_only=true to the address to keep it read-only.',
    homepage: 'https://supabase.com/docs/guides/getting-started/mcp', license: 'Apache-2.0',
    install: { transport: 'http', url: 'https://mcp.supabase.com/mcp?read_only=true' },
    auth: 'oauth', authNote: 'Sign in with Supabase in your browser.',
    capabilities: ['read-databases', 'modify-databases', 'network'], availability: 'available', verified: oauth,
  },
  {
    id: 'neon', name: 'Neon Postgres', publisher: 'Neon', trust: 'official', category: 'database',
    description: 'Serverless Postgres: projects, branches and SQL.',
    homepage: 'https://neon.com/docs/ai/neon-mcp-server',
    install: { transport: 'http', url: 'https://mcp.neon.tech/mcp' },
    auth: 'oauth', authNote: 'Sign in with Neon in your browser.',
    capabilities: ['read-databases', 'modify-databases', 'network'], availability: 'available', verified: oauth,
  },
  {
    id: 'firebase', name: 'Firebase', publisher: 'Google (Firebase)', trust: 'official', category: 'database',
    description: 'Firebase projects, Firestore, Auth and deployment through the Firebase CLI’s MCP server.',
    homepage: 'https://firebase.google.com/docs/cli/mcp-server', license: 'MIT',
    install: { transport: 'stdio', command: 'npx', args: ['-y', 'firebase-tools@15.37.0', 'mcp'] },
    auth: 'cli-login', authNote: 'Uses the Firebase CLI’s own sign-in (run “firebase login” yourself; Milo never reads its credentials).',
    capabilities: ['read-databases', 'modify-databases', 'deploy', 'network'], requires: 'Node.js (npx)', availability: 'available', verified: npm('firebase-tools', '15.37.0', 'MIT'),
  },
  {
    id: 'postgres', name: 'PostgreSQL (reference)', publisher: 'Model Context Protocol', trust: 'reference', category: 'database',
    description: 'The reference PostgreSQL server.',
    homepage: 'https://github.com/modelcontextprotocol/servers-archived',
    install: { transport: 'stdio', command: 'npx', args: [] },
    auth: 'none', authNote: '',
    capabilities: ['read-databases'], availability: 'unavailable', note: 'Archived by the MCP project and deprecated on npm (no security fixes), so Milo does not offer it. Use Supabase or Neon, or add your database vendor’s server as a custom server.',
    verified: { at: AT, how: 'npm registry: @modelcontextprotocol/server-postgres is deprecated (archived)' },
  },
  {
    id: 'sqlite', name: 'SQLite (reference)', publisher: 'Model Context Protocol', trust: 'reference', category: 'database',
    description: 'The reference SQLite server.',
    homepage: 'https://github.com/modelcontextprotocol/servers-archived',
    install: { transport: 'stdio', command: 'uvx', args: [] },
    auth: 'none', authNote: '',
    capabilities: ['read-databases'], availability: 'unavailable', note: 'Archived by the MCP project, so Milo does not offer it. A third-party package exists on npm but is not verified; add a server you trust as a custom server.',
    verified: { at: AT, how: 'Reference server archived; no maintained official package found' },
  },
  // ------------------------------------------------------------------ deployment and infrastructure
  {
    id: 'vercel', name: 'Vercel', publisher: 'Vercel', trust: 'official', category: 'deployment',
    description: 'Projects, deployments, logs and documentation on Vercel.',
    homepage: 'https://vercel.com/docs/mcp/vercel-mcp',
    install: { transport: 'http', url: 'https://mcp.vercel.com' },
    auth: 'oauth', authNote: 'Sign in with Vercel in your browser.',
    capabilities: ['deploy', 'documentation', 'network'], availability: 'available', verified: oauth,
  },
  {
    id: 'sentry', name: 'Sentry', publisher: 'Sentry', trust: 'official', category: 'deployment',
    description: 'Issues, errors, traces and releases from Sentry.',
    homepage: 'https://docs.sentry.io/product/sentry-mcp/', license: 'FSL-1.1-ALv2',
    install: { transport: 'http', url: 'https://mcp.sentry.dev/mcp' },
    auth: 'oauth', authNote: 'Sign in with Sentry in your browser.',
    capabilities: ['network'], availability: 'available', verified: oauth,
  },
  {
    id: 'docker', name: 'Docker MCP Toolkit', publisher: 'Docker', trust: 'official', category: 'deployment',
    description: 'Docker’s MCP gateway, which runs MCP servers you enable in Docker Desktop in containers.',
    homepage: 'https://docs.docker.com/ai/mcp-catalog-and-toolkit/',
    install: { transport: 'stdio', command: 'docker', args: ['mcp', 'gateway', 'run'] },
    auth: 'none', authNote: 'Docker Desktop with the MCP Toolkit turned on.',
    capabilities: ['execute-commands', 'network'], requires: 'Docker Desktop with MCP Toolkit', availability: 'available', note: 'Docker is not installed on this computer, so this was not connected here.',
    verified: { at: AT, how: 'Documented by Docker; docker not found on this computer' },
  },
  // ------------------------------------------------------------------ productivity
  {
    id: 'notion', name: 'Notion', publisher: 'Notion', trust: 'official', category: 'productivity',
    description: 'Search, read and update Notion pages and databases.',
    homepage: 'https://developers.notion.com/docs/mcp',
    install: { transport: 'http', url: 'https://mcp.notion.com/mcp' },
    auth: 'oauth', authNote: 'Sign in with Notion in your browser.',
    capabilities: ['send-messages', 'network'], availability: 'available', verified: oauth,
  },
  {
    id: 'linear', name: 'Linear', publisher: 'Linear', trust: 'official', category: 'productivity',
    description: 'Find, create and update Linear issues, projects and comments.',
    homepage: 'https://linear.app/docs/mcp',
    install: { transport: 'http', url: 'https://mcp.linear.app/mcp' },
    auth: 'oauth', authNote: 'Sign in with Linear in your browser.',
    capabilities: ['send-messages', 'network'], availability: 'available', verified: oauth,
  },
  {
    id: 'atlassian', name: 'Atlassian (Jira, Confluence)', publisher: 'Atlassian', trust: 'official', category: 'productivity',
    description: 'Jira issues and Confluence pages through Atlassian’s remote MCP server.',
    homepage: 'https://support.atlassian.com/atlassian-rovo-mcp-server/',
    install: { transport: 'http', url: 'https://mcp.atlassian.com/v1/mcp' },
    auth: 'oauth', authNote: 'Sign in with Atlassian in your browser.',
    capabilities: ['send-messages', 'network'], availability: 'available', verified: { at: AT, how: 'Answered with an OAuth invalid_token error before sign-in' },
  },
  {
    id: 'slack', name: 'Slack', publisher: 'Slack', trust: 'official', category: 'productivity',
    description: 'Search and post in Slack through Slack’s MCP server.',
    homepage: 'https://docs.slack.dev/ai/mcp-server/',
    install: { transport: 'http', url: 'https://mcp.slack.com/mcp' },
    auth: 'oauth', authNote: 'Sign in with Slack in your browser. Your workspace admin may need to allow it.',
    capabilities: ['send-messages', 'network'], availability: 'available', verified: oauth,
  },
  {
    id: 'google-workspace', name: 'Google Drive, Calendar and Gmail', publisher: 'Google', trust: 'official', category: 'productivity',
    description: 'Drive files, calendar events and mail.',
    homepage: 'https://developers.google.com/workspace',
    install: { transport: 'http', url: '' },
    auth: 'oauth', authNote: '',
    capabilities: ['send-messages', 'network'], availability: 'unavailable', note: 'No Google-provided MCP server for personal Drive, Calendar or Gmail could be verified, so Milo does not offer one. Third-party servers exist but would get access to your mail and files; add one only as a custom server you trust.',
    verified: { at: AT, how: 'No official endpoint or package found' },
  },
  // ------------------------------------------------------------------ testing
  {
    id: 'everything', name: 'MCP Everything (test server)', publisher: 'Model Context Protocol', trust: 'reference', category: 'testing',
    description: 'The MCP project’s test server: exercises tools, resources, prompts and sampling. Useful to check a setup.',
    homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/everything', license: 'MIT',
    install: { transport: 'stdio', command: 'npx', args: ['-y', '@modelcontextprotocol/server-everything@2.4.0'] },
    auth: 'none', authNote: 'No account.',
    capabilities: [], requires: 'Node.js (npx)', availability: 'available', verified: npm('@modelcontextprotocol/server-everything', '2.4.0', 'MIT'),
  },
  // ------------------------------------------------------------------ v0.10.6 additions (checked 2026-11-29)
  {
    id: 'huggingface', name: 'Hugging Face', publisher: 'Hugging Face', trust: 'official', category: 'research',
    description: 'Search models, datasets, Spaces and papers on the Hugging Face Hub.',
    homepage: 'https://huggingface.co/settings/mcp',
    install: { transport: 'http', url: 'https://huggingface.co/mcp', headers: [{ name: 'Authorization', secret: true, required: false, description: 'Optional: “Bearer” followed by a Hugging Face access token (read) for your own and gated repositories.' }] },
    auth: 'none', authNote: 'Works without an account for public data. An optional read token adds your own repositories.', keyUrl: 'https://huggingface.co/settings/tokens',
    capabilities: ['documentation', 'network'], availability: 'available', verified: V2('Answered initialize without an account (200)'),
  },
  {
    id: 'astro-docs', name: 'Astro Docs', publisher: 'Astro', trust: 'official', category: 'documentation',
    description: 'Search the current Astro framework documentation.',
    homepage: 'https://docs.astro.build/en/guides/build-with-ai/',
    install: { transport: 'http', url: 'https://mcp.docs.astro.build/mcp' },
    auth: 'none', authNote: 'No account needed.',
    capabilities: ['documentation', 'network'], availability: 'available', verified: V2('Answered initialize without an account (200)'),
  },
  {
    id: 'arxiv', name: 'arXiv', publisher: 'Joseph Blazick (community)', trust: 'third-party', category: 'academic',
    description: 'Search arXiv papers by topic, author or date, download them and read their full text.',
    homepage: 'https://github.com/blazickjp/arxiv-mcp-server', repository: 'https://github.com/blazickjp/arxiv-mcp-server', license: 'Apache-2.0',
    install: { transport: 'stdio', command: 'uvx', args: ['arxiv-mcp-server@0.8.2'] },
    auth: 'none', authNote: 'No account. Downloaded papers are saved in its own folder in your user profile.',
    capabilities: ['network', 'modify-files'], requires: 'uv (uvx)', availability: 'available', verified: pypi('arxiv-mcp-server', '0.8.2', 'Apache-2.0'),
  },
  {
    id: 'paper-search', name: 'Paper Search', publisher: 'OpenAGS (community)', trust: 'third-party', category: 'academic',
    description: 'Search and download papers from arXiv, PubMed, bioRxiv, medRxiv, Semantic Scholar and more.',
    homepage: 'https://github.com/openags/paper-search-mcp', repository: 'https://github.com/openags/paper-search-mcp', license: 'MIT',
    install: { transport: 'stdio', command: 'uvx', args: ['paper-search-mcp@0.1.4'] },
    auth: 'none', authNote: 'No account for the open sources it searches.',
    capabilities: ['network', 'modify-files'], requires: 'uv (uvx)', availability: 'available', verified: pypi('paper-search-mcp', '0.1.4', 'MIT'),
  },
  {
    id: 'zotero', name: 'Zotero', publisher: '54yyyu (community)', trust: 'third-party', category: 'academic',
    description: 'Search, read and annotate your Zotero library (the desktop app’s local API, or the web API).',
    homepage: 'https://github.com/54yyyu/zotero-mcp', repository: 'https://github.com/54yyyu/zotero-mcp', license: 'MIT AND AGPL-3.0-or-later',
    install: { transport: 'stdio', command: 'uvx', args: ['zotero-mcp-server@0.17.4', 'serve'], env: [{ name: 'ZOTERO_LOCAL', secret: false, required: false, value: 'true', description: 'true: read from the Zotero desktop app (Zotero 7, local API enabled in Settings → Advanced). false: use the web API key below.' }, { name: 'ZOTERO_API_KEY', secret: true, required: false, description: 'Only for the web API: a key from zotero.org/settings/keys.' }, { name: 'ZOTERO_LIBRARY_ID', secret: false, required: false, description: 'Only for the web API: your user or group library ID.' }] },
    auth: 'none', authNote: 'With the desktop app no key is needed. The web API needs a Zotero key.', keyUrl: 'https://www.zotero.org/settings/keys',
    capabilities: ['network', 'read-files'], requires: 'uv (uvx)', availability: 'available', verified: pypi('zotero-mcp-server', '0.17.4', 'MIT AND AGPL-3.0-or-later'),
  },
  {
    id: 'tavily', name: 'Tavily', publisher: 'Tavily', trust: 'official', category: 'research',
    description: 'Web search, extraction and crawling built for research agents.',
    homepage: 'https://docs.tavily.com/documentation/mcp', repository: 'https://github.com/tavily-ai/tavily-mcp', license: 'MIT',
    install: { transport: 'stdio', command: 'npx', args: ['-y', 'tavily-mcp@0.2.22'], env: [{ name: 'TAVILY_API_KEY', secret: true, required: true, description: 'Your Tavily API key (free tier available).' }] },
    auth: 'api-key', authNote: 'A Tavily API key from the Tavily dashboard. The free plan has a monthly search allowance.', keyUrl: 'https://app.tavily.com/home',
    capabilities: ['network'], requires: 'Node.js (npx)', availability: 'available', verified: npm('tavily-mcp', '0.2.22', 'MIT'),
  },
  {
    id: 'firecrawl', name: 'Firecrawl', publisher: 'Firecrawl', trust: 'official', category: 'browser',
    description: 'Scrape, crawl and extract web pages as clean Markdown or structured data.',
    homepage: 'https://docs.firecrawl.dev/mcp-server', repository: 'https://github.com/firecrawl/firecrawl-mcp-server', license: 'MIT',
    install: { transport: 'stdio', command: 'npx', args: ['-y', 'firecrawl-mcp@3.42.0'], env: [{ name: 'FIRECRAWL_API_KEY', secret: true, required: true, description: 'Your Firecrawl API key (starts with fc-).' }] },
    auth: 'api-key', authNote: 'A Firecrawl API key. The free plan includes a limited number of pages.', keyUrl: 'https://www.firecrawl.dev/app/api-keys',
    capabilities: ['network', 'browser'], requires: 'Node.js (npx)', availability: 'available', verified: npm('firecrawl-mcp', '3.42.0', 'MIT'),
  },
  {
    id: 'mongodb', name: 'MongoDB', publisher: 'MongoDB', trust: 'official', category: 'database',
    description: 'Query and inspect MongoDB databases and Atlas clusters. Added read-only; remove --readOnly to allow writes.',
    homepage: 'https://github.com/mongodb-js/mongodb-mcp-server', repository: 'https://github.com/mongodb-js/mongodb-mcp-server', license: 'Apache-2.0',
    install: { transport: 'stdio', command: 'npx', args: ['-y', 'mongodb-mcp-server@3.4.0', '--readOnly'], env: [{ name: 'MDB_MCP_CONNECTION_STRING', secret: true, required: true, description: 'A connection string (mongodb:// or mongodb+srv://) for a user with only the access agents need.' }] },
    auth: 'api-key', authNote: 'A connection string for the database. Use a read-only database user unless agents should change data.', keyUrl: 'https://www.mongodb.com/docs/manual/reference/connection-string/',
    capabilities: ['read-databases', 'network'], requires: 'Node.js (npx)', availability: 'available', verified: npm('mongodb-mcp-server', '3.4.0', 'Apache-2.0'),
  },
  {
    id: 'aws-docs', name: 'AWS Documentation', publisher: 'AWS Labs', trust: 'official', category: 'documentation',
    description: 'Search and read the AWS documentation and get recommendations for related pages.',
    homepage: 'https://awslabs.github.io/mcp/servers/aws-documentation-mcp-server', repository: 'https://github.com/awslabs/mcp', license: 'Apache-2.0',
    install: { transport: 'stdio', command: 'uvx', args: ['awslabs.aws-documentation-mcp-server@1.2.7'] },
    auth: 'none', authNote: 'No AWS account needed (public documentation).',
    capabilities: ['documentation', 'network'], requires: 'uv (uvx)', availability: 'available', verified: pypi('awslabs.aws-documentation-mcp-server', '1.2.7', 'Apache-2.0'),
  },
  {
    id: 'azure', name: 'Azure', publisher: 'Microsoft', trust: 'official', category: 'deployment',
    description: 'Work with Azure resources (storage, Cosmos DB, monitoring, App Service and more). A beta release.',
    homepage: 'https://github.com/microsoft/mcp', repository: 'https://github.com/microsoft/mcp', license: 'MIT',
    install: { transport: 'stdio', command: 'npx', args: ['-y', '@azure/mcp@4.0.0-beta.11', 'server', 'start', '--read-only'] },
    auth: 'cli-login', authNote: 'Uses your Azure sign-in (az login in a terminal). Milo never sees it. Added read-only.',
    capabilities: ['deploy', 'network'], requires: 'Node.js (npx) and the Azure CLI signed in', availability: 'available', verified: npm('@azure/mcp', '4.0.0-beta.11', 'MIT'),
  },
  {
    id: 'kubernetes', name: 'Kubernetes', publisher: 'Flux159 (community)', trust: 'third-party', category: 'deployment',
    description: 'Inspect and manage Kubernetes clusters with your kubeconfig.',
    homepage: 'https://github.com/Flux159/mcp-server-kubernetes', repository: 'https://github.com/Flux159/mcp-server-kubernetes', license: 'MIT',
    install: { transport: 'stdio', command: 'npx', args: ['-y', 'mcp-server-kubernetes@4.2.3'], env: [{ name: 'ALLOW_ONLY_NON_DESTRUCTIVE_TOOLS', secret: false, required: false, value: 'true', description: 'true keeps delete and similar tools off.' }] },
    auth: 'cli-login', authNote: 'Uses your current kubeconfig context (kubectl). Milo never reads it.',
    capabilities: ['deploy', 'execute-commands', 'network'], requires: 'Node.js (npx) and kubectl', availability: 'available', verified: npm('mcp-server-kubernetes', '4.2.3', 'MIT'),
  },
  {
    id: 'cloudflare-bindings', name: 'Cloudflare Workers', publisher: 'Cloudflare', trust: 'official', category: 'deployment',
    description: 'Workers, KV, R2 and D1 in your Cloudflare account.',
    homepage: 'https://github.com/cloudflare/mcp-server-cloudflare',
    install: { transport: 'http', url: 'https://bindings.mcp.cloudflare.com/mcp' },
    auth: 'oauth', authNote: 'Sign in with Cloudflare in your browser.',
    capabilities: ['deploy', 'network'], availability: 'available', verified: oauth2,
  },
  {
    id: 'netlify', name: 'Netlify', publisher: 'Netlify', trust: 'official', category: 'deployment',
    description: 'Create, deploy and manage Netlify sites.',
    homepage: 'https://docs.netlify.com/build/build-with-ai/netlify-mcp-server/',
    install: { transport: 'http', url: 'https://netlify-mcp.netlify.app/mcp' },
    auth: 'oauth', authNote: 'Sign in with Netlify in your browser.',
    capabilities: ['deploy', 'network'], availability: 'available', verified: oauth2,
  },
  {
    id: 'stripe', name: 'Stripe', publisher: 'Stripe', trust: 'official', category: 'finance',
    description: 'Customers, payments, invoices and Stripe documentation. Use a test-mode or restricted key.',
    homepage: 'https://docs.stripe.com/mcp',
    install: { transport: 'http', url: 'https://mcp.stripe.com' },
    auth: 'oauth', authNote: 'Sign in with Stripe in your browser. Agents ask before every change; prefer a sandbox account.',
    capabilities: ['network', 'send-messages'], availability: 'available', verified: oauth2,
  },
  {
    id: 'todoist', name: 'Todoist', publisher: 'Doist', trust: 'official', category: 'productivity',
    description: 'Read and organise your Todoist tasks and projects.',
    homepage: 'https://www.todoist.com/help/articles/use-the-todoist-mcp-server',
    install: { transport: 'http', url: 'https://ai.todoist.net/mcp' },
    auth: 'oauth', authNote: 'Sign in with Todoist in your browser.',
    capabilities: ['network', 'send-messages'], availability: 'available', verified: oauth2,
  },
  {
    id: 'canva', name: 'Canva', publisher: 'Canva', trust: 'official', category: 'design',
    description: 'Search, create and edit Canva designs.',
    homepage: 'https://www.canva.dev/docs/connect/canva-mcp-server-setup/',
    install: { transport: 'http', url: 'https://mcp.canva.com/mcp' },
    auth: 'oauth', authNote: 'Sign in with Canva in your browser.',
    capabilities: ['design', 'network'], availability: 'available', verified: oauth2,
  },
  {
    id: 'memory', name: 'Memory (knowledge graph)', publisher: 'Model Context Protocol', trust: 'reference', category: 'knowledge',
    description: 'A local knowledge graph agents can add facts to and recall across conversations.',
    homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/memory', license: 'MIT',
    install: { transport: 'stdio', command: 'npx', args: ['-y', '@modelcontextprotocol/server-memory@2.2.2'] },
    auth: 'none', authNote: 'No account. Facts are stored in a file on this computer.',
    capabilities: ['modify-files'], requires: 'Node.js (npx)', availability: 'available', verified: npm('@modelcontextprotocol/server-memory', '2.2.2', 'MIT (repository LICENSE)'),
  },
  {
    id: 'sequential-thinking', name: 'Sequential Thinking', publisher: 'Model Context Protocol', trust: 'reference', category: 'knowledge',
    description: 'A structured step-by-step reasoning tool for planning and analysis.',
    homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/sequentialthinking', license: 'MIT',
    install: { transport: 'stdio', command: 'npx', args: ['-y', '@modelcontextprotocol/server-sequential-thinking@2.2.0'] },
    auth: 'none', authNote: 'No account; nothing leaves this computer.',
    capabilities: [], requires: 'Node.js (npx)', availability: 'available', verified: npm('@modelcontextprotocol/server-sequential-thinking', '2.2.0', 'MIT (repository LICENSE)'),
  },
  {
    id: 'fetch', name: 'Fetch', publisher: 'Model Context Protocol', trust: 'reference', category: 'research',
    description: 'Fetch a web page and convert it to Markdown for the agent to read.',
    homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/fetch', license: 'MIT',
    install: { transport: 'stdio', command: 'uvx', args: ['mcp-server-fetch@2026.11.27'] },
    auth: 'none', authNote: 'No account.',
    capabilities: ['network'], requires: 'uv (uvx)', availability: 'available', verified: pypi('mcp-server-fetch', '2026.11.27', 'MIT'),
  },
  {
    id: 'git', name: 'Git', publisher: 'Model Context Protocol', trust: 'reference', category: 'development',
    description: 'Read history, diffs and status of local Git repositories, and stage or commit when you approve.',
    homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/git', license: 'MIT',
    install: { transport: 'stdio', command: 'uvx', args: ['mcp-server-git@2026.11.27'] },
    auth: 'none', authNote: 'No account. Agents ask before each change.',
    capabilities: ['read-repositories', 'modify-repositories'], requires: 'uv (uvx) and Git', availability: 'available', verified: pypi('mcp-server-git', '2026.11.27', 'MIT'),
  },
  {
    id: 'time', name: 'Time', publisher: 'Model Context Protocol', trust: 'reference', category: 'productivity',
    description: 'Current time and time-zone conversions.',
    homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/time', license: 'MIT',
    install: { transport: 'stdio', command: 'uvx', args: ['mcp-server-time@2026.11.27'] },
    auth: 'none', authNote: 'No account; nothing leaves this computer.',
    capabilities: [], requires: 'uv (uvx)', availability: 'available', verified: pypi('mcp-server-time', '2026.11.27', 'MIT'),
  },
  {
    id: 'audacity', name: 'Audacity', publisher: 'Daniel Hodgetts (community)', trust: 'third-party', category: 'design',
    description: 'Edit sound in the Audacity that is open on your computer: cut, clean up, effects, mastering and export.',
    homepage: 'https://github.com/xDarkzx/Audacity-MCP', repository: 'https://github.com/xDarkzx/Audacity-MCP', license: 'Apache-2.0',
    install: { transport: 'stdio', command: 'uvx', args: ['--from', 'audacity-mcp-server@0.1.23', 'audacity-mcp'] },
    auth: 'none', authNote: 'No account. It can open and save any sound file of yours, so agents ask before each use.',
    capabilities: ['read-files', 'modify-files'], requires: 'uv (uvx) and Audacity 3, open, with “mod-script-pipe” turned on in its Preferences > Modules. Audacity 4 has no such setting',
    note: 'While “mod-script-pipe” is on, every program on your computer can control Audacity, so turn it off again afterwards. Milo media does simple cutting, joining and mixing without any of this.',
    availability: 'available', verified: { at: MEDIA_CHECKED, how: 'PyPI: audacity-mcp-server 0.1.23, Apache-2.0. Its description was read; Milo has not run it with Audacity' },
  },
  {
    id: 'blender', name: 'Blender', publisher: 'Blender', trust: 'official', category: 'design',
    description: 'Look at, build, change and render 3D scenes in the Blender that is open on your computer, by the Blender Lab.',
    homepage: 'https://www.blender.org/lab/mcp-server/', repository: 'https://projects.blender.org/lab/blender_mcp', license: 'GPL-3.0-or-later',
    // The commit of its release 1.0.3. Blender publishes it there, and not in a package registry.
    install: { transport: 'stdio', command: 'uvx', args: ['--from', 'git+https://projects.blender.org/lab/blender_mcp.git@2cea8d566dde07fbac28a61d698909d69724e853#subdirectory=mcp', 'blender-mcp'] },
    auth: 'none', authNote: 'No account. It runs Python code in Blender, without protection and with your rights on this computer. So it is for Work only, and agents ask before each use. Read the code before you allow it.',
    capabilities: ['execute-commands', 'read-files', 'modify-files'], requires: 'uv (uvx), Git, and Blender 5.1 or newer, open, with the add-on “MCP” from https://lab.blender.org/ turned on',
    note: 'While the add-on runs, every program on your computer can control Blender, so turn it off again afterwards.',
    availability: 'available', verified: { at: MEDIA_CHECKED, how: 'Release 1.0.3 on projects.blender.org. Its description and settings were read; Milo has not run it with Blender' },
  },
  {
    id: 'davinci-resolve', name: 'DaVinci Resolve', publisher: 'Samuel Gursky (community)', trust: 'third-party', category: 'design',
    description: 'Media, timelines, markers, colour and rendering in the DaVinci Resolve Studio that is open on your computer.',
    homepage: 'https://github.com/samuelgursky/davinci-resolve-mcp', repository: 'https://github.com/samuelgursky/davinci-resolve-mcp', license: 'MIT',
    install: { transport: 'stdio', command: 'npx', args: ['-y', 'davinci-resolve-mcp@11.18.13', 'server'] },
    auth: 'none', authNote: 'No account. It can change your projects and run scripts, without protection. So it is for Work only, and agents ask before each use. Work on a copy of a project.',
    capabilities: ['execute-commands', 'read-files', 'modify-files'], requires: 'Node.js (npx), Python 3.10 or newer, and DaVinci Resolve Studio, open, with Preferences > General > “External scripting using” set to Local',
    note: 'Only the paid Studio edition can be controlled: since version 21.1 the free one refuses it. Studio 21.1 also has a server of its own under File > Setup AI Assistants.',
    availability: 'available', verified: { at: MEDIA_CHECKED, how: 'npm registry: davinci-resolve-mcp@11.18.13, MIT. Its description was read; Milo has not run it with Resolve' },
  },
];
