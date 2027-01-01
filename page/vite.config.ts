import { createHash } from 'node:crypto';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const parts = path.resolve(import.meta.dirname, '../src/renderer/src');
/** Parts of Milo that need the app around them. */
const replaced = ['state', 'device', 'openFile', 'components/AgentEventView'].map((f) => path.join(parts, f));
const standIns: Plugin = {
  name: 'milo-stand-ins',
  enforce: 'pre',
  resolveId(id, from) {
    if (id === 'mermaid' || (from && id.startsWith('.') && replaced.includes(path.resolve(path.dirname(from), id)))) return path.join(import.meta.dirname, 'standIn.tsx');
  },
};
/** Every browser of today reads WOFF2, so the other copies of KaTeX's fonts stay out. */
const fonts: Plugin = {
  name: 'milo-fonts',
  enforce: 'pre',
  transform: (code, id) => (/katex\.min\.css/.test(id) ? code.replace(/,url\([^)]+\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)/g, '') : null),
};
/** Everything in one file, which may run exactly the one program in it and reach nobody but the relay it came from. */
const oneFile: Plugin = {
  name: 'milo-one-file',
  enforce: 'post',
  generateBundle(_options, bundle) {
    const files = Object.values(bundle);
    const script = files.flatMap((f) => (f.type === 'chunk' ? [f.code] : [])), styles = files.flatMap((f) => (f.type === 'asset' && f.fileName.endsWith('.css') ? [String(f.source)] : []));
    const html = files.find((f) => f.fileName.endsWith('.html'));
    if (html?.type !== 'asset' || script.length !== 1) throw Error(`The page is not one program (${script.length}).`);
    const code = script[0].replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--').trim();
    const allowed = `default-src 'none'; script-src 'sha256-${createHash('sha256').update(code).digest('base64')}'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'`;
    const page = String(html.source)
      .replace(/\s*<script type="module"[^>]*src=[^>]*><\/script>/, '').replace(/\s*<link rel="(?:stylesheet|modulepreload)"[^>]*>/g, '')
      .replace("content=\"default-src 'none'\"", () => `content="${allowed}"`)
      .replace('</head>', () => `  <style>${styles.join('\n').replaceAll('</style', '<\\/style')}</style>\n  </head>`)
      .replace('</body>', () => `  <script type="module">${code}</script>\n  </body>`);
    for (const name of Object.keys(bundle)) delete bundle[name];
    this.emitFile({ type: 'asset', fileName: 'page.html', source: page });
  },
};
export default defineConfig({
  root: import.meta.dirname,
  plugins: [standIns, fonts, react(), oneFile],
  build: { outDir: path.resolve(import.meta.dirname, '../relay/src'), emptyOutDir: false, copyPublicDir: false, assetsInlineLimit: 10_000_000, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 4000, rollupOptions: { output: { inlineDynamicImports: true } } },
});
