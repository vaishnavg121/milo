// Makes resources/solid.js: what draws the 3D scenes of Milo's videos (src/scene3d/kit.js with three.js, MIT). node scripts/make-solid.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'vite';

await build({ configFile: false, logLevel: 'warn', build: { write: true, outDir: 'resources', emptyOutDir: false, copyPublicDir: false, target: 'chrome140', lib: { entry: 'src/scene3d/kit.js', formats: ['iife'], name: 'milo3d', fileName: () => 'solid.js' } } });
writeFileSync('resources/solid.LICENSE.txt', `resources/solid.js holds three.js and @pixiv/three-vrm.\n\n${readFileSync('node_modules/three/LICENSE', 'utf8')}\n@pixiv/three-vrm\n\n${readFileSync('node_modules/@pixiv/three-vrm/LICENSE', 'utf8')}`);
