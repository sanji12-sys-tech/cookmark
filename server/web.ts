import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

// Reads other people's web pages safely. Links come from video descriptions,
// so they could point anywhere: only public web addresses are allowed (never
// this computer or the home network), with a time and size limit.

const MAX_BYTES = 3_000_000;

const privateNets = new BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) {
  privateNets.addSubnet(ip, bits, 'ipv4');
}
for (const [ip, bits] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) {
  privateNets.addSubnet(ip, bits, 'ipv6');
}

export function isPublicIp(ip: string): boolean {
  const v4 = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1];
  if (v4) return isPublicIp(v4);
  const kind = isIP(ip);
  return kind !== 0 && !privateNets.check(ip, kind === 4 ? 'ipv4' : 'ipv6');
}

async function assertPublic(u: URL) {
  if (!/^https?:$/.test(u.protocol) || (u.port && u.port !== '80' && u.port !== '443')) throw new Error('Not a normal web address');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  if (!ips.length || !ips.every(isPublicIp)) throw new Error('Not a public web address');
}

/** The site said no (a robot check, a login, a paywall). We respect that and ask the user to paste instead. */
export class Blocked extends Error {}

/** Downloads a page's HTML, checking every redirect on the way. */
export async function fetchPage(url: string, timeoutMs = 12000): Promise<{ url: string; html: string }> {
  const signal = AbortSignal.timeout(timeoutMs);
  let u = new URL(url);
  for (let hop = 0; hop < 5; hop++) {
    await assertPublic(u);
    const res = await fetch(u, {
      headers: { 'User-Agent': 'Cookmark/1.0 (personal recipe app)', Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-AU,en;q=0.9' },
      redirect: 'manual',
      signal
    });
    const to = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && to) {
      u = new URL(to, u);
      continue;
    }
    if ([401, 402, 403, 429, 503].includes(res.status)) throw new Blocked(`HTTP ${res.status}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (!/html/i.test(res.headers.get('content-type') ?? '')) throw new Error('Not a web page');
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const c of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += c.length;
      if (size > MAX_BYTES) break;
      chunks.push(c);
    }
    return { url: u.toString(), html: Buffer.concat(chunks).toString('utf8') };
  }
  throw new Error('Too many redirects');
}
