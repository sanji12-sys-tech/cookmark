import { lookup as lookupAll } from 'node:dns';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { Agent, fetch, type Response } from 'undici';

// Reads other people's web pages safely. Links come from video descriptions,
// so they could point anywhere: only public web addresses are allowed (never
// this computer or the home network), with a time and size limit.

const MAX_BYTES = 3_000_000;

const privateNets = new BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) {
  privateNets.addSubnet(ip, bits, 'ipv4');
}
// Public IPv6 addresses all start with 2 or 3. These two kinds can hide a private IPv4 one.
const publicV6 = new BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');
for (const [ip, bits] of [['2001::', 32], ['2002::', 16]] as const) privateNets.addSubnet(ip, bits, 'ipv6');

export function isPublicIp(ip: string): boolean {
  const v4 = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1];
  if (v4) return isPublicIp(v4);
  const kind = isIP(ip);
  if (kind === 4) return !privateNets.check(ip, 'ipv4');
  return kind === 6 && publicV6.check(ip, 'ipv6') && !privateNets.check(ip, 'ipv6');
}

async function assertPublic(u: URL) {
  if (!/^https?:$/.test(u.protocol) || (u.port && u.port !== '80' && u.port !== '443')) throw new Error('Not a normal web address');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  if (!ips.length || !ips.every(isPublicIp)) throw new Error('Not a public web address');
}

/**
 * Looks an address up at the moment of connecting, and checks it again there.
 * Otherwise a site could answer the check above with a public address and the
 * real visit, a moment later, with a private one.
 */
export const publicLookup: LookupFunction = (host, options, done) => {
  lookupAll(host, { ...options, all: true }, (err, found) => {
    if (!err && !(found.length && found.every((a) => isPublicIp(a.address)))) err = new Error('Not a public web address');
    if (err) done(err, '', 0);
    else if (options.all) done(null, found);
    else done(null, found[0].address, found[0].family);
  });
};
const agent = new Agent({ connect: { lookup: publicLookup } });

/** The site said no (a robot check, a login, a paywall). We respect that and ask the user to paste instead. */
export class Blocked extends Error {}

/** Opens a web address, checking it and every redirect on the way. */
export async function openPublic(url: string, accept: string, timeoutMs = 12000): Promise<{ url: string; res: Response }> {
  const signal = AbortSignal.timeout(timeoutMs);
  let u = new URL(url);
  for (let hop = 0; hop < 5; hop++) {
    await assertPublic(u);
    const res = await fetch(u, {
      headers: { 'User-Agent': 'Cookmark/1.0 (personal recipe app)', Accept: accept, 'Accept-Language': 'en-AU,en;q=0.9' },
      redirect: 'manual',
      dispatcher: agent,
      signal
    });
    const to = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && to) {
      u = new URL(to, u);
      continue;
    }
    if ([401, 402, 403, 429, 503].includes(res.status)) throw new Blocked(`HTTP ${res.status}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { url: u.toString(), res };
  }
  throw new Error('Too many redirects');
}

/** Reads an answer up to a size. `whole` is false if there was more. */
export async function readBytes(res: Response, max: number): Promise<{ bytes: Buffer; whole: boolean }> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const c of (res.body ?? []) as AsyncIterable<Uint8Array>) {
    size += c.length;
    if (size > max) break;
    chunks.push(c);
  }
  return { bytes: Buffer.concat(chunks), whole: size <= max };
}
const readText = async (res: Response) => (await readBytes(res, MAX_BYTES)).bytes.toString('utf8');

/** Downloads a page's HTML. */
export async function fetchPage(url: string): Promise<{ url: string; html: string }> {
  const page = await openPublic(url, 'text/html,application/xhtml+xml');
  if (!/html/i.test(page.res.headers.get('content-type') ?? '')) throw new Error('Not a web page');
  return { url: page.url, html: await readText(page.res) };
}

/** Downloads a plain text file, such as a video's subtitles. */
export const fetchText = async (url: string) => readText((await openPublic(url, 'text/vtt,text/plain,*/*')).res);
