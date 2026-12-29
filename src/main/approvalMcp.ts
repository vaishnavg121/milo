import http from 'node:http';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { PLAN_TOOL, PLAN_TOOL_ABOUT, PLAN_TOOL_ANSWER, PLAN_TOOL_INPUT } from '../shared/planNote';

/**
 * Claude Code's `--permission-prompt-tool` contract: the CLI calls the tool with the tool name
 * and input it wants to use, and Milo answers allow (with the unchanged input) or deny.
 */
export type PermissionRequest = { toolName: string; input: Record<string, unknown>; toolUseId: string | null };
export type PermissionAnswer = { behavior: 'allow'; updatedInput?: Record<string, unknown> } | { behavior: 'deny'; message: string };
type Handler = (request: PermissionRequest) => Promise<PermissionAnswer>;

export const APPROVAL_TOOL = 'approve';
export const APPROVAL_SERVER = 'milo';
/** With an API key Claude Code has no list of steps of its own, so it gets Milo's. */
export const CLAUDE_PLAN_TOOL = `mcp__${APPROVAL_SERVER}__${PLAN_TOOL}`;

/**
 * How long Claude Code waits for an answer, in ms. Without a per-server value it gives up after 60
 * seconds, long before you may have read the card. Stop always ends the wait.
 */
export const APPROVAL_WAIT_MS = 24 * 60 * 60_000;
/** While you decide, a comment line this often keeps the connection from looking idle. */
const KEEP_ALIVE_MS = 15_000;

/**
 * A minimal MCP server (Streamable HTTP) bound to 127.0.0.1. Each Claude Code
 * run gets its own unguessable path; unknown paths and other methods are refused.
 */
export class ApprovalMcpServer {
  private server: http.Server | null = null;
  private runs = new Map<string, { handler: Handler; plan: boolean }>();
  private port = 0;

  async start() {
    if (this.server) return;
    this.server = http.createServer((req, res) => void this.handle(req, res));
    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(0, '127.0.0.1', () => resolve());
    });
    this.port = (this.server.address() as AddressInfo).port;
  }

  /** Register one run; returns the MCP config JSON for `--mcp-config` and a release function. `plan`: it also gets Milo's list of steps. */
  async register(handler: Handler, plan = false) {
    await this.start();
    const secret = randomBytes(24).toString('hex');
    this.runs.set(secret, { handler, plan });
    const config = JSON.stringify({
      mcpServers: { [APPROVAL_SERVER]: { type: 'http', url: `http://127.0.0.1:${this.port}/mcp/${secret}`, timeout: APPROVAL_WAIT_MS } },
    });
    return { config, release: () => this.runs.delete(secret) };
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse) {
    const match = /^\/mcp\/([0-9a-f]{48})$/.exec(req.url || '');
    const run = match ? this.runs.get(match[1]) : undefined;
    if (!run || req.method !== 'POST') {
      res.writeHead(req.method === 'POST' ? 404 : 405).end();
      return;
    }
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 1024 * 1024) {
        res.writeHead(413).end();
        return;
      }
    }
    let message: any;
    try {
      message = JSON.parse(body);
    } catch {
      res.writeHead(400).end();
      return;
    }
    const messages = Array.isArray(message) ? message : [message];
    // A decision can take minutes: answer at once with an event stream and send the result when it is made.
    if (messages.some((m) => m?.method === 'tools/call' && m.id !== undefined) && /text\/event-stream/i.test(req.headers.accept || '')) {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      res.write(': waiting\n\n');
      const alive = setInterval(() => res.write(': waiting\n\n'), KEEP_ALIVE_MS);
      res.on('close', () => clearInterval(alive));
      for (const reply of (await Promise.all(messages.map((m) => this.reply(m, run)))).filter(Boolean))
        if (!res.destroyed) res.write(`event: message\ndata: ${JSON.stringify(reply)}\n\n`);
      clearInterval(alive);
      res.end();
      return;
    }
    const replies = (await Promise.all(messages.map((m) => this.reply(m, run)))).filter(Boolean);
    if (!replies.length) {
      res.writeHead(202).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(Array.isArray(message) ? replies : replies[0]));
  }

  private async reply(message: any, { handler, plan }: { handler: Handler; plan: boolean }) {
    if (!message || typeof message !== 'object' || message.id === undefined) return null; // Notification.
    const ok = (result: unknown) => ({ jsonrpc: '2.0', id: message.id, result });
    switch (message.method) {
      case 'initialize':
        return ok({
          protocolVersion: String(message.params?.protocolVersion || '2025-06-18'),
          capabilities: { tools: {} },
          serverInfo: { name: 'milo-approvals', version: '1' },
        });
      case 'ping':
        return ok({});
      case 'tools/list':
        return ok({
          tools: [
            {
              name: APPROVAL_TOOL,
              description: 'Ask the Milo user to approve a tool call.',
              inputSchema: {
                type: 'object',
                properties: { tool_name: { type: 'string' }, input: { type: 'object' }, tool_use_id: { type: 'string' } },
                required: ['tool_name', 'input'],
              },
            },
            ...(plan ? [{ name: PLAN_TOOL, description: PLAN_TOOL_ABOUT, inputSchema: PLAN_TOOL_INPUT }] : []),
          ],
        });
      case 'tools/call': {
        if (plan && message.params?.name === PLAN_TOOL) return ok({ content: [{ type: 'text', text: PLAN_TOOL_ANSWER }] });
        if (message.params?.name !== APPROVAL_TOOL)
          return { jsonrpc: '2.0', id: message.id, error: { code: -32602, message: 'Unknown tool' } };
        const args = message.params?.arguments || {};
        let answer: PermissionAnswer;
        try {
          answer = await handler({
            toolName: String(args.tool_name || ''),
            input: args.input && typeof args.input === 'object' ? args.input : {},
            toolUseId: args.tool_use_id ? String(args.tool_use_id) : null,
          });
        } catch (e) {
          answer = { behavior: 'deny', message: (e as Error).message || 'Denied in Milo.' };
        }
        const text =
          answer.behavior === 'allow'
            ? JSON.stringify({ behavior: 'allow', updatedInput: answer.updatedInput || args.input || {} })
            : JSON.stringify({ behavior: 'deny', message: answer.message });
        return ok({ content: [{ type: 'text', text }] });
      }
      default:
        return { jsonrpc: '2.0', id: message.id, error: { code: -32601, message: 'Method not found' } };
    }
  }

  close() {
    this.runs.clear();
    this.server?.close();
    this.server = null;
  }
}
