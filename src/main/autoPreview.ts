import { createServer, type Server } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.avif': 'image/avif',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json',
};

/**
 * Shows one project's page to Milo's browser, which opens web addresses only. It answers this computer
 * alone, reads only, and serves nothing hidden and nothing outside the page's own folder.
 */
export class AutoPreview {
  private server: Server | null = null;
  private folder = '';
  private port = 0;

  async open(page: string): Promise<string> {
    const folder = await realpath(path.dirname(page));
    if (!this.server || this.folder !== folder) {
      this.close();
      // The same project keeps its port when it can, so what its page saved is still there next time.
      const wanted = 42_000 + (createHash('sha256').update(folder.toLowerCase()).digest().readUInt16BE(0) % 6000);
      this.server = await this.listen(folder, wanted).catch(() => this.listen(folder, 0));
      this.folder = folder;
      this.port = (this.server.address() as { port: number }).port;
    }
    return `http://127.0.0.1:${this.port}/${encodeURIComponent(path.basename(page))}`;
  }

  close() {
    this.server?.close();
    this.server?.closeAllConnections();
    this.server = null;
    this.folder = '';
  }

  private listen(folder: string, port: number): Promise<Server> {
    const server = createServer((request, response) => {
      const end = (status: number, text = '') => response.writeHead(status, { 'Content-Type': 'text/plain' }).end(text);
      void (async () => {
        const own = `127.0.0.1:${(server.address() as { port: number }).port}`;
        // Another site that points its name at this computer still sends its own name here.
        if (request.headers.host !== own) return end(403);
        if (!['GET', 'HEAD'].includes(request.method || '')) return end(405);
        const name = decodeURIComponent(new URL(request.url || '/', `http://${own}`).pathname).replace(/^\/+/, '') || 'index.html';
        if (name.split(/[\\/]/).some((p) => p.startsWith('.') || p.includes(':')) || /\.(pem|pfx|p12|key|keystore)$/i.test(name)) return end(404, 'Not found');
        let file = await realpath(path.join(folder, name)).catch(() => null);
        if (file && (await stat(file)).isDirectory()) file = await realpath(path.join(file, 'index.html')).catch(() => null);
        if (!file || path.relative(folder, file).startsWith('..') || path.isAbsolute(path.relative(folder, file))) return end(404, 'Not found');
        const body = await readFile(file);
        response.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        response.end(request.method === 'HEAD' ? undefined : body);
      })().catch(() => (response.headersSent ? response.end() : end(404, 'Not found')));
    });
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', () => {
        server.unref();
        resolve(server);
      });
    });
  }
}
