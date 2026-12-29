import { readFileSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

const renderer = path.resolve(import.meta.dirname, '../src/renderer/src');
/** The desktop's own style files in the desktop's own order, read from its entry, so the two cannot drift apart. */
const styles: Plugin = {
  name: 'milo-styles',
  resolveId: (id) => (id === 'virtual:milo-styles' ? path.join(renderer, 'milo-styles.virtual.js') : null),
  load: (id) =>
    id.endsWith('milo-styles.virtual.js')
      ? [...readFileSync(path.join(renderer, 'main.tsx'), 'utf8').matchAll(/^import '(\.\/styles\/[\w-]+\.css)';$/gm)].map((m) => `import '${m[1]}';`).join('\n')
      : null,
};

/** The small program that hears the microphone is the desktop's own, too. */
const hearing: Plugin = {
  name: 'milo-hearing',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'voice/capture.js', source: readFileSync(path.resolve(renderer, '../public/voice/capture.js')) });
  },
};

export default defineConfig({
  root: import.meta.dirname,
  plugins: [styles, hearing, react(), tailwind()],
  resolve: { dedupe: ['react', 'react-dom'] },
  server: { fs: { allow: ['..'] } },
  build: { outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 2500, rollupOptions: { input: [path.resolve(import.meta.dirname, 'index.html'), path.resolve(import.meta.dirname, 'widgets.html')] } },
});
