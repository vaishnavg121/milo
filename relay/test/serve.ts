import path from 'node:path';
import { build } from 'esbuild';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';

// The relay on this computer, in Cloudflare's own runtime, for Milo's desktop and phone journeys. Prints its address.
const out = await build({ entryPoints: [path.join(import.meta.dirname, '../src/worker.ts')], bundle: true, write: false, format: 'esm', target: 'es2023', loader: { '.html': 'text' } });
const relay = new Miniflare(convertV4MiniflareOptions({ modules: true, script: out.outputFiles[0].text, compatibilityDate: '2026-12-01', durableObjects: { ROOMS: { className: 'Room', useSQLite: true }, SHARES: { className: 'Share', useSQLite: true }, PAGES: { className: 'Page', useSQLite: true } } }));
console.log((await relay.ready).href.replace(/\/$/, ''));
process.on('SIGTERM', () => void relay.dispose().then(() => process.exit(0)));
