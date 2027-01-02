// Makes resources/sitekit/: what Milo puts into a website with 3D (src/sitekit with three.js, MIT). node scripts/make-sitekit.mjs
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'vite';

mkdirSync('resources/sitekit', { recursive: true });
// A plain script: the page opens with a double click, where modules are refused.
await build({ configFile: false, logLevel: 'warn', build: { write: true, outDir: 'resources/sitekit', emptyOutDir: false, copyPublicDir: false, target: 'es2022', lib: { entry: 'src/sitekit/site.js', formats: ['iife'], name: 'siteKit', fileName: () => 'site3d.js' } } });
copyFileSync('src/sitekit/site.css', 'resources/sitekit/site3d.css');
writeFileSync('resources/sitekit/LICENSE.txt', `site3d.js holds three.js.\n\n${readFileSync('node_modules/three/LICENSE', 'utf8')}`);

// The free fonts that a website can choose, Latin letters. The same list as SITE_FONTS in src/main/siteKit.ts (a unit test compares them).
const FONTS = {
  archivo: ['variable', 'wdth', ['normal']], fraunces: ['variable', 'opsz', ['normal', 'italic']], 'bricolage-grotesque': ['variable', 'opsz', ['normal']], 'instrument-serif': ['', '400', ['normal', 'italic']],
  newsreader: ['variable', 'wght', ['normal', 'italic']], 'hanken-grotesk': ['variable', 'wght', ['normal', 'italic']], unbounded: ['variable', 'wght', ['normal']], 'big-shoulders': ['variable', 'wght', ['normal']],
  'martian-mono': ['variable', 'wght', ['normal']], gloock: ['', '400', ['normal']], 'young-serif': ['', '400', ['normal']], 'schibsted-grotesk': ['variable', 'wght', ['normal', 'italic']],
};
mkdirSync('resources/sitekit/fonts', { recursive: true });
for (const [id, [kind, axis, styles]] of Object.entries(FONTS)) {
  const from = `node_modules/@fontsource${kind ? '-variable' : ''}/${id}`;
  for (const style of styles) copyFileSync(`${from}/files/${id}-latin-${axis}-${style}.woff2`, `resources/sitekit/fonts/${id}-${style}.woff2`);
  copyFileSync(`${from}/LICENSE`, `resources/sitekit/fonts/${id}.txt`);
}
