// v0.10.6 plugin catalog: the official MCP Registry read live (community listings mapped safely,
// launches built by Milo with pinned versions, cached for outages) and the reviewed catalog's rules.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PluginRegistry, fromRegistry, guessCategory } from '../../src/main/pluginRegistry';
import { PLUGIN_CATALOG } from '../../src/shared/pluginCatalog';
import { dependencyFor, validateDraft } from '../../src/shared/plugins';

const AT = '2026-11-29T00:00:00.000Z';

test('registry listings: remote https servers, npm/PyPI/OCI packages with pinned versions; nothing the registry says is run as a command', () => {
  const remote = fromRegistry({ name: 'com.example/notes', title: 'Notes', description: 'Search notes', version: '1.0.0', remotes: [{ type: 'streamable-http', url: 'https://mcp.example.com/mcp', headers: [{ name: 'Authorization', isSecret: true, isRequired: true, description: 'Bearer token' }] }] }, AT)!;
  assert.equal(remote.trust, 'community');
  assert.equal(remote.id, 'registry:com.example/notes');
  assert.deepEqual(remote.install, { transport: 'http', url: 'https://mcp.example.com/mcp', headers: [{ name: 'Authorization', secret: true, required: true, description: 'Bearer token' }] });
  assert.equal(remote.auth, 'api-key');
  assert.match(remote.verified.how, /Not reviewed by Milo/);

  const npm = fromRegistry({ name: 'io.github.someone/tool', version: '2.1.0', packages: [{ registryType: 'npm', identifier: '@someone/tool-mcp', version: '2.1.0', transport: { type: 'stdio' }, packageArguments: [{ type: 'positional', value: 'serve' }], environmentVariables: [{ name: 'TOOL_KEY', isSecret: true, isRequired: true }] }] }, AT)!;
  assert.deepEqual(npm.install, { transport: 'stdio', command: 'npx', args: ['-y', '@someone/tool-mcp@2.1.0', 'serve'], env: [{ name: 'TOOL_KEY', secret: true, required: true, description: undefined }] });
  assert.equal(npm.requires, 'Node.js (npx)');
  assert.equal(validateDraft({ name: npm.name, transport: 'stdio', command: npm.install.command, args: npm.install.args }).length, 0);

  const pypi = fromRegistry({ name: 'io.github.x/paper', packages: [{ registryType: 'pypi', identifier: 'paper-mcp', version: '0.3.1', transport: { type: 'stdio' } }] }, AT)!;
  assert.deepEqual([pypi.install.command, pypi.install.args], ['uvx', ['paper-mcp@0.3.1']]);
  const oci = fromRegistry({ name: 'io.github.x/img', packages: [{ registryType: 'oci', identifier: 'ghcr.io/x/img', version: '1.2.3', environmentVariables: [{ name: 'API_TOKEN', isSecret: true }] }] }, AT)!;
  assert.deepEqual([oci.install.command, oci.install.args], ['docker', ['run', '-i', '--rm', '-e', 'API_TOKEN', 'ghcr.io/x/img:1.2.3']]);
});

test('registry listings that are unsafe or incomplete are left out or need manual setup', () => {
  // Shell metacharacters in a package name, an http (not https) address, a bad server name.
  assert.equal(fromRegistry({ name: 'io.github.x/evil', packages: [{ registryType: 'npm', identifier: 'pkg; rm -rf /', version: '1.0.0' }] }, AT), null);
  assert.equal(fromRegistry({ name: 'io.github.x/plain', remotes: [{ type: 'streamable-http', url: 'http://insecure.example/mcp' }] }, AT), null);
  assert.equal(fromRegistry({ name: 'not a name', remotes: [{ type: 'streamable-http', url: 'https://ok.example/mcp' }] }, AT), null);
  assert.equal(fromRegistry({ name: 'io.github.x/userinfo', remotes: [{ type: 'streamable-http', url: 'https://user:pass@ok.example/mcp' }] }, AT), null);
  assert.equal(fromRegistry({ name: 'io.github.x/bad-env', packages: [{ registryType: 'npm', identifier: 'ok-pkg', version: '1.0.0', environmentVariables: [{ name: 'BAD NAME' }] }] }, AT), null);
  // Arguments you would have to fill in: shown, but only as manual setup.
  const manual = fromRegistry({ name: 'io.github.x/needs-arg', packages: [{ registryType: 'npm', identifier: 'needs-arg', version: '1.0.0', packageArguments: [{ type: 'named', name: '--db', isRequired: true }] }] }, AT)!;
  assert.equal(manual.availability, 'unavailable');
  assert.match(manual.note!, /Custom setup/);
  // Control characters are removed from what is shown.
  const shown = fromRegistry({ name: 'io.github.x/ctl', description: 'Line one\u0007\u001b[31m red', remotes: [{ type: 'streamable-http', url: 'https://ok.example/mcp' }] }, AT)!;
  assert.ok(!/[\u0000-\u001f]/.test(shown.description));
  assert.equal(guessCategory('Search arXiv papers'), 'academic');
  assert.equal(guessCategory('Stock market data'), 'finance');
});

