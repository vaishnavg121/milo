// Makes resources/solid.js and resources/ink.js: what draws the 3D scenes of Milo's videos (src/scene3d/kit.js) and those like a
// drawn anime series (src/scene2d/ink.js), both with three.js, MIT. node scripts/make-solid.mjs [solid or ink]
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'vite';

const KITS = { solid: ['src/scene3d/kit.js', 'milo3d'], ink: ['src/scene2d/ink.js', 'miloInk'] };
for (const [file, [entry, name]] of Object.entries(KITS)) if (!process.argv[2] || process.argv[2] === file)
  await build({ configFile: false, logLevel: 'warn', build: { write: true, outDir: 'resources', emptyOutDir: false, copyPublicDir: false, target: 'chrome140', lib: { entry, formats: ['iife'], name, fileName: () => `${file}.js` } } });
writeFileSync('resources/solid.LICENSE.txt', `resources/solid.js and resources/ink.js hold three.js and @pixiv/three-vrm.\n\n${readFileSync('node_modules/three/LICENSE', 'utf8')}\n@pixiv/three-vrm\n\n${readFileSync('node_modules/@pixiv/three-vrm/LICENSE', 'utf8')}`);
