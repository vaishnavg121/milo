import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
export default defineConfig(({ command }) => ({
  main: { build: { rollupOptions: { external: ['node:sqlite'], input: { index: 'src/main/index.ts', fileReader: 'src/main/files/process.ts', voice: 'src/main/voice/process.ts', speech: 'src/main/media/process.ts', music: 'src/main/media/musicProcess.ts', depth: 'src/main/video/depthProcess.ts' } } } },
  preload: { build: { rollupOptions: { output: { format: 'cjs' } } } },
  renderer: {
    html: { cspNonce: command === 'serve' ? 'milo-local-development' : undefined },
    plugins: [
      react(),
      tailwind(),
      {
        name: 'milo-local-csp',
        transformIndexHtml(html, context) {
          return html
            .replace('__DEV_CONNECT__', context.server ? 'ws://localhost:*' : '')
            .replace(
              "script-src 'self';",
              context.server
                ? "script-src 'self' 'nonce-milo-local-development';"
                : "script-src 'self';",
            );
        },
      },
    ],
    // Fonts stay files: the CSP allows font-src 'self' only, so inlined data: fonts (small KaTeX ones) would be blocked.
    build: { minify: true, assetsInlineLimit: (file: string) => (/\.(woff2?|ttf|otf|eot)$/i.test(file) ? false : undefined) },
  },
}));
