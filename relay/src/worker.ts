import { FRAME, LARGEST_FRAME, MOST_PHONES, roomProof } from './protocol';
import { page, type PageEnv } from './page';
import { SHARE_ROUTE } from './shareProtocol';

export { Page } from './page';
export { Share } from './share';

/**
 * Milo's relay. The computer waits in a room, phones call it there, and the relay hands their bytes over.
 * The bytes are encrypted between phone and computer (src/shared/phoneChannel.ts), so the relay cannot read them,
 * and it keeps nothing: no messages, no names, no list of who called.
 *
 * A room is named after the computer's public key. Only who holds the private key can wait in it.
 */
type Limit = { limit(options: { key: string }): Promise<{ success: boolean }> };
type Env = { ROOMS: DurableObjectNamespace; CALLS?: Limit; /** Boxes for shared chats. A relay from before sharing has none. */ SHARES?: DurableObjectNamespace; SHARE_CALLS?: Limit } & PageEnv;
type Seat = { role: 'new'; nonce: string; room: string } | { role: 'host' } | { role: 'phone'; id: number };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/') return new Response('Milo relay\n');
    if (/^\/s(\/|$)/.test(url.pathname) && env.PAGES) return page(request, env, url);
    if (url.pathname.startsWith('/share') && env.SHARES) return share(request, env, url);
    const [, role, room] = url.pathname.match(/^\/(host|phone)\/([0-9a-f]{40})$/) || [];
    if (!role) return new Response('Not found', { status: 404 });
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const caller = request.headers.get('cf-connecting-ip');
    if (caller && env.CALLS && !(await env.CALLS.limit({ key: caller })).success) return new Response('Too many connections', { status: 429 });
    return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(request);
  },
};

async function share(request: Request, env: Env, url: URL) {
  if (url.pathname === '/share') return Response.json({ milo: 'share', version: 2 });
  const [, box] = SHARE_ROUTE.exec(url.pathname) || [];
  if (!box) return new Response('Not found', { status: 404 });
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
  // Counted apart from the phones, so that shared chats never keep a phone out.
  const caller = request.headers.get('cf-connecting-ip');
  if (caller && env.SHARE_CALLS && !(await env.SHARE_CALLS.limit({ key: caller })).success) return new Response('Too many connections', { status: 429 });
  return env.SHARES!.get(env.SHARES!.idFromName(box)).fetch(request);
}

const hex = (bytes: ArrayBuffer | Uint8Array) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const seat = (ws: WebSocket) => ws.deserializeAttachment() as Seat | null;
function frame(kind: number, id: number, data: Uint8Array = new Uint8Array(0)) {
  const out = new Uint8Array(5 + data.length);
  out[0] = kind;
  new DataView(out.buffer).setUint32(1, id);
  out.set(data, 5);
  return out;
}
function quietly(work: () => void) {
  try {
    work();
  } catch {
    /* The other side is already gone. */
  }
}

export class Room {
  /** Messages in the current second, per phone. Forgotten while the room sleeps, which is fine. */
  private pace = new Map<number, { second: number; n: number }>();
  constructor(private state: DurableObjectState) {
    // Signs of life are answered without waking the room.
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  private seated(role: Seat['role']) {
    return this.state.getWebSockets(role === 'new' ? 'host' : role).filter((ws) => ws.readyState === WebSocket.OPEN && seat(ws)?.role === role);
  }

  async fetch(request: Request): Promise<Response> {
    const [, role, room] = new URL(request.url).pathname.split('/');
    const [theirs, ours] = Object.values(new WebSocketPair());
    if (role === 'host') {
      const waiting = this.seated('new');
      if (waiting.length > 3) quietly(() => waiting[0].close(4408, 'Took too long'));
      const nonce = hex(crypto.getRandomValues(new Uint8Array(32)));
      this.state.acceptWebSocket(ours, ['host']);
      ours.serializeAttachment({ role: 'new', nonce, room } satisfies Seat);
      ours.send(nonce);
      return new Response(null, { status: 101, webSocket: theirs });
    }
    const [host] = this.seated('host');
    const phones = this.seated('phone');
    const refuse = !host ? { code: 4404, why: 'Computer is not here' } : phones.length >= MOST_PHONES ? { code: 4429, why: 'Too many phones' } : null;
    if (!host || refuse) {
      // Closed after it opened: a browser does not tell the page why a WebSocket did not open.
      ours.accept();
      ours.close(refuse!.code, refuse!.why);
      return new Response(null, { status: 101, webSocket: theirs });
    }
    const taken = new Set(phones.map((ws) => (seat(ws) as { id: number }).id));
    let id: number;
    do id = crypto.getRandomValues(new Uint32Array(1))[0];
    while (taken.has(id));
    this.state.acceptWebSocket(ours, ['phone', `phone:${id}`]);
    ours.serializeAttachment({ role: 'phone', id } satisfies Seat);
    quietly(() => host.send(frame(FRAME.open, id)));
    return new Response(null, { status: 101, webSocket: theirs });
  }

  async webSocketMessage(ws: WebSocket, message: ArrayBuffer | string) {
    const me = seat(ws);
    if (!me) return;
    if (typeof message === 'string') return;
    if (message.byteLength > LARGEST_FRAME) return ws.close(4413, 'Too large');
    if (me.role === 'new') {
      const proven = await roomProof(new Uint8Array(message), me.nonce, me.room);
      if (!proven) return ws.close(4403, 'Not your room');
      // The same computer came back before its old connection was seen to be gone.
      for (const old of this.seated('host')) if (old !== ws) quietly(() => old.close(4409, 'Connected again'));
      for (const phone of this.seated('phone')) quietly(() => phone.close(4410, 'Computer connected again'));
      ws.serializeAttachment({ role: 'host' } satisfies Seat);
      return ws.send('ready');
    }
    if (me.role === 'phone') {
      const second = Math.floor(Date.now() / 1000);
      const pace = this.pace.get(me.id);
      const n = pace?.second === second ? pace.n + 1 : 1;
      this.pace.set(me.id, { second, n });
      if (n > 400) return ws.close(4429, 'Too fast');
      const [host] = this.seated('host');
      if (!host) return ws.close(4404, 'Computer is not here');
      return quietly(() => host.send(frame(FRAME.data, me.id, new Uint8Array(message))));
    }
    if (message.byteLength < 5) return;
    const [phone] = this.state.getWebSockets(`phone:${new DataView(message).getUint32(1)}`);
    if (!phone || phone.readyState !== WebSocket.OPEN) return;
    const kind = new Uint8Array(message)[0];
    if (kind === FRAME.data) quietly(() => phone.send(message.slice(5)));
    if (kind === FRAME.close) quietly(() => phone.close(1000, 'Closed by the computer'));
  }

  webSocketClose(ws: WebSocket) {
    this.gone(ws);
  }
  webSocketError(ws: WebSocket) {
    this.gone(ws);
  }
  private gone(ws: WebSocket) {
    const me = seat(ws);
    if (me?.role === 'phone') {
      this.pace.delete(me.id);
      for (const host of this.seated('host')) quietly(() => host.send(frame(FRAME.close, me.id)));
    }
    if (me?.role === 'host' && !this.seated('host').some((other) => other !== ws)) for (const phone of this.seated('phone')) quietly(() => phone.close(4404, 'Computer is not here'));
  }
}
