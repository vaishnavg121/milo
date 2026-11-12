// Synthetic ACP server. No providers, model network calls, filesystem tools or shell tools.
import * as acp from '@agentclientprotocol/sdk';
import { Readable, Writable } from 'node:stream';
if (process.argv.includes('oversized')) {
  process.stdout.write('x'.repeat(3 * 1024 * 1024) + '\n');
} else {
  const server = acp.agent({ name: 'synthetic-stdio' })
    .onRequest('initialize', () => ({ protocolVersion: 1, agentInfo: { name: 'Synthetic stdio fixture', version: '1.0.0' }, agentCapabilities: {} }))
    .onRequest('session/new', () => ({ sessionId: 'stdio-fixture-session' }))
    .onRequest('session/prompt', async ({ params, client }) => {
      if (params.prompt[0].text === 'error') throw new acp.RequestError(-32603, 'Synthetic error');
      await client.notify('session/update', { sessionId: params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'OK' } } });
      return { stopReason: 'end_turn' };
    });
  server.connect(acp.ndJsonStream(Writable.toWeb(process.stdout), Readable.toWeb(process.stdin)));
}
