import path from 'node:path';
import { mkdir, writeFile, realpath, lstat } from 'node:fs/promises';

// No keys or OAuth tokens belong in this file. It is Milo-owned CLI configuration.
export const geminiMetadataSettings = {
  modelProvider: 'gemini',
  agentMode: 'plan',
  toolPermission: 'request-review',
  permissions: {
    allow: [],
    ask: [],
    deny: [
      'read_file(*)',
      'write_file(*)',
      'command(*)',
      'unsandboxed(*)',
      'read_url(*)',
      'execute_url(*)',
      'mcp(*)',
    ],
  },
};
export async function prepareGeminiProfile(root: string): Promise<string> {
  if (!path.isAbsolute(root)) throw Error('A Milo-owned absolute CLI profile is required.');
  await mkdir(root, { recursive: true });
  const canonicalRoot = await realpath(root);
  const settingsDirectory = path.join(canonicalRoot, 'antigravity-cli');
  await mkdir(settingsDirectory, { recursive: true });
  const relative = path.relative(canonicalRoot, await realpath(settingsDirectory));
  if (relative.startsWith('..') || path.isAbsolute(relative))
    throw Error('The Antigravity profile directory cannot escape Milo storage.');
  const file = path.join(settingsDirectory, 'settings.json');
  try {
    if ((await lstat(file)).isSymbolicLink())
      throw Error('The CLI settings file cannot be a symbolic link.');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  await writeFile(file, JSON.stringify(geminiMetadataSettings, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
  return canonicalRoot;
}
