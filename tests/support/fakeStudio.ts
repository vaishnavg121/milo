import http from 'node:http';

export type StudioModel = { key: string; name?: string; bytes?: number; most?: number; /** More than this does not fit into memory. */ fits?: number; tools?: boolean };
/** A stand-in for LM Studio's server: it lists, loads and unloads models, and answers a question with OK. */
export async function fakeStudio(models: StudioModel[], options: { port?: number; loadMs?: number } = {}) {
  const loaded = new Map<string, { key: string; context: number }>();
  const state = { loaded, /** What was asked for, in order. */ log: [] as string[], locked: false, asked: [] as string[] };
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw || '{}');
    const json = (o: unknown, code = 200) => void res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(o));
    if (state.locked) return json({ error: { message: 'An LM Studio API token is required.' } }, 401);
    if (req.url === '/api/v1/models') return json({ models: models.map((m) => ({ type: 'llm', key: m.key, display_name: m.name || m.key, architecture: 'x', size_bytes: m.bytes ?? 4e9, max_context_length: m.most ?? 131_072, capabilities: { vision: false, trained_for_tool_use: m.tools ?? true }, loaded_instances: [...loaded].filter(([, l]) => l.key === m.key).map(([id, l]) => ({ id, config: { context_length: l.context } })) })) });
    if (req.url === '/api/v1/models/load') {
      const m = models.find((x) => x.key === body.model);
      state.log.push(`load ${body.model} ${body.context_length}`);
      await new Promise((r) => setTimeout(r, options.loadMs ?? 0));
      if (!m) return json({ error: { message: 'Model not found' } }, 404);
      if (m.fits && body.context_length > m.fits) return json({ error: { message: 'Not enough memory to load the model.' } }, 500);
      loaded.set(m.key, { key: m.key, context: body.context_length });
      return json({ type: 'llm', instance_id: m.key, status: 'loaded' });
    }
    if (req.url === '/api/v1/models/unload') {
      state.log.push(`unload ${body.instance_id}`);
      return loaded.delete(body.instance_id) ? json({ instance_id: body.instance_id }) : json({ error: { message: 'Not loaded' } }, 404);
    }
    if (!req.url?.startsWith('/v1/chat/')) return json({}, 404);
    state.asked.push(body.model);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const chunk = (delta: object, finish_reason: string | null) => `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    // It looks at the files once when it is offered that, and then answers.
    const look = body.tools?.some((t: any) => t.function.name === 'glob') && !body.messages.some((m: any) => m.role === 'tool');
    res.end(`${look ? chunk({ role: 'assistant', tool_calls: [{ index: 0, id: 'call-1', type: 'function', function: { name: 'glob', arguments: '{"pattern":"*"}' } }] }, null) + chunk({}, 'tool_calls') : chunk({ role: 'assistant', content: 'OK' }, null) + chunk({}, 'stop')}data: [DONE]\n\n`);
  });
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(options.port ?? 0, '127.0.0.1', resolve));
  return { origin: `http://127.0.0.1:${(server.address() as { port: number }).port}`, state, close: () => new Promise((r) => (server.closeAllConnections(), server.close(r))) };
}
