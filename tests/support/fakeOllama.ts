import http from 'node:http';

/** A stand-in for Ollama. Its models call the first tool they are offered once, and then answer. */
export async function fakeOllama(models: { id: string; tools?: boolean; most?: number; chat?: boolean; set?: number }[], options: { context?: number; port?: number; ms?: number; /** One tool call per answer, instead of a single look at the files. */ script?: { name: string; arguments: object }[] } = {}) {
  const loaded = new Set<string>();
  const working = new Set<{ model: string }>();
  const state = { context: options.context ?? 65_536, /** Different models at work at the same moment. */ most: 0, asked: [] as string[], /** Ends the download half way, with this message. */ broken: '', hold: false };
  const details = { format: 'gguf', family: 'x', parameter_size: '9B', quantization_level: 'Q4_K_M' };
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw || '{}');
    const json = (o: unknown) => void res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(o));
    if (req.url === '/api/tags') return json({ models: models.map((m) => ({ name: m.id, model: m.id, size: 5e9, digest: m.id, modified_at: '2026-12-01T00:00:00Z', details })) });
    if (req.url === '/api/ps') return json({ models: [...loaded].map((id) => ({ name: id, model: id, context_length: models.find((m) => m.id === id)?.set ?? state.context })) });
    // Without a word: only puts it into memory, or takes it out.
    if (req.url === '/api/generate') {
      if (body.keep_alive === 0) loaded.delete(body.model);
      else loaded.add(body.model);
      return json({ model: body.model, done: true });
    }
    if (req.url === '/api/show') {
      const m = models.find((x) => x.id === body.model);
      if (!m) return void res.writeHead(404).end('{}');
      return json({ capabilities: m.chat === false ? ['embedding'] : ['completion', ...(m.tools === false ? [] : ['tools'])], details, ...(m.set ? { parameters: `stop                           "x"\nnum_ctx                        ${m.set}` } : {}), model_info: { 'x.context_length': m.most ?? 262_144 } });
    }
    if (req.url === '/api/pull' || req.url === '/api/create') {
      const say = (o: object) => void res.write(`${JSON.stringify(o)}\n`);
      if (req.url === '/api/create') {
        const from = models.find((m) => m.id === body.from);
        if (!from) return void res.end('{"error":"model not found"}\n');
        models.push({ ...from, id: body.model, set: body.parameters.num_ctx });
        return void res.end('{"status":"writing manifest"}\n{"status":"success"}\n');
      }
      say({ status: 'pulling manifest' });
      say({ status: 'pulling a', digest: 'a', total: 100, completed: 50 });
      while (state.hold && !res.destroyed) await new Promise((r) => setTimeout(r, 20));
      if (res.destroyed) return;
      if (state.broken) return void res.end(`${JSON.stringify({ error: state.broken })}\n`);
      say({ status: 'pulling a', digest: 'a', total: 100, completed: 100 });
      models.push({ id: body.model });
      return void res.end('{"status":"success"}');
    }
    if (!req.url?.startsWith('/v1/chat/')) return void res.writeHead(404).end();
    loaded.add(body.model);
    state.asked.push(body.model);
    const work = { model: body.model as string };
    working.add(work);
    res.once('close', () => working.delete(work));
    state.most = Math.max(state.most, new Set([...working].map((w) => w.model)).size);
    await new Promise((r) => setTimeout(r, options.ms ?? 100));
    if (res.destroyed) return;
    const chunk = (delta: object, finish_reason: string | null) => `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    const next = options.script && body.tools?.length ? options.script[body.messages.filter((m: any) => m.role === 'tool').length] : null;
    const call = (c: { name: string; arguments: object }, n: number) => chunk({ role: 'assistant', tool_calls: [{ index: 0, id: `call-${n}`, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.arguments) } }] }, null) + chunk({}, 'tool_calls');
    const glob = !options.script && body.tools?.some((t: any) => t.function.name === 'glob') && !body.messages.some((m: any) => m.role === 'tool');
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(next ? call(next, body.messages.length) : glob ? call({ name: 'glob', arguments: { pattern: '*' } }, 1) : chunk({ role: 'assistant', content: 'OK' }, null) + chunk({}, 'stop'));
    res.end('data: [DONE]\n\n');
  });
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(options.port ?? 0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  return { origin, state, close: () => new Promise((r) => (server.closeAllConnections(), server.close(r))) };
}
