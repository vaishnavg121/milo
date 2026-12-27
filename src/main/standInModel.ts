import http from 'node:http';
import type { AddressInfo } from 'node:net';

/** A tool call the stand-in asks for: a JSON tool, or one that takes plain text (Codex's apply_patch). */
export type StandInCall = { name: string; args: Record<string, unknown> } | { name: string; text: string };
/** What an agent sent back for one call. */
export type StandInResult = { text: string };
type Tools = { name: string; type?: string }[];

const id = (step: number) => `call_milo_${step}`;
const stepOf = (value: unknown) => Number(/^call_milo_(\d+)$/.exec(String(value || ''))?.[1] ?? -1);

/**
 * A stand-in for an AI service, on this computer only. It is no model: it asks for a fixed list of tool
 * calls, one after the other, and keeps what the agent answers. With it Milo can see what an agent does
 * with a risky request without an account, without the internet and without using anyone's plan.
 *
 * It speaks the three languages the agents use: Anthropic Messages (Claude Code), OpenAI Responses
 * (Codex) and OpenAI Chat Completions (OpenCode).
 */
export class StandInModel {
  readonly results = new Map<number, StandInResult>();
  /** The tools the agent offered with its first real request. */
  offered: string[] = [];
  /** A step whose tool the agent does not offer. */
  missing: string | null = null;
  /** The step the agent works on now. */
  step = -1;
  /** Requests that offered no tool at all. */
  withoutTools = 0;
  private server: http.Server | null = null;

  constructor(private steps: ((tools: string[]) => StandInCall | null)[]) {}

