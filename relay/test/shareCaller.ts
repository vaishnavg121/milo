import WebSocket from 'ws';
import { doorOf, identityOf, proof } from '../../src/main/share/seal';

/** Somebody who is not Milo, at the door of a box. */
export function newBoxCaller(url: string, box: string) {
  const me = identityOf(crypto.getRandomValues(new Uint8Array(32)));
  const call = (role: { as: string; wrong?: boolean; [k: string]: unknown }, then?: object) =>
    new Promise<number | string>((done) => {
      const { wrong, ...as } = role;
      const ws = new WebSocket(`${url.replace(/^http/, 'ws')}/share/${box}`);
      ws.on('message', (data) => {
        const said = JSON.parse(String(data));
        if (said.t === 'hello') ws.send(JSON.stringify({ t: 'enter', ...as, key: me.sign, sig: proof(me, box, wrong ? 'other' : said.nonce, role.as) }));
        else if (said.t === 'in') ws.send(JSON.stringify(then));
        else if (said.t === 'failed' || said.t === 'done') {
          done(said.error || 'done');
          ws.close();
        }
      });
      ws.on('close', (code) => done(code));
    });
  return { enter: (role: { as: string; [k: string]: unknown }) => call(role), tries: async (code: string, then: object) => String(await call({ as: 'guest', token: doorOf(code) }, then)) };
}
