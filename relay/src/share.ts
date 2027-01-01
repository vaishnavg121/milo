/// <reference types="@cloudflare/workers-types" />
import { Box, type BoxSocket, type BoxState } from './box';
import { mayMake, type PageEnv } from './page';

/** One shared chat in Cloudflare. What it does stands in box.ts, which Milo can also run on the sharer's own computer. */
export class Share {
  private box: Box;
  constructor(private state: DurableObjectState, env: PageEnv) {
    // Signs of life are answered without waking the box.
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.box = new Box(state as unknown as BoxState, (key) => mayMake(env, key));
  }
  async fetch(request: Request): Promise<Response> {
    const [theirs, ours] = Object.values(new WebSocketPair());
    this.box.greet(ours as unknown as BoxSocket, new URL(request.url).pathname.split('/')[2]);
    return new Response(null, { status: 101, webSocket: theirs });
  }
  webSocketMessage(ws: WebSocket, message: ArrayBuffer | string) {
    return this.box.heard(ws as unknown as BoxSocket, message);
  }
  webSocketClose(ws: WebSocket) {
    this.box.left(ws as unknown as BoxSocket);
  }
  webSocketError(ws: WebSocket) {
    this.box.left(ws as unknown as BoxSocket);
  }
}