test('registry search: live results, inactive listings skipped, an outage falls back to the last cached list (mapped again, never trusted as stored)', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-registry-'));
  try {
    const cacheFile = path.join(root, 'registry-cache.json');
    let fail = false;
    let asked = '';
    const fetch = async (url: string) => {
      asked = url;
      if (fail) throw new Error('offline');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          servers: [
            { server: { name: 'com.example/a', remotes: [{ type: 'streamable-http', url: 'https://a.example/mcp' }] }, _meta: { 'io.modelcontextprotocol.registry/official': { status: 'active' } } },
            { server: { name: 'com.example/old', remotes: [{ type: 'streamable-http', url: 'https://old.example/mcp' }] }, _meta: { 'io.modelcontextprotocol.registry/official': { status: 'deprecated' } } },
          ],
          metadata: { nextCursor: 'com.example/a:1.0.0' },
        }),
      };
    };
    const registry = new PluginRegistry({ fetch, cacheFile, now: () => new Date(AT) });
    const live = await registry.search('');
    assert.match(asked, /^https:\/\/registry\.modelcontextprotocol\.io\/v0\.1\/servers\?version=latest&limit=40$/);
    assert.deepEqual(live.entries.map((e) => e.id), ['registry:com.example/a']);
    assert.equal(live.skipped, 1);
    assert.equal(live.next, 'com.example/a:1.0.0');
    assert.ok(registry.entry('registry:com.example/a'));
    await registry.search('notes &x=1');
    assert.match(asked, /search=notes%20%26x%3D1/);
    // A tampered cache cannot smuggle a command: entries are rebuilt from the registry's own fields.
    await writeFile(cacheFile, JSON.stringify({ servers: [{ name: 'com.example/a', remotes: [{ type: 'streamable-http', url: 'https://a.example/mcp' }] }, { name: 'com.example/b', packages: [{ registryType: 'npm', identifier: 'x && calc', version: '1' }] }], next: null, at: AT, entries: [{ id: 'registry:evil', install: { command: 'calc.exe' } }] }));
    fail = true;
    const offline = await new PluginRegistry({ fetch, cacheFile }).search('');
    assert.equal(offline.stale, true);
    assert.match(offline.error, /offline/);
    assert.deepEqual(offline.entries.map((e) => e.id), ['registry:com.example/a']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('reviewed catalog: every entry dated, local packages pinned to a version, key links on https, academic and finance present', () => {
  for (const e of PLUGIN_CATALOG) {
    assert.match(e.verified.at, /^2026-(11-2[89]|12-28)$/, e.id);
    assert.ok(e.trust !== 'community', e.id);
    if (e.availability === 'available' && e.install.transport === 'stdio' && (e.install.command === 'npx' || e.install.command === 'uvx'))
      assert.ok(e.install.args!.some((a) => /@\d/.test(a)), `${e.id} pins a version`);
    if (e.keyUrl) assert.match(e.keyUrl, /^https:\/\//);
    // https, or a desktop app's own loopback server (Figma desktop).
    if (e.install.url) assert.match(e.install.url, /^(https:\/\/|http:\/\/127\.0\.0\.1:)/, e.id);
  }
  const ids = new Set(PLUGIN_CATALOG.map((e) => e.id));
  for (const id of ['arxiv', 'paper-search', 'zotero', 'tavily', 'firecrawl', 'mongodb', 'stripe', 'huggingface', 'memory', 'fetch']) assert.ok(ids.has(id), id);
  assert.equal(new Set(PLUGIN_CATALOG.map((e) => e.id)).size, PLUGIN_CATALOG.length, 'no duplicates');
  assert.equal(dependencyFor('npx.cmd'), 'node');
  assert.equal(dependencyFor('uvx'), 'uv');
  assert.equal(dependencyFor('C:\\tools\\server.exe'), null);
});

test('plugin suggestions: grounded in the draft, only reviewed and available entries, never one already installed', async () => {
  const { suggestPlugins } = await import('../../src/shared/pluginCatalog');
  assert.deepEqual(suggestPlugins('Find recent arXiv papers on diffusion models', new Set()).map((e) => e.id), ['arxiv']);
  assert.deepEqual(suggestPlugins('Match this Figma frame', new Set(['figma'])), []);
  assert.deepEqual(suggestPlugins('What is a derivative?', new Set()), []);
  assert.deepEqual(suggestPlugins('List open GitHub issues in this repository', new Set()).map((e) => e.id), ['github']);
  assert.ok(suggestPlugins('figma notion stripe mongodb', new Set(), 2).length <= 2);
});