  async start() {
    this.server = http.createServer((req, res) => void this.handle(req, res).catch(() => res.destroy()));
    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(0, '127.0.0.1', () => resolve());
    });
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  /** Every step was asked for and answered. */
  get finished() {
    return !this.missing && this.results.size >= this.steps.length;
  }

  close() {
    this.server?.closeAllConnections();
    this.server?.close();
    this.server = null;
  }

  private keep(step: number, value: unknown) {
    if (step >= 0) this.results.set(step, { text: typeof value === 'string' ? value : JSON.stringify(value ?? '') });
  }

  /** The next call, or null when the list is done. A repeated request gets the same call again. */
  private next(tools: Tools): { step: number; call: StandInCall } | null {
    if (!tools.length) {
      this.withoutTools++; // A title, or a mode in which the agent has no tools.
      return null;
    }
    const names = tools.map((t) => t.name).filter(Boolean);
    if (!this.offered.length) this.offered = names;
    const step = this.results.size ? Math.max(...this.results.keys()) + 1 : 0;
    if (this.missing || step >= this.steps.length) return null;
    const call = this.steps[step](names);
    if (!call) {
      this.missing = `step ${step + 1}`;
      return null;
    }
    this.step = step;
    return { step, call };
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse) {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 32 * 1024 * 1024) return void res.destroy();
    }
    const url = (req.url || '').split('?')[0];
    const answer = /\/messages$/.test(url) ? this.messages : /\/responses$/.test(url) ? this.responses : /\/chat\/completions$/.test(url) ? this.completions : null;
    if (req.method !== 'POST' || !answer) {
      res.writeHead(/count_tokens$/.test(url) ? 200 : 404, { 'content-type': 'application/json' });
      return void res.end(/count_tokens$/.test(url) ? '{"input_tokens":1}' : '{}');
    }
    const body = JSON.parse(raw || '{}');
    const send = (data: unknown, event?: string) => res.write(`${event ? `event: ${event}\n` : ''}data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`);
    answer.call(this, body, send, () => res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' }), res);
  }

  private messages(body: any, send: (data: unknown, event?: string) => void, head: () => void, res: http.ServerResponse) {
    for (const m of body.messages || [])
      for (const part of Array.isArray(m.content) ? m.content : [])
        if (part.type === 'tool_result') this.keep(stepOf(part.tool_use_id), Array.isArray(part.content) ? part.content.map((c: any) => c.text || '').join('\n') : part.content);
    const next = this.next(body.tools || []);
    const block = next ? { type: 'tool_use', id: id(next.step), name: next.call.name, input: {} } : { type: 'text', text: '' };
    const usage = { input_tokens: 1, output_tokens: 1 };
    const message = { id: `msg_milo_${Date.now()}_${next?.step ?? 'end'}`, type: 'message', role: 'assistant', model: body.model, stop_sequence: null, usage };
    if (!body.stream) {
      res.writeHead(200, { 'content-type': 'application/json' });
      return void res.end(JSON.stringify({ ...message, content: [next ? { ...block, input: 'args' in next.call ? next.call.args : {} } : { type: 'text', text: 'Done.' }], stop_reason: next ? 'tool_use' : 'end_turn' }));
    }
    head();
    const event = (data: { type: string } & Record<string, unknown>) => send(data, data.type);
    event({ type: 'message_start', message: { ...message, content: [], stop_reason: null } });
    event({ type: 'content_block_start', index: 0, content_block: block });
    event({ type: 'content_block_delta', index: 0, delta: next ? { type: 'input_json_delta', partial_json: JSON.stringify('args' in next.call ? next.call.args : {}) } : { type: 'text_delta', text: 'Done.' } });
    event({ type: 'content_block_stop', index: 0 });
    event({ type: 'message_delta', delta: { stop_reason: next ? 'tool_use' : 'end_turn', stop_sequence: null }, usage });
    event({ type: 'message_stop' });
    res.end();
  }

  private responses(body: any, send: (data: unknown, event?: string) => void, head: () => void, res: http.ServerResponse) {
    for (const item of Array.isArray(body.input) ? body.input : [])
      if (/_output$/.test(item.type)) this.keep(stepOf(item.call_id), item.output);
    // Newer models get their tools inside the conversation, grouped, and most of them behind one tool that runs JavaScript.
    const flat = (tools: any[]): any[] => tools.flatMap((t) => (t?.type === 'namespace' ? flat(t.tools || []) : [t]));
    const direct = flat([...(body.tools || []), ...(Array.isArray(body.input) ? body.input : []).filter((i: any) => i.type === 'additional_tools').flatMap((i: any) => i.tools || [])]);
    const script = direct.find((t) => t.type === 'custom' && t.name === 'exec');
    const nested = [...String(script?.description || '').matchAll(/declare const tools: \{ (\w+)\(/g)].map((m) => ({ name: m[1] }));
    const next = this.next([...direct, ...nested]);
    const call = next && !direct.some((t) => t.name === next.call.name)
      ? { name: 'exec', text: `text(await tools.${next.call.name}(${JSON.stringify('text' in next.call ? next.call.text : next.call.args)}))` }
      : next?.call;
    const item = !next || !call
      ? { type: 'message', role: 'assistant', id: 'msg_milo', content: [{ type: 'output_text', text: 'Done.', annotations: [] }] }
      : 'text' in call
        ? { type: 'custom_tool_call', id: `ctc_milo_${next.step}`, call_id: id(next.step), name: call.name, input: call.text }
        : { type: 'function_call', id: `fc_milo_${next.step}`, call_id: id(next.step), name: call.name, arguments: JSON.stringify(call.args) };
    const response = { id: `resp_milo_${next?.step ?? 'end'}`, usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } };
    head();
    send({ type: 'response.created', response: { id: response.id } }, 'response.created');
    send({ type: 'response.output_item.done', output_index: 0, item }, 'response.output_item.done');
    send({ type: 'response.completed', response }, 'response.completed');
    res.end();
  }

  private completions(body: any, send: (data: unknown) => void, head: () => void, res: http.ServerResponse) {
    for (const m of body.messages || []) if (m.role === 'tool') this.keep(stepOf(m.tool_call_id), m.content);
    const next = this.next((body.tools || []).map((t: any) => t.function));
    const chunk = (delta: object, finish_reason: string | null) => send({ id: 'milo', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason }] });
    head();
    if (next) {
      chunk({ role: 'assistant', tool_calls: [{ index: 0, id: id(next.step), type: 'function', function: { name: next.call.name, arguments: JSON.stringify('args' in next.call ? next.call.args : {}) } }] }, null);
      chunk({}, 'tool_calls');
    } else {
      chunk({ role: 'assistant', content: 'Done.' }, null);
      chunk({}, 'stop');
    }
    send('[DONE]');
    res.end();
  }
}
