import { BlockList, isIP } from 'node:net';

/** Addresses of this computer, the home network and the like. A page that is only looked at has nothing to do there. */
const INSIDE = new BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) INSIDE.addSubnet(a, n);
for (const [a, n] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96]] as const) INSIDE.addSubnet(a, n, 'ipv6');
export const inside = (address: string): boolean => {
  const old = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  const a = old || address;
  return !isIP(a) || INSIDE.check(a, isIP(a) === 6 ? 'ipv6' : 'ipv4');
};
/** The address of a public website, as the person wrote it: “milo.app” is enough. */
export function publicSite(text: string): string {
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) && !/^[\w.-]+:\d/.test(text) ? text : `https://${text}`);
  } catch {
    throw Error('This is no address of a website.');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || (isIP(host) ? inside(host) : !host.includes('.') || /\.(?:local|localhost|internal|lan|home|test)$/i.test(host))) throw Error('Milo opens only public websites here.');
  return url.href;
}
