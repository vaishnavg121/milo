// Copies the bundled open-license fonts (latin subset) and their LICENSE files from the official
// Fontsource packages into build/fonts/<id>/, with a meta.json each. build/ is not committed; the
// packaged app gets these files through electron-builder's extraResources.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const out = path.join(root, 'build', 'fonts');
// The same list as BUNDLED_FONTS in src/shared/fontLibrary.ts (a unit test compares them).
const FONTS = [
  { id: 'comic-relief', pkg: '@fontsource/comic-relief', family: 'Comic Relief', category: 'handwriting', variable: false },
  { id: 'comic-neue', pkg: '@fontsource/comic-neue', family: 'Comic Neue', category: 'handwriting', variable: false },
  { id: 'comic-mono', pkg: '@fontsource/comic-mono', family: 'Comic Mono', category: 'monospace', variable: false },
  { id: 'inter', pkg: '@fontsource-variable/inter', family: 'Inter', category: 'sans-serif', variable: true },
  { id: 'nunito', pkg: '@fontsource-variable/nunito', family: 'Nunito', category: 'sans-serif', variable: true },
  { id: 'quicksand', pkg: '@fontsource-variable/quicksand', family: 'Quicksand', category: 'sans-serif', variable: true },
  { id: 'fredoka', pkg: '@fontsource-variable/fredoka', family: 'Fredoka', category: 'sans-serif', variable: true },
  { id: 'poppins', pkg: '@fontsource/poppins', family: 'Poppins', category: 'sans-serif', variable: false },
  { id: 'atkinson-hyperlegible', pkg: '@fontsource/atkinson-hyperlegible', family: 'Atkinson Hyperlegible', category: 'sans-serif', variable: false },
  { id: 'source-serif-4', pkg: '@fontsource-variable/source-serif-4', family: 'Source Serif 4', category: 'serif', variable: true },
  { id: 'lora', pkg: '@fontsource-variable/lora', family: 'Lora', category: 'serif', variable: true },
  { id: 'shantell-sans', pkg: '@fontsource-variable/shantell-sans', family: 'Shantell Sans', category: 'handwriting', variable: true },
  { id: 'caveat', pkg: '@fontsource-variable/caveat', family: 'Caveat', category: 'handwriting', variable: true },
  { id: 'jetbrains-mono', pkg: '@fontsource-variable/jetbrains-mono', family: 'JetBrains Mono', category: 'monospace', variable: true },
  { id: 'cascadia-code', pkg: '@fontsource-variable/cascadia-code', family: 'Cascadia Code', category: 'monospace', variable: true },
  { id: 'fira-code', pkg: '@fontsource-variable/fira-code', family: 'Fira Code', category: 'monospace', variable: true },
];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const index = [];
for (const f of FONTS) {
  const dir = path.dirname(require.resolve(`${f.pkg}/package.json`, { paths: [root] }));
  const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const files = readdirSync(path.join(dir, 'files'));
  const pick = f.variable
    ? files.filter((n) => /-latin-wght-(normal|italic)\.woff2$/.test(n))
    : files.filter((n) => /-latin-(300|400|500|600|700)-(normal|italic)\.woff2$/.test(n));
  if (!pick.length) throw new Error(`No latin files found for ${f.id}`);
  const target = path.join(out, f.id);
  mkdirSync(target, { recursive: true });
  let bytes = 0;
  const faces = pick.map((n) => {
    copyFileSync(path.join(dir, 'files', n), path.join(target, n));
    bytes += statSync(path.join(target, n)).size;
    const m = n.match(/-latin-(wght|\d{3})-(normal|italic)\.woff2$/);
    return { file: n, weight: m[1] === 'wght' ? '100 900' : m[1], style: m[2] };
  });
  copyFileSync(path.join(dir, 'LICENSE'), path.join(target, 'LICENSE'));
  const license = (pkg.license || 'OFL-1.1').toString();
  const weights = [...new Set(faces.map((x) => (x.weight === '100 900' ? 400 : Number(x.weight))))];
  const meta = {
    id: f.id,
    family: f.family,
    source: 'bundled',
    category: f.category,
    variable: f.variable,
    weights: f.variable ? [100, 200, 300, 400, 500, 600, 700, 800, 900] : weights.sort(),
    styles: [...new Set(faces.map((x) => x.style))],
    license,
    licenseFile: 'LICENSE',
    version: pkg.version,
    origin: `https://www.npmjs.com/package/${f.pkg}`,
    faces,
    bytes,
    addedAt: null,
  };
  writeFileSync(path.join(target, 'meta.json'), JSON.stringify(meta, null, 2));
  index.push(f.id);
  console.log(`bundled ${f.family} ${pkg.version} (${license}): ${faces.length} files, ${(bytes / 1024).toFixed(0)} KB`);
}
writeFileSync(path.join(out, 'index.json'), JSON.stringify(index));
