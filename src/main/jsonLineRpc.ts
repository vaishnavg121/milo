import type { Readable, Writable } from 'node:stream';

export class RpcError extends Error {
  constructor(
    message: string,
    readonly code: number,
    readonly data?: unknown,
  ) {
    super(message);
  }
}

type Handlers = {
  notification: (method: string, params: any) => void;
  request: (method: string, params: any) => Promise<unknown>;
  closed: (reason: string) => void;
};

const MAX_LINE = 8 * 1024 * 1024;

/**
 * Newline-delimited JSON-RPC over a child's stdio (the Codex app-server transport).
 * Malformed or oversized lines end the connection instead of being guessed at.
 */
export class JsonLineRpc {
  private next = 1;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void; timer?: NodeJS.Timeout }>();
  private buffer = '';
  private ended = false;

  constructor(
    private input: Writable,
    output: Readable,
    private handlers: Handlers,
    private options: { jsonrpc?: boolean } = {},
  ) {
    output.setEncoding('utf8');
    output.on('data', (chunk: string) => this.receive(chunk));
    output.on('end', () => this.close('The runtime process ended.'));
    output.on('error', () => this.close('The runtime connection failed.'));
    input.on('error', () => this.close('The runtime stopped accepting input.'));
  }

  get closed() {
    return this.ended;
  }

  request<T = any>(method: string, params: unknown, timeoutMs = 60000): Promise<T> {
    if (this.ended) return Promise.reject(new RpcError('The runtime is not running.', -1));
    const id = this.next++;
    return new Promise<T>((resolve, reject) => {
      const timer = timeoutMs > 0 ? setTimeout(() => {
        this.pending.delete(id);
        reject(new RpcError(`The runtime did not answer ${method} in time.`, -2));
      }, timeoutMs) : undefined;
      timer?.unref?.();
      this.pending.set(id, { resolve, reject, timer });
      this.write({ id, method, params });
    });
  }

  notify(method: string, params?: unknown) {
    this.write(params === undefined ? { method } : { method, params });
  }

  private write(message: object) {
    if (this.ended) return;
    this.input.write(JSON.stringify(this.options.jsonrpc ? { jsonrpc: '2.0', ...message } : message) + '\n');
  }

  private receive(chunk: string) {
    this.buffer += chunk;
    if (this.buffer.length > MAX_LINE && !this.buffer.includes('\n')) {
      this.close('The runtime sent an oversized message.');
      return;
    }
    let index: number;
    while ((index = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, index).trim();
      this.buffer = this.buffer.slice(index + 1);
      if (!line) continue;
      let message: any;
      try {
        message = JSON.parse(line);
      } catch {
        this.close('The runtime sent a malformed message.');
        return;
      }
      this.dispatch(message);
    }
  }

  private dispatch(message: any) {
    if (!message || typeof message !== 'object') return;
    const hasId = typeof message.id === 'number' || typeof message.id === 'string';
    if (hasId && typeof message.method === 'string') {
      // A server-to-client request (for example an approval); always answered.
      void this.handlers
        .request(message.method, message.params)
        .then((result) => this.write({ id: message.id, result }))
        .catch((e: Error) => this.write({ id: message.id, error: { code: -32603, message: e.message } }));
      return;
    }
    if (hasId) {
      const pending = this.pending.get(Number(message.id));
      if (!pending) return; // Late answer to a request that already timed out.
      this.pending.delete(Number(message.id));
      clearTimeout(pending.timer);
      if (message.error)
        pending.reject(new RpcError(String(message.error.message || 'Runtime error'), Number(message.error.code) || -32000, message.error.data));
      else pending.resolve(message.result);
      return;
    }
    if (typeof message.method === 'string') this.handlers.notification(message.method, message.params);
  }

  close(reason = 'The runtime connection closed.') {
    if (this.ended) return;
    this.ended = true;
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new RpcError(reason, -1));
    }
    this.pending.clear();
    this.handlers.closed(reason);
  }
}
