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
import type { PluginCapability, PluginSetting, PluginTransport, PluginTrust } from './plugins';

export type CatalogCategory = 'development' | 'documentation' | 'browser' | 'research' | 'design' | 'database' | 'deployment' | 'productivity' | 'testing';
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
  capabilities: PluginCapability[];
  /** What must already be on this computer. */
  requires?: string;
  availability: 'available' | 'unavailable';
  note?: string;
  verified: { at: string; how: string };
};

export const catalogCategoryLabel: Record<CatalogCategory, string> = {
  development: 'Development',
  documentation: 'Documentation',
  browser: 'Browser',
  research: 'Research',
  design: 'Design',
  database: 'Database',
  deployment: 'Deployment',
  productivity: 'Productivity',
  testing: 'Testing',
};

const AT = '2026-11-28';
const live = (tools: string) => ({ at: AT, how: `Connected with the MCP SDK; listed tools: ${tools}` });
const oauth = { at: AT, how: 'Answered 401 with an OAuth challenge (resource_metadata), as MCP authorization requires' };
const npm = (pkg: string, version: string, license: string) => ({ at: AT, how: `npm registry: ${pkg}@${version}, ${license}` });

export const PLUGIN_CATALOG: CatalogEntry[] = [
  // ------------------------------------------------------------------ development
  {
    id: 'github', name: 'GitHub', publisher: 'GitHub', trust: 'official', category: 'development',
    description: 'Repositories, issues, pull requests, code search and Actions through GitHub’s remote MCP server.',
    homepage: 'https://github.com/github/github-mcp-server', repository: 'https://github.com/github/github-mcp-server', license: 'MIT',
    install: { transport: 'http', url: 'https://api.githubcopilot.com/mcp/', headers: [{ name: 'Authorization', secret: true, required: true, description: 'Bearer followed by a GitHub personal access token (fine-grained, with only the repositories it needs).' }] },
    auth: 'token', authNote: 'A fine-grained personal access token, sent as “Bearer <token>”. Give it read-only scopes unless agents should change repositories.',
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
    auth: 'api-key', authNote: 'A Brave Search API key (from the Brave Search API dashboard).',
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
];
